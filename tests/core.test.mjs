import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { isIgnoredWorkspace, loadConfig, redactConfig, resolveOpenAiApiKey, saveConfigPatch } from '../plugin/lib/config.mjs';
import {
  applyAttentionToTitle,
  buildSvgMarkup,
  formatDisplayTitle,
  inferSpecFromTitle,
  loadIconRegistry,
  resolveIconSpec,
  splitAttentionPrefix,
  splitLeadingEmoji,
  splitTitlePrefixes,
} from '../plugin/lib/icons.mjs';
import { AgyAcpClient, normalizeAcpUsage } from '../plugin/lib/llm/agy-acp.mjs';
import { callOpenAiCompatible, extractJsonObject } from '../plugin/lib/llm/openai.mjs';
import { isTrivialContext } from '../plugin/lib/llm/router.mjs';
import { buildCliPrompt } from '../plugin/lib/llm/agy-cli.mjs';
import { withFileLock } from '../plugin/lib/lock.mjs';
import { fileUriToPath } from '../plugin/lib/paths.mjs';
import { parsePbtxtAnnotation, replacePbtxtTitle } from '../plugin/lib/storage.mjs';
import { buildSnapshot, deriveProjectHint, readTranscriptTurns } from '../plugin/lib/transcript.mjs';
import { isFormattedTitle, normalizeProjectPrefix, validateCandidate, validateTitleBody } from '../plugin/lib/validator.mjs';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugin');

function makeTempDir(prefix = 'fy1-retitle-core-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('icon registry loads 32+ categories and 32+ tech icons with valid SVG markup', () => {
  const reg = loadIconRegistry(PLUGIN_ROOT);
  assert.ok(reg.categoryIds.length >= 32);
  assert.ok(reg.techIds.length >= 32);

  const dockerSpec = resolveIconSpec(reg, { category: 'container', icon: 'tech:docker' });
  assert.equal(dockerSpec.iconId, 'tech:docker');
  assert.equal(dockerSpec.emoji, '🐳');
  assert.match(buildSvgMarkup(dockerSpec), /^<svg[\s\S]*<\/svg>$/);

  const customSpec = resolveIconSpec(reg, {
    category: 'bugfix',
    customEmojis: { bugfix: '🐞' },
  });
  assert.equal(customSpec.emoji, '🐞');

  const inferred = inferSpecFromTitle(reg, '🐛 登录验证码｜过期修复');
  assert.equal(inferred.category, 'bugfix');

  const legacyInferred = inferSpecFromTitle(reg, '🧩 旧标题｜兼容测试');
  assert.equal(legacyInferred.category, 'plugin');
});

test('splitLeadingEmoji handles standard, VS16, and plain titles across modes', () => {
  assert.deepEqual(splitLeadingEmoji('⚙️ 本地代理｜端口配置'), { emoji: '⚙️', body: '本地代理｜端口配置' });
  assert.deepEqual(splitLeadingEmoji('🐛 Redis TTL｜过期修复'), { emoji: '🐛', body: 'Redis TTL｜过期修复' });
  assert.deepEqual(splitLeadingEmoji('登录页｜布局优化'), { emoji: '', body: '登录页｜布局优化' });

  assert.equal(formatDisplayTitle({ body: '登录页｜布局优化', emoji: '🎨', mode: 'svg_overlay' }), '🎨 登录页｜布局优化');
  assert.equal(formatDisplayTitle({ body: '登录页｜布局优化', emoji: '🎨', mode: 'svg_only' }), '登录页｜布局优化');
  assert.equal(formatDisplayTitle({ body: '登录页｜布局优化', emoji: '🎨', mode: 'svg_overlay', attention: 'done' }), '✅ 🎨 登录页｜布局优化');
  assert.equal(formatDisplayTitle({ body: '登录页｜布局优化', emoji: '🎨', mode: 'svg_overlay', attention: 'awaiting_confirmation' }), '❓ 🎨 登录页｜布局优化');
  assert.equal(formatDisplayTitle({ body: '登录页｜布局优化', emoji: '🎨', mode: 'svg_only', attention: 'incomplete' }), '⏳ 登录页｜布局优化');

  assert.deepEqual(splitAttentionPrefix('✅ 🐛 登录｜修复'), {
    attention: 'done',
    attentionEmoji: '✅',
    attentionRaw: '✅ ',
    rest: '🐛 登录｜修复',
  });
  assert.deepEqual(splitAttentionPrefix('❓ 🐛 登录｜修复'), {
    attention: 'awaiting_confirmation',
    attentionEmoji: '❓',
    attentionRaw: '❓ ',
    rest: '🐛 登录｜修复',
  });
  assert.deepEqual(splitTitlePrefixes('⏳ ✨ 新功能｜实现'), {
    attention: 'incomplete',
    attentionEmoji: '⏳',
    emoji: '✨',
    body: '新功能｜实现',
  });
  assert.equal(applyAttentionToTitle('❓ 🐛 登录｜修复', 'incomplete'), '⏳ 🐛 登录｜修复');
  assert.equal(applyAttentionToTitle('⏳ 🐛 登录｜修复', 'done'), '✅ 🐛 登录｜修复');
  assert.equal(applyAttentionToTitle('✅ 🐛 登录｜修复', 'none'), '🐛 登录｜修复');

  const reg = loadIconRegistry(PLUGIN_ROOT);
  assert.equal(inferSpecFromTitle(reg, '✅ 🐛 登录｜修复').category, 'bugfix');
  assert.equal(inferSpecFromTitle(reg, '❓ 🐛 登录｜修复').category, 'bugfix');
  assert.equal(isFormattedTitle('✅ 🐛 登录｜修复', reg, 'svg_overlay'), true);
  assert.equal(isFormattedTitle('❓ 🐛 登录｜修复', reg, 'svg_overlay'), true);
  assert.equal(isFormattedTitle('⏳ 登录｜修复', reg, 'svg_only'), true);
});

test('validator allows scoped npm packages while blocking emails, URLs, secrets, and paths', () => {
  const reg = loadIconRegistry(PLUGIN_ROOT);
  const tmp = makeTempDir();
  try {
    const cfg = loadConfig(tmp);
    const okPkg = validateCandidate(
      { action: 'rename', category: 'package', icon: 'tech:typescript', title: '@types/node｜升级类型定义', reason: 'scoped pkg' },
      { currentTitle: '', registry: reg, config: cfg },
    );
    assert.equal(okPkg.title, '✅ 📦 @types/node｜升级类型定义');
    assert.equal(okPkg.iconId, 'tech:typescript');
    assert.equal(okPkg.attention, 'done');

    for (const bad of [
      '缺少分隔符',
      '对象|半角分隔符',
      '对象｜带空格 ',
      '对象｜含内嵌图标 🚀',
      '邮箱｜user@example.com 排查',
      '路径｜C:\\Users\\test\\app',
      '路径｜/Users/test/app',
      '链接｜https://example.com/a',
      '密钥｜sk-1234567890abcdef',
    ]) {
      assert.throws(() => validateTitleBody(bad), { message: /.+/ }, `Should reject: ${bad}`);
    }

    assert.equal(normalizeProjectPrefix('Kite LMS 邮箱验证｜修复过期', 'kite-lms'), '邮箱验证｜修复过期');
    assert.equal(normalizeProjectPrefix('Kite 与 Maple｜校验同步', 'kite'), 'Kite 与 Maple｜校验同步');
    assert.equal(normalizeProjectPrefix('前端项目 登录弹窗｜修复错位', '前端-项目'), '登录弹窗｜修复错位');

    // Pure Chinese user requests must NOT be filtered as trivial
    assert.equal(isTrivialContext({
      original_goal: '抖音通过浏览器导入登录态后显示暂不能发弹幕',
      recent_turns: [{ id: '0', messages: [{ role: 'user', text: '抖音通过浏览器导入登录态后显示暂不能发弹幕' }] }],
    }), false);
    assert.equal(isTrivialContext({
      original_goal: '你好！！！',
      recent_turns: [{ id: '0', messages: [{ role: 'user', text: '好的。' }] }],
    }), true);
    assert.equal(isTrivialContext({
      original_goal: '好的',
      recent_turns: [{ id: '0', messages: [{ role: 'user', text: '好的' }] }],
      artifact_hints: ['implementation_plan.md: Login Fix'],
    }), false);

    // Reclassify keep promotes emoji mismatch -> rename; normal keep stays aligned with existing emoji
    const promoted = validateCandidate(
      { action: 'keep', category: 'network', icon: '', title: 'YouTube/Twitch｜直连方案', reason: 'upgrade cat' },
      { currentTitle: '✅ 🔎 YouTube/Twitch｜直连方案', registry: reg, config: cfg, reclassify: true },
    );
    assert.equal(promoted.action, 'rename');
    assert.equal(promoted.title, '✅ 🌐 YouTube/Twitch｜直连方案');
    assert.equal(promoted.iconId, 'cat:network');

    const alignedKeep = validateCandidate(
      { action: 'keep', category: 'network', icon: '', attention: 'done', title: 'YouTube/Twitch｜直连方案', reason: 'keep stable' },
      { currentTitle: '✅ 🔎 YouTube/Twitch｜直连方案', registry: reg, config: cfg, reclassify: false },
    );
    assert.equal(alignedKeep.action, 'keep');
    assert.equal(alignedKeep.category, 'research');
    assert.equal(alignedKeep.iconId, 'cat:research');
    assert.equal(alignedKeep.emoji, '🔎');
    assert.equal(alignedKeep.attention, 'done');

    // Attention prefix transition on action: 'keep' promotes to rename (set & mark done) while preserving wording
    const setAttn = validateCandidate(
      { action: 'keep', category: 'bugfix', icon: '', attention: 'awaiting_confirmation', title: '登录｜修复', reason: '等待确认' },
      { currentTitle: '✅ 🐛 登录｜修复', registry: reg, config: cfg },
    );
    assert.equal(setAttn.action, 'rename');
    assert.equal(setAttn.title, '❓ 🐛 登录｜修复');
    assert.equal(setAttn.attention, 'awaiting_confirmation');

    const markDone = validateCandidate(
      { action: 'keep', category: 'bugfix', icon: '', attention: 'done', title: '登录｜修复', reason: '已完结' },
      { currentTitle: '❓ 🐛 登录｜修复', registry: reg, config: cfg },
    );
    assert.equal(markDone.action, 'rename');
    assert.equal(markDone.title, '✅ 🐛 登录｜修复');
    assert.equal(markDone.attention, 'done');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('pbtxt parser and replacer preserve unrelated fields and escape quotes', () => {
  const orig = 'title:"Old \\"Title\\"" last_user_view_time:{seconds:123 nanos:456} pinned:true';
  const parsed = parsePbtxtAnnotation(orig);
  assert.equal(parsed.title, 'Old "Title"');
  assert.equal(parsed.pinned, true);
  assert.equal(parsed.archived, false);

  const updated = replacePbtxtTitle(orig, '🐛 登录验证码｜修复过期');
  assert.ok(updated.includes('title:"🐛 登录验证码｜修复过期"'));
  assert.ok(updated.includes('last_user_view_time:{seconds:123 nanos:456}'));
  assert.ok(updated.includes('pinned:true'));
});

test('transcript parser extracts user requests, final assistant replies, and artifact hints', () => {
  const tmp = makeTempDir();
  try {
    const cid = '11111111-2222-4333-8444-555555555555';
    const brainDir = path.join(tmp, 'brain', cid);
    const logDir = path.join(brainDir, '.system_generated', 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(path.join(brainDir, 'implementation_plan.md'), '# Redis Session Fix Plan\nDetails...', 'utf8');

    const tpath = path.join(logDir, 'transcript.jsonl');
    const longTail = `${'过程说明 '.repeat(400)}请确认是否按方案 A 合并到 main 分支？`;
    const lines = [
      {
        step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', status: 'DONE',
        content: '<USER_REQUEST>\n修一下这个报错\n</USER_REQUEST>\n<ADDITIONAL_METADATA>meta</ADDITIONAL_METADATA>',
      },
      {
        step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE',
        tool_calls: [{ name: 'write_file', args: { ArtifactMetadata: { RequestFeedback: true } } }],
      },
      { step_index: 2, source: 'MODEL', type: 'PLANNER_RESPONSE', status: 'DONE', content: longTail },
    ];
    fs.writeFileSync(tpath, lines.map(l => JSON.stringify(l)).join('\n'), 'utf8');

    const turns = readTranscriptTurns(tpath);
    assert.equal(turns.length, 1);
    assert.equal(turns[0].messages[0].text, '修一下这个报错');
    assert.ok(turns[0].messages[1].text.includes('请确认是否按方案 A 合并到 main 分支'));

    const cfg = loadConfig(tmp);
    const snap = buildSnapshot({ id: cid, name: 'Init', cwd: path.join(tmp, 'my-app'), turns }, cfg, { appDir: tmp });
    assert.equal(snap.projectHint, 'my-app');
    assert.ok(snap.context.artifact_hints.some(h => h.includes('Redis Session Fix Plan')));
    assert.ok(snap.context.last_assistant_reply.includes('请确认是否按方案 A 合并到 main 分支'));
    assert.equal(snap.context.last_turn_signals.has_feedback_artifact, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('config supports env key resolution, workspace ignore rules, and redaction', () => {
  const tmp = makeTempDir();
  try {
    const saved = saveConfigPatch(tmp, {
      provider: 'openai',
      openai: { apiKey: '${TEST_SECRET_KEY}', model: 'deepseek-chat' },
      projects: { ignorePaths: ['sandbox-scratch'] },
    });
    assert.equal(saved.provider, 'openai');
    assert.equal(resolveOpenAiApiKey(saved, { TEST_SECRET_KEY: 'sk-live-123' }), 'sk-live-123');
    assert.equal(isIgnoredWorkspace(saved, path.join(tmp, 'sandbox-scratch')), true);
    assert.equal(isIgnoredWorkspace(saved, path.join(tmp, 'real-project')), false);

    const withDirect = saveConfigPatch(tmp, { openai: { apiKey: 'sk-plain-secret' } });
    assert.equal(redactConfig(withDirect).openai.apiKey, '***redacted***');
    assert.equal(fileUriToPath('file:///C:/Users/Fy1ng/Documents/Gemini/Fy1AgyRetitle').startsWith('/C:'), false);
    assert.equal(deriveProjectHint({ cwd: 'C:\\Users\\Fy1ng\\Documents\\Gemini\\Fy1AgyRetitle' }), 'Fy1AgyRetitle');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('file lock prevents concurrent acquisition and recovers stale locks', async () => {
  const tmp = makeTempDir();
  try {
    const lockPath = path.join(tmp, 'locks', 'test.lock');
    const res1 = await withFileLock(lockPath, async () => {
      const inner = await withFileLock(lockPath, async () => 'should_not_run', { waitMs: 50 });
      assert.equal(inner.acquired, false);
      return 'ok';
    });
    assert.equal(res1.acquired, true);
    assert.equal(res1.value, 'ok');

    // Write a stale lock owned by a dead PID
    fs.writeFileSync(lockPath, JSON.stringify({ pid: 9999999, ts: Date.now() - 999999 }), 'utf8');
    const res2 = await withFileLock(lockPath, async () => 'recovered');
    assert.equal(res2.acquired, true);
    assert.equal(res2.value, 'recovered');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('OpenAI-compatible backend parses response & token usage and CLI prompt respects Windows length cap', async () => {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      assert.equal(req.url, '/v1/chat/completions');
      assert.equal(req.headers.authorization, 'Bearer test-key');
      const parsed = JSON.parse(body);
      assert.equal(parsed.model, 'deepseek-chat');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{
          message: {
            content: JSON.stringify({
              action: 'rename',
              category: 'bugfix',
              icon: 'tech:redis',
              title: 'Redis 会话｜过期排查修复',
              reason: '明确排障目标',
            }),
          },
        }],
        usage: { prompt_tokens: 900, completion_tokens: 45, total_tokens: 945 },
      }));
    });
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const resp = await callOpenAiCompatible({
      config: {
        openai: { baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: 'test-key', model: 'deepseek-chat' },
      },
      instructions: 'Return JSON only.',
      payload: { current_title: 'Old', recent_turns: [] },
      timeoutMs: 5000,
    });
    assert.equal(resp.result.action, 'rename');
    assert.equal(resp.result.icon, 'tech:redis');
    assert.equal(resp.usage.total_tokens, 945);

    const parsedLoose = extractJsonObject('prefix ```json\n{"action":"keep","title":"a","reason":"b"}\n```');
    assert.equal(parsedLoose.action, 'keep');

    const huge = { original_goal: 'x'.repeat(20000), recent_turns: [{ id: '0', messages: [{ role: 'user', text: 'y'.repeat(20000) }] }] };
    const capped = buildCliPrompt('Short instructions', huge, { maxPromptChars: 4000 });
    assert.ok(capped.length <= 4000);
  } finally {
    server.close();
  }
});

test('AgyAcpClient multiplexes concurrent sessions, cancels tool permissions, normalizes usage, and closes cleanly', async () => {
  const tmp = makeTempDir('fy1-retitle-acp-');
  try {
    const closedSessions = [];
    const cancelledPermissions = [];
    let sessionSeq = 0;

    const fakeSpawn = () => {
      const child = new EventEmitter();
      child.pid = 42424;
      child.killed = false;
      child.exitCode = null;
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.stdin = {
        writable: true,
        end() { this.writable = false; },
        write(chunk) {
          for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) {
            const msg = JSON.parse(line);
            if (msg.method === 'initialize') {
              child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1 } }) + '\n'));
            } else if (msg.method === 'session/new') {
              const sid = `sess-${++sessionSeq}`;
              child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } }) + '\n'));
            } else if (msg.method === 'session/set_model') {
              child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }) + '\n'));
            } else if (msg.method === 'session/close') {
              closedSessions.push(msg.params.sessionId);
              child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }) + '\n'));
            } else if (msg.method === 'session/prompt') {
              const sid = msg.params.sessionId;
              const text = msg.params.prompt[0].text;
              // Simulate an unexpected server->client tool permission request on sess-2
              if (sid === 'sess-2') {
                child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: 999, method: 'session/request_permission', params: { tool: 'run_command' } }) + '\n'));
              }
              const tag = text.includes('ALPHA') ? 'Alpha｜任务一' : 'Beta｜任务二';
              setTimeout(() => {
                child.stdout.emit('data', Buffer.from(JSON.stringify({
                  jsonrpc: '2.0',
                  method: 'session/update',
                  params: { sessionId: sid, update: { sessionUpdate: 'agent_message_chunk', content: { text: `{"action":"rename","category":"feature","icon":"","attention":"done","title":"${tag}","reason":"ok"}` } } },
                }) + '\n'));
                child.stdout.emit('data', Buffer.from(JSON.stringify({
                  jsonrpc: '2.0',
                  id: msg.id,
                  result: {
                    stopReason: 'end_turn',
                    usage: { inputTokens: 1200, outputTokens: 50, cachedReadTokens: 100, thoughtTokens: 12, totalTokens: 1250 },
                  },
                }) + '\n'));
              }, 10);
            } else if (msg.id === 999 && msg.result?.outcome?.outcome === 'cancelled') {
              cancelledPermissions.push(msg.id);
            }
          }
        },
      };
      child.kill = () => {
        child.killed = true;
        child.exitCode = 0;
        child.emit('exit', 0, null);
      };
      return child;
    };

    assert.deepEqual(normalizeAcpUsage({ inputTokens: 10, outputTokens: 5, cachedReadTokens: 2, thoughtTokens: 3, totalTokens: 15 }), {
      input_tokens: 10,
      output_tokens: 5,
      cache_read_tokens: 2,
      thinking_tokens: 3,
      total_tokens: 15,
    });

    const client = new AgyAcpClient({ dataDir: tmp, binary: 'fake-agy', spawnFn: fakeSpawn });
    const cfg = loadConfig(tmp);
    const [rA, rB] = await Promise.all([
      client.call({ config: cfg, instructions: 'JSON only', payload: { original_goal: 'ALPHA' }, timeoutMs: 5000 }),
      client.call({ config: cfg, instructions: 'JSON only', payload: { original_goal: 'BETA' }, timeoutMs: 5000 }),
    ]);

    assert.equal(rA.transport, 'acp');
    assert.equal(rA.result.title, 'Alpha｜任务一');
    assert.equal(rB.result.title, 'Beta｜任务二');
    assert.equal(rA.usage.total_tokens, 1250);
    assert.equal(rA.usage.thinking_tokens, 12);
    assert.deepEqual(cancelledPermissions, [999]);
    // sess-1 (warmup) + sess-2 + sess-3 all closed
    assert.equal(closedSessions.length, 3);
    assert.equal(client.isReady(), true);

    await client.close();
    assert.equal(client.isReady(), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('sidebar inbox config validation and page-bridge computeInboxData sort, dedup, unread & project ignore', () => {
  const tmp = makeTempDir('fy1-retitle-inbox-');
  try {
    const saved = saveConfigPatch(tmp, {
      sidebarInbox: {
        enabled: true,
        includeUnread: true,
        sortMode: 'attention_first',
        ignoredProjects: ['fy1sync-hourly-triage'],
        maxHeightPx: 240,
      },
    });
    assert.deepEqual(saved.sidebarInbox.ignoredProjects, ['fy1sync-hourly-triage']);
    assert.equal(saved.sidebarInbox.maxHeightPx, 240);
    assert.throws(() => saveConfigPatch(tmp, { sidebarInbox: { sortMode: 'invalid' } }));

    const bridgeSrc = fs.readFileSync(path.join(PLUGIN_ROOT, 'lib', 'page-bridge.js'), 'utf8');
    const sandbox = { globalThis: {}, console, Date, Math, Set, Map, Number, String, Boolean, Array, Object, BigInt, JSON };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(bridgeSrc, sandbox);
    const { computeInboxData } = sandbox.__fy1AgyRetitleBridge;
    assert.equal(typeof computeInboxData, 'function');

    const ts = sec => ({ seconds: BigInt(sec), nanos: 0 });
    const projects = [
      { id: 'proj-cron', name: 'fy1sync-hourly-triage' },
      { id: 'proj-app', name: 'Fy1Sync' },
      { id: 'outside-of-project', name: 'Outside of Project' },
    ];
    const summaries = {
      // 1. Pending confirmation + also unread + pinned -> deduplicated to awaiting_confirmation with isUnread=true & isPinned=true
      'c-confirm': {
        annotations: { title: '❓ 🐛 支付｜待确认方案', lastUserViewTime: ts(100), pinned: true },
        lastModifiedTime: ts(200),
        status: 1,
        trajectoryMetadata: { projectId: 'proj-app' },
      },
      // 2. Incomplete (newer than confirm)
      'c-incomplete': {
        annotations: { title: '⏳ ✨ 投屏｜待实测', lastUserViewTime: ts(400) },
        lastModifiedTime: ts(300),
        status: 1,
        trajectoryMetadata: { projectId: 'proj-app' },
      },
      // 3. Pure unread (newest overall, should still sort AFTER pending in attention_first)
      'c-unread': {
        annotations: { title: '✅ ⚡ 视频流｜优化完成', lastUserViewTime: ts(100) },
        lastModifiedTime: ts(500),
        status: 1,
        trajectoryMetadata: { projectId: 'proj-app' },
      },
      // 4. Unread in ignored cron project -> excluded from unread
      'c-cron-unread': {
        annotations: { title: '✅ 📅 巡检｜每小时运行' },
        lastModifiedTime: ts(600),
        status: 1,
        trajectoryMetadata: { projectId: 'proj-cron' },
      },
      // 5. Pending incomplete in ignored cron project -> still visible because it needs attention!
      'c-cron-pending': {
        annotations: { title: '⏳ 📅 巡检｜失败中断' },
        lastModifiedTime: ts(150),
        status: 1,
        trajectoryMetadata: { projectId: 'proj-cron' },
      },
      // 6. Currently open unread -> excluded
      'c-current': {
        annotations: { title: '✅ 🔎 调研｜当前打开' },
        lastModifiedTime: ts(700),
        status: 1,
        trajectoryMetadata: { projectId: 'outside-of-project' },
      },
      // 7. Currently running -> excluded from unread
      'c-running': {
        annotations: { title: '✅ 🔧 运行中任务' },
        lastModifiedTime: ts(800),
        status: 2,
        hasActivity: true,
        trajectoryMetadata: { projectId: 'proj-app' },
      },
      // 8. Archived / subagent -> excluded
      'c-archived': {
        annotations: { title: '❓ 已归档', archived: true },
        lastModifiedTime: ts(900),
        status: 1,
      },
      'c-subagent': {
        annotations: { title: '⏳ 子代理' },
        parentConversationId: 'c-confirm',
        lastModifiedTime: ts(900),
        status: 1,
      },
    };

    const res = computeInboxData({
      summaries,
      projects,
      activeId: 'c-current',
      inboxConfig: { includeUnread: true, sortMode: 'attention_first', ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
    });

    assert.deepEqual([...res.items.map(x => x.cid)], ['c-incomplete', 'c-confirm', 'c-cron-pending', 'c-unread']);
    assert.deepEqual({ ...res.counts }, { all: 4, awaiting_confirmation: 1, incomplete: 2, unread: 1 });
    assert.equal(res.items.find(x => x.cid === 'c-confirm').isUnread, true);
    assert.equal(res.items.find(x => x.cid === 'c-confirm').isPinned, true);
    assert.equal(res.items.find(x => x.cid === 'c-confirm').isRunning, false);

    // Default sortMode (omitted) sorts purely by recent time (newest first across all kinds)
    const defaultRes = computeInboxData({
      summaries,
      projects,
      activeId: 'c-current',
      inboxConfig: { includeUnread: true, ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
    });
    assert.deepEqual([...defaultRes.items.map(x => x.cid)], ['c-unread', 'c-incomplete', 'c-confirm', 'c-cron-pending']);

    // Recent sort puts newest unread first
    const recentRes = computeInboxData({
      summaries,
      projects,
      activeId: 'c-current',
      inboxConfig: { includeUnread: true, sortMode: 'recent', ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
    });
    assert.equal(recentRes.items[0].cid, 'c-unread');

    // Status group sort puts incomplete -> awaiting_confirmation -> unread
    const groupedRes = computeInboxData({
      summaries,
      projects,
      activeId: 'c-current',
      inboxConfig: { includeUnread: true, sortMode: 'status_group', ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
    });
    assert.deepEqual([...groupedRes.items.map(x => x.cid)], ['c-incomplete', 'c-cron-pending', 'c-confirm', 'c-unread']);

    // Optimistic mark-read removes c-unread immediately
    const readMap = new Map([['c-unread', 501_000]]);
    const afterRead = computeInboxData({
      summaries,
      projects,
      activeId: 'c-current',
      inboxConfig: { includeUnread: true, sortMode: 'attention_first', ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
      readOverrides: readMap,
    });
    assert.equal(afterRead.counts.unread, 0);
    assert.equal(afterRead.items.some(x => x.cid === 'c-unread'), false);

    // Clicked pure-unread item stays retained in-place while active (read state, counts decremented by 1),
    // and disappears immediately when switching to another conversation
    const viewedSummaries = {
      ...summaries,
      'c-current': {
        ...summaries['c-current'],
        annotations: { ...summaries['c-current'].annotations, lastUserViewTime: ts(800) },
      },
    };
    const retainedWhileViewing = computeInboxData({
      summaries: viewedSummaries,
      projects,
      activeId: 'c-unread',
      inboxConfig: { includeUnread: true, sortMode: 'recent', ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
      retainedUnreadId: 'c-unread',
    });
    const retainedItem = retainedWhileViewing.items.find(x => x.cid === 'c-unread');
    assert.ok(retainedItem);
    assert.equal(retainedItem.kind, 'unread');
    assert.equal(retainedItem.isCurrent, true);
    assert.equal(retainedItem.isUnread, false);
    assert.equal(retainedItem.isRetainedUnread, true);
    assert.equal(retainedWhileViewing.retainedUnreadCount, 1);
    assert.equal(retainedWhileViewing.counts.unread, 0);
    assert.equal(retainedWhileViewing.counts.all, 3);

    // Switching away to another conversation drops the retained pure-unread item immediately
    const afterSwitchAway = computeInboxData({
      summaries: {
        ...summaries,
        'c-unread': {
          ...summaries['c-unread'],
          annotations: { ...summaries['c-unread'].annotations, lastUserViewTime: ts(501) },
        },
      },
      projects,
      activeId: 'c-current',
      inboxConfig: { includeUnread: true, sortMode: 'recent', ignoredProjects: ['fy1sync-hourly-triage'] },
      attentionEnabled: true,
      retainedUnreadId: 'c-unread',
    });
    assert.equal(afterSwitchAway.items.some(x => x.cid === 'c-unread'), false);
    assert.equal(afterSwitchAway.retainedUnreadCount, 0);
    assert.equal(afterSwitchAway.counts.unread, 0);

    // Last unread item alone in inbox stays retained even when counts.all === 0
    const soleUnreadRetained = computeInboxData({
      summaries: { 'c-unread': summaries['c-unread'] },
      projects,
      activeId: 'c-unread',
      inboxConfig: { includeUnread: true, sortMode: 'recent', ignoredProjects: [] },
      attentionEnabled: true,
      retainedUnreadId: 'c-unread',
    });
    assert.equal(soleUnreadRetained.items.length, 1);
    assert.equal(soleUnreadRetained.counts.all, 0);
    assert.equal(soleUnreadRetained.counts.unread, 0);
    assert.equal(soleUnreadRetained.retainedUnreadCount, 1);

    // Regression guard: category/tech SVG icons (e.g. 4-rect design/windows/docker/react/ui icons)
    // must remain visible even if a third-party running-row monitor tags them with data-agy-sb-native-spinner
    assert.match(bridgeSrc, /display:block!important/);
    assert.match(bridgeSrc, /\[data-agy-sb-native-spinner\]\s*\{\s*display:\s*block\s*!important;/);

    // Regression guard: unified wheel handler routes all vertical scroll through single combinedTop axis
    // when outerMax > 0.5 so scrolling up from 置顶会话 -> 待处理 transitions in one gesture without latching
    assert.match(bridgeSrc, /function isTrackpadWheelEvent\(/);
    assert.match(bridgeSrc, /if \(m\.outerMax <= 0\.5\)/);
    assert.match(bridgeSrc, /applyCrossBoundaryWheel\(outer, dy, !isTrackpadWheelEvent\(e, dy\)\)/);

    // Regression guard: right-side hover cards (agy-powertools + native) and Ctrl+K palette SVG icon + More menu coverage
    assert.match(bridgeSrc, /function renderHoverCards\(/);
    assert.match(bridgeSrc, /function renderPaletteItems\(/);
    assert.match(bridgeSrc, /function ensurePortalObservers\(/);
    assert.match(bridgeSrc, /data-fy1-palette-icon-hidden/);
    assert.match(bridgeSrc, /fy1-rt-palette-more/);
    assert.match(bridgeSrc, /function getPopupMountHost\(/);
    assert.match(bridgeSrc, /dlg\.closest\('\[data-base-ui-portal\]'\)/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
