import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import {
  isIgnoredWorkspace,
  loadConfig,
  normalizeProjectIdentifier,
  redactConfig,
  resolveOpenAiApiKey,
  resolveProjectRefFromDirectory,
  saveConfigPatch,
  STANDALONE_PROJECT_ID,
  updateProjectMuteList,
} from '../plugin/lib/config.mjs';
import { applyProjectMuteAction, buildOverlayPayload } from '../plugin/sidecars/retitle/main.mjs';
import { spawnSync } from 'node:child_process';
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
import { fileUriToPath, layoutPaths } from '../plugin/lib/paths.mjs';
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

test('AgyAcpClient spawns agy acp with persistent isolated acp-gemini-dir and keeps agy -p fallback unchanged', async () => {
  const tmp = makeTempDir('fy1-retitle-acp-iso-');
  const tmpRel = makeTempDir('fy1-retitle-acp-rel-');
  const tmpBlocked = makeTempDir('fy1-retitle-acp-blk-');
  try {
    const expectedGeminiDir = path.join(tmp, 'acp-gemini-dir');
    assert.equal(layoutPaths(tmp).acpGeminiDir, expectedGeminiDir);
    assert.equal(fs.existsSync(expectedGeminiDir), false);

    const makeFakeSpawn = (spawns, checkDir) => (bin, args, opts) => {
      const targetDir = checkDir || args?.[2];
      spawns.push({
        bin,
        args: [...args],
        opts,
        dirExistedBeforeSpawn: Boolean(targetDir && fs.existsSync(targetDir) && fs.statSync(targetDir).isDirectory()),
      });
      const child = new EventEmitter();
      child.pid = 51510 + spawns.length;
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
              child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { sessionId: `warm-${spawns.length}` } }) + '\n'));
            } else if (msg.method === 'session/close') {
              child.stdout.emit('data', Buffer.from(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }) + '\n'));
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

    // 1. Initial start creates persistent acp-gemini-dir before spawn and passes exact isolation args
    const spawns = [];
    const client = new AgyAcpClient({
      dataDir: tmp,
      binary: 'fake-agy',
      spawnFn: makeFakeSpawn(spawns, expectedGeminiDir),
    });
    await client.ensureStarted();
    assert.equal(spawns.length, 1);
    assert.equal(spawns[0].bin, 'fake-agy');
    assert.equal(spawns[0].dirExistedBeforeSpawn, true);
    assert.deepEqual(spawns[0].args, [
      'acp',
      '--gemini-dir',
      expectedGeminiDir,
      '--include-default-customizations=false',
    ]);
    assert.equal(spawns[0].opts.cwd, path.join(tmp, 'worker-cwd'));
    assert.equal(spawns[0].opts.windowsHide, true);

    // 2. Restart reuses the same persistent directory without clobbering contents
    const markerPath = path.join(expectedGeminiDir, 'persist.marker');
    fs.writeFileSync(markerPath, 'keep-across-restarts', 'utf8');
    await client.close();
    await client.ensureStarted();
    assert.equal(spawns.length, 2);
    assert.deepEqual(spawns[1].args, spawns[0].args);
    assert.equal(fs.readFileSync(markerPath, 'utf8'), 'keep-across-restarts');

    // 3. Recreates acp-gemini-dir before spawn if removed externally between restarts
    await client.close();
    fs.rmSync(expectedGeminiDir, { recursive: true, force: true });
    assert.equal(fs.existsSync(expectedGeminiDir), false);
    await client.ensureStarted();
    assert.equal(spawns.length, 3);
    assert.equal(spawns[2].dirExistedBeforeSpawn, true);
    assert.equal(fs.existsSync(expectedGeminiDir), true);
    await client.close();

    // 4. Relative dataDir resolves --gemini-dir to an absolute path so child cwd does not shift it
    const relInput = path.relative(process.cwd(), tmpRel);
    const relSpawns = [];
    const relClient = new AgyAcpClient({
      dataDir: relInput,
      binary: 'fake-agy',
      spawnFn: makeFakeSpawn(relSpawns),
    });
    await relClient.ensureStarted();
    const expectedRelDir = path.resolve(tmpRel, 'acp-gemini-dir');
    assert.equal(relSpawns.length, 1);
    assert.equal(path.isAbsolute(relSpawns[0].args[2]), true);
    assert.equal(relSpawns[0].args[2], expectedRelDir);
    assert.equal(relSpawns[0].dirExistedBeforeSpawn, true);
    await relClient.close();

    // 5. Failure paths: empty dataDir and blocked acp-gemini-dir fail observably without spawning, then recover
    let badSpawnCount = 0;
    const emptyClient = new AgyAcpClient({
      dataDir: '   ',
      binary: 'fake-agy',
      spawnFn: () => { badSpawnCount++; throw new Error('should not spawn'); },
    });
    await assert.rejects(() => emptyClient.ensureStarted(), /dataDir/i);
    assert.equal(badSpawnCount, 0);

    const blockingFile = path.join(tmpBlocked, 'acp-gemini-dir');
    fs.writeFileSync(blockingFile, 'not-a-directory', 'utf8');
    const blockedSpawns = [];
    const blockedClient = new AgyAcpClient({
      dataDir: tmpBlocked,
      binary: 'fake-agy',
      spawnFn: makeFakeSpawn(blockedSpawns, blockingFile),
    });
    await assert.rejects(() => blockedClient.ensureStarted(), /EEXIST|ENOTDIR|file already exists/i);
    assert.equal(blockedSpawns.length, 0);
    // Once unblocked, startPromise must not remain stuck and restart succeeds cleanly
    fs.rmSync(blockingFile, { force: true });
    await blockedClient.ensureStarted();
    assert.equal(blockedSpawns.length, 1);
    assert.equal(blockedSpawns[0].dirExistedBeforeSpawn, true);
    await blockedClient.close();

    // 6. Regression guard: fallback `agy -p` path must NOT pass ACP-only isolation flags
    const agyCliSrc = fs.readFileSync(path.join(PLUGIN_ROOT, 'lib', 'llm', 'agy-cli.mjs'), 'utf8');
    assert.doesNotMatch(agyCliSrc, /--gemini-dir/);
    assert.doesNotMatch(agyCliSrc, /--include-default-customizations/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.rmSync(tmpRel, { recursive: true, force: true });
    fs.rmSync(tmpBlocked, { recursive: true, force: true });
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

    // Regression guard: pending inbox hover row must NOT render the "停止会话" button
    assert.doesNotMatch(bridgeSrc, /aria-label',\s*'停止会话'/);
    assert.doesNotMatch(bridgeSrc, /data-fy1-act',\s*'stop'/);
    assert.match(bridgeSrc, /label:\s*'停止'/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('projectUnread config validation, alias canonicalization, sidecar persistence, and CLI strict flags', () => {
  const tmp = makeTempDir('fy1-retitle-proj-unread-cfg-');
  try {
    const def = loadConfig(tmp);
    assert.deepEqual(def.projectUnread, {
      mutedProjects: [],
      muteMode: 'auto_read',
      respectManualUnread: true,
    });

    assert.equal(normalizeProjectIdentifier('standalone'), STANDALONE_PROJECT_ID);
    assert.equal(normalizeProjectIdentifier('Outside of Project'), STANDALONE_PROJECT_ID);
    assert.equal(normalizeProjectIdentifier('未分组会话'), STANDALONE_PROJECT_ID);
    assert.equal(normalizeProjectIdentifier('  proj-123  '), 'proj-123');

    // Muting upgrades legacy name to stable projectId and deduplicates aliases; unmuting strips all matching forms
    let list = ['Fy1Sync', 'standalone'];
    list = updateProjectMuteList(list, { projectId: 'uuid-fy1sync', projectName: 'Fy1Sync', muted: true });
    assert.deepEqual(list, ['standalone', 'uuid-fy1sync']);
    list = updateProjectMuteList(list, { projectId: 'outside-of-project', projectName: 'Outside of Project', muted: false });
    assert.deepEqual(list, ['uuid-fy1sync']);
    list = updateProjectMuteList(list, { projectId: 'uuid-fy1sync', projectName: 'Fy1Sync Renamed', muted: false });
    assert.deepEqual(list, []);

    // Directory-backed resolution lets CLI mute/unmute by display name match stored stable projectId
    const dir = [
      { projectId: 'proj-app', name: 'Fy1Sync' },
      { projectId: 'proj-dup-1', name: 'Dup' },
      { projectId: 'proj-dup-2', name: 'Dup' },
    ];
    const resolvedByName = resolveProjectRefFromDirectory('Fy1Sync', dir);
    assert.deepEqual(resolvedByName, { projectId: 'proj-app', projectName: 'Fy1Sync' });
    assert.deepEqual(updateProjectMuteList(['proj-app'], { ...resolvedByName, muted: false }), []);
    assert.deepEqual(updateProjectMuteList(['Fy1Sync'], { ...resolvedByName, muted: true }), ['proj-app']);
    assert.throws(() => resolveProjectRefFromDirectory('Dup', dir), /Ambiguous project name/);

    // Validation guards
    assert.throws(() => saveConfigPatch(tmp, { projectUnread: { muteMode: 'invalid' } }));
    assert.throws(() => saveConfigPatch(tmp, { projectUnread: { respectManualUnread: 'yes' } }));
    assert.throws(() => saveConfigPatch(tmp, { projectUnread: { mutedProjects: 'not-array' } }));
    assert.throws(() => saveConfigPatch(tmp, { projectUnread: { mutedProjects: ['   '] } }));

    // Sidecar action handler persists muted projects & buildOverlayPayload exposes projectUnread
    const reg = loadIconRegistry(PLUGIN_ROOT);
    applyProjectMuteAction(tmp, { type: 'mute_project_unread', projectId: 'proj-cron', projectName: 'fy1sync-hourly-triage' });
    applyProjectMuteAction(tmp, { type: 'mute_project_unread', projectId: 'standalone', projectName: 'Standalone' });
    const payload = buildOverlayPayload(tmp, reg);
    assert.deepEqual(payload.projectUnread, {
      mutedProjects: ['proj-cron', 'outside-of-project'],
      muteMode: 'auto_read',
      respectManualUnread: true,
    });
    applyProjectMuteAction(tmp, { type: 'unmute_project_unread', projectId: 'outside-of-project', projectName: 'Outside of Project' });
    assert.deepEqual(loadConfig(tmp).projectUnread.mutedProjects, ['proj-cron']);

    // CLI configure & strict flag parsing + disconnected unread handling
    const cliPath = path.join(PLUGIN_ROOT, 'scripts', 'cli.mjs');
    const env = {
      ...process.env,
      FY1_AGY_RETITLE_DATA: tmp,
      FY1_AGY_CDP_PORT_FILE: path.join(tmp, 'nonexistent-port-file'),
    };
    const rOk = spawnSync(process.execPath, [
      cliPath,
      'configure',
      '--mute-project-unread', 'standalone',
      '--project-unread-mode', 'hide_dot',
      '--respect-manual-unread', 'off',
    ], { encoding: 'utf8', env });
    assert.equal(rOk.status, 0, rOk.stderr);
    const cfgAfterCli = JSON.parse(rOk.stdout);
    assert.deepEqual(cfgAfterCli.projectUnread, {
      mutedProjects: ['proj-cron', 'outside-of-project'],
      muteMode: 'hide_dot',
      respectManualUnread: false,
    });

    const rUnmute = spawnSync(process.execPath, [
      cliPath,
      'configure',
      '--unmute-project-unread', '未分组会话',
    ], { encoding: 'utf8', env });
    assert.equal(rUnmute.status, 0, rUnmute.stderr);
    assert.deepEqual(JSON.parse(rUnmute.stdout).projectUnread.mutedProjects, ['proj-cron']);

    // Bare flag without value must fail cleanly instead of muting "true"
    const rBadFlag = spawnSync(process.execPath, [cliPath, 'configure', '--mute-project-unread'], { encoding: 'utf8', env });
    assert.notEqual(rBadFlag.status, 0);

    // Invalid boolean value for --respect-manual-unread must fail instead of silently turning false
    const rBadBool = spawnSync(process.execPath, [cliPath, 'configure', '--respect-manual-unread', 'maybe'], { encoding: 'utf8', env });
    assert.notEqual(rBadBool.status, 0);

    // Disconnected unread command returns structured cdp_disconnected error with non-zero exit code
    const rUnread = spawnSync(process.execPath, [cliPath, 'unread'], { encoding: 'utf8', env });
    assert.notEqual(rUnread.status, 0);
    const unreadJson = JSON.parse(rUnread.stdout);
    assert.equal(unreadJson.ok, false);
    assert.equal(unreadJson.reason, 'cdp_disconnected');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('page-bridge per-project unread collection, auto-mute protection boundaries, runtime RPC contract, and pause/race guards', async () => {
  const bridgeSrc = fs.readFileSync(path.join(PLUGIN_ROOT, 'lib', 'page-bridge.js'), 'utf8');
  const ts = sec => ({ seconds: BigInt(sec), nanos: 0 });

  const projects = [
    { id: 'proj-cron', name: 'Renamed Triage' },
    { id: 'proj-app', name: 'Fy1Sync' },
    { id: 'proj-dup-1', name: 'DuplicateName' },
    { id: 'proj-dup-2', name: 'DuplicateName' },
    { id: 'outside-of-project', name: 'Outside of Project' },
  ];

  const summaries = {
    // 1. Normal unread in muted project (by stable projectId even after rename)
    'c-cron-1': {
      annotations: { title: '✅ 巡检｜批次 1', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(300),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    // 2. Manual Mark Unread in muted project (with modMs > viewMs too -> must NOT fall through when respectManualUnread=true!)
    'c-cron-manual': {
      annotations: { title: '✅ 巡检｜手动未读', lastUserViewTime: ts(100), markedAsUnread: true },
      lastModifiedTime: ts(320),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    // 3. Waiting for confirmation in muted project -> must NOT be touched
    'c-cron-waiting': {
      annotations: { title: '✅ 巡检｜待审批', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(350),
      status: 1,
      waitingSteps: [{ stepIndex: 3 }],
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    // 4. Idle root with an active child subagent (hasActivity: true) -> must NOT be touched!
    'c-cron-parent': {
      annotations: { title: '✅ 巡检｜子任务运行中', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(360),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    'c-cron-child': {
      annotations: { title: '子代理' },
      parentConversationId: 'c-cron-parent',
      lastModifiedTime: ts(370),
      status: 1,
      hasActivity: true,
      trajectoryMetadata: { projectId: 'proj-cron', nestingDepth: 1 },
    },
    // 5. Killed & archived in muted project -> excluded everywhere
    'c-cron-killed': {
      annotations: { title: '✅ 已中止', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(400),
      status: 1,
      killed: true,
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    'c-cron-archived': {
      annotations: { title: '✅ 已归档', lastUserViewTime: ts(100), archived: true },
      lastModifiedTime: ts(400),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    // 6. Pending attention + unread in muted project -> still visible in inbox as pending attention
    'c-cron-attn': {
      annotations: { title: '⏳ 巡检｜待收尾', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(310),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-cron' },
    },
    // 7. Unread in unmuted project + currently open chat
    'c-app-unread': {
      annotations: { title: '✅ 功能｜新消息', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(500),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-app' },
    },
    'c-app-current': {
      annotations: { title: '✅ 当前打开', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(600),
      status: 1,
      trajectoryMetadata: { projectId: 'proj-app' },
    },
    // 8. Standalone conversation with empty projectId -> normalized to outside-of-project
    'c-standalone-empty': {
      annotations: { title: '✅ 独立会话｜无项目', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(450),
      status: 1,
      trajectoryMetadata: {},
    },
  };

  // Pure sandbox test first
  const pureSandbox = { globalThis: {}, console, Date, Math, Set, Map, Number, String, Boolean, Array, Object, BigInt, JSON };
  pureSandbox.globalThis = pureSandbox;
  vm.runInNewContext(bridgeSrc, pureSandbox);
  const B = pureSandbox.__fy1AgyRetitleBridge;

  // 1. Active root detection catches hasActivity-only child subagent
  const activeRoots = B.collectActiveRootIds(summaries);
  assert.equal(activeRoots.has('c-cron-parent'), true);

  // 2. collectProjectUnreadEntries: manual-only vs include-manual, excludes waiting/active-child/killed/archived
  const allCronUnread = B.collectProjectUnreadEntries({
    summaries,
    projects,
    projectId: 'proj-cron',
    activeId: 'c-app-current',
    includeManualUnread: true,
  });
  assert.deepEqual([...allCronUnread.map(x => x.cid)].sort(), ['c-cron-1', 'c-cron-attn', 'c-cron-manual']);

  const nonManualCronUnread = B.collectProjectUnreadEntries({
    summaries,
    projects,
    projectId: 'proj-cron',
    activeId: 'c-app-current',
    includeManualUnread: false,
  });
  assert.deepEqual([...nonManualCronUnread.map(x => x.cid)].sort(), ['c-cron-1', 'c-cron-attn']);

  // Empty projectId maps cleanly to outside-of-project and matches standalone aliases
  const standaloneUnread = B.collectProjectUnreadEntries({
    summaries,
    projects,
    projectId: 'standalone',
    activeId: 'c-app-current',
    includeManualUnread: true,
  });
  assert.deepEqual([...standaloneUnread.map(x => x.cid)], ['c-standalone-empty']);

  // Auto-read override ({ tsMs, clearManual: false }) must NOT suppress manual markedAsUnread
  const autoOverrideMap = new Map([['c-cron-manual', { tsMs: 999_000, clearManual: false, setAt: Date.now() }]]);
  const stillManualUnread = B.collectProjectUnreadEntries({
    summaries,
    projects,
    projectId: 'proj-cron',
    activeId: 'c-app-current',
    readOverrides: autoOverrideMap,
    includeManualUnread: true,
  });
  assert.equal(stillManualUnread.some(x => x.cid === 'c-cron-manual'), true);

  // 3. computeAutoMuteTargets: respectManualUnread, hide_dot, idempotency, version advance, cooldown cap
  const puCfg = { mutedProjects: ['proj-cron'], muteMode: 'auto_read', respectManualUnread: true };
  const autoTargets = B.computeAutoMuteTargets({ summaries, projects, activeId: 'c-app-current', projectUnreadCfg: puCfg });
  assert.deepEqual([...autoTargets.map(x => x.cid)].sort(), ['c-cron-1', 'c-cron-attn']);

  const hideDotTargets = B.computeAutoMuteTargets({
    summaries,
    projects,
    activeId: 'c-app-current',
    projectUnreadCfg: { ...puCfg, muteMode: 'hide_dot' },
  });
  assert.equal(hideDotTargets.length, 0);

  // Idempotent skip for same modMs, re-trigger on newer modMs
  const processed = new Map([['c-cron-1', '300000']]);
  const afterProcessed = B.computeAutoMuteTargets({
    summaries,
    projects,
    activeId: 'c-app-current',
    projectUnreadCfg: puCfg,
    processedVersions: processed,
  });
  assert.equal(afterProcessed.some(x => x.cid === 'c-cron-1'), false);

  const newerSummaries = {
    ...summaries,
    'c-cron-1': { ...summaries['c-cron-1'], lastModifiedTime: ts(305) },
  };
  const afterNewTurn = B.computeAutoMuteTargets({
    summaries: newerSummaries,
    projects,
    activeId: 'c-app-current',
    projectUnreadCfg: puCfg,
    processedVersions: processed,
  });
  assert.equal(afterNewTurn.some(x => x.cid === 'c-cron-1' && x.version === '305000'), true);

  // Cooldown / max-attempt guard
  const cooldowns = new Map([['c-cron-attn', { version: '310000', attempts: 3, until: 0 }]]);
  const afterCap = B.computeAutoMuteTargets({
    summaries,
    projects,
    activeId: 'c-app-current',
    projectUnreadCfg: puCfg,
    failedCooldowns: cooldowns,
    now: Date.now() + 60_000,
  });
  assert.equal(afterCap.some(x => x.cid === 'c-cron-attn'), false);

  // 4. computeInboxData: muted project suppresses pure unread & retained row, keeps attention & manual unread (when respected), excludes killed
  const inboxRes = B.computeInboxData({
    summaries,
    projects,
    activeId: 'c-cron-1',
    inboxConfig: { includeUnread: true, sortMode: 'recent', ignoredProjects: [] },
    projectUnreadConfig: puCfg,
    attentionEnabled: true,
    retainedUnreadId: 'c-cron-1',
  });
  const inboxCids = [...inboxRes.items.map(x => x.cid)];
  assert.equal(inboxCids.includes('c-cron-1'), false, 'muted pure unread & retained row must be suppressed');
  assert.equal(inboxCids.includes('c-cron-killed'), false, 'killed conversation must be excluded');
  assert.equal(inboxCids.includes('c-cron-attn'), true, 'pending attention in muted project must stay visible');
  assert.equal(inboxCids.includes('c-cron-manual'), true, 'manual unread in muted project stays visible when respectManualUnread=true');
  assert.equal(inboxCids.includes('c-app-unread'), true);

  const inboxIgnoreManual = B.computeInboxData({
    summaries,
    projects,
    activeId: 'c-app-current',
    inboxConfig: { includeUnread: true, sortMode: 'recent', ignoredProjects: [] },
    projectUnreadConfig: { ...puCfg, respectManualUnread: false },
    attentionEnabled: true,
  });
  assert.equal(inboxIgnoreManual.items.some(x => x.cid === 'c-cron-manual'), false);

  // 5. Runtime sandbox with mocked Redux store, service, and timers: verify RPC payload shape, pause guard, and CLI contract
  const rpcCalls = [];
  let failNextRpc = false;
  let deferredRpc = null;
  const liveSummaries = structuredClone(summaries);
  const mockStore = {
    getState: () => ({
      trajectorySummaries: { summaries: liveSummaries },
      sidebarProjects: { projects },
    }),
    dispatch() {},
    subscribe() { return () => {}; },
  };
  const mockSvc = {
    async updateConversationAnnotations(cids, patch, persist) {
      rpcCalls.push({ cids: [...cids], patch: { ...patch }, persist });
      if (deferredRpc) {
        const p = deferredRpc;
        deferredRpc = null;
        await p;
      }
      if (failNextRpc) {
        failNextRpc = false;
        throw new Error('simulated rpc error');
      }
      for (const cid of cids) {
        const entry = liveSummaries[cid];
        if (!entry) continue;
        entry.annotations = entry.annotations || {};
        if (patch.lastUserViewTime) entry.annotations.lastUserViewTime = patch.lastUserViewTime;
        if (patch.markedAsUnread !== undefined) entry.annotations.markedAsUnread = patch.markedAsUnread;
      }
    },
  };
  const mockRouter = { state: { location: { pathname: '/c/c-app-current' } }, navigate: async () => {}, subscribe: () => () => {} };
  const fakeAnchor = {
    __reactFiber$mock: {
      tag: 10,
      memoizedProps: { value: { store: mockStore } },
      return: {
        tag: 10,
        memoizedProps: { value: mockSvc },
        return: {
          tag: 10,
          memoizedProps: { value: mockRouter },
          return: null,
        },
      },
    },
  };
  const runtimeSandbox = {
    globalThis: {},
    console,
    Date,
    Math,
    Set,
    Map,
    Number,
    String,
    Boolean,
    Array,
    Object,
    BigInt,
    JSON,
    Promise,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    window: { addEventListener() {}, removeEventListener() {} },
    document: {
      head: { appendChild() {} },
      createElement() { return { setAttribute() {}, remove() {}, style: { setProperty() {}, removeProperty() {} } }; },
      querySelector(sel) { return sel.includes('Message input') ? fakeAnchor : null; },
      querySelectorAll() { return []; },
      addEventListener() {},
      removeEventListener() {},
      documentElement: { addEventListener() {}, removeEventListener() {}, appendChild() {} },
    },
  };
  runtimeSandbox.globalThis = runtimeSandbox;
  vm.runInNewContext(bridgeSrc, runtimeSandbox);
  const RT = runtimeSandbox.__fy1AgyRetitleBridge;

  // listProjectUnread returns ok: true envelope with per-project unread counts
  RT.syncOverlay({ enabled: true, projectUnread: { mutedProjects: ['proj-cron'], muteMode: 'auto_read', respectManualUnread: true } });
  const listed = RT.listProjectUnread();
  assert.equal(listed.ok, true);
  const cronRow = listed.projects.find(p => p.projectId === 'proj-cron');
  assert.equal(cronRow.muted, true);
  assert.equal(cronRow.unreadCount, 3);
  assert.equal(cronRow.manualUnreadCount, 1);

  // runAutoMutePass sends ONLY lastUserViewTime (NO markedAsUnread: false) so concurrent manual unread cannot be clobbered!
  const autoOk = await RT.runAutoMutePass();
  assert.equal(autoOk, true);
  assert.equal(rpcCalls.length, 1);
  assert.deepEqual([...rpcCalls[0].cids].sort(), ['c-cron-1', 'c-cron-attn']);
  assert.equal('markedAsUnread' in rpcCalls[0].patch, false);
  assert.equal(liveSummaries['c-cron-manual'].annotations.markedAsUnread, true);

  // Second runAutoMutePass is a strict no-op (idempotent)
  assert.equal(await RT.runAutoMutePass(), false);
  assert.equal(rpcCalls.length, 1);

  // Native Mark Unread (false -> true) clears stale optimistic override on reconcileOptimisticRead
  liveSummaries['c-cron-1'].annotations.markedAsUnread = true;
  RT.reconcileOptimisticRead(liveSummaries);
  const afterNativeMark = RT.listProjectUnread().projects.find(p => p.projectId === 'proj-cron');
  assert.equal(afterNativeMark.manualUnreadCount, 2);

  // markProjectRead clears ALL unread including manual unread, and distinguishes not_found / ambiguous / write_failed
  const notFound = await RT.markProjectRead('no-such-project');
  assert.equal(notFound.ok, false);
  assert.equal(notFound.reason, 'project_not_found');

  const ambiguous = await RT.markProjectRead('DuplicateName');
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.reason, 'ambiguous_project_name');
  assert.equal(ambiguous.matches.length, 2);

  failNextRpc = true;
  const failedWrite = await RT.markProjectRead('Fy1Sync');
  assert.equal(failedWrite.ok, false);
  assert.equal(failedWrite.reason, 'write_failed');

  const okRead = await RT.markProjectRead('Fy1Sync');
  assert.equal(okRead.ok, true);
  assert.equal(okRead.projectId, 'proj-app');
  assert.equal(okRead.markedCount, 1);
  assert.deepEqual([...okRead.conversationIds], ['c-app-unread']);
  assert.equal(rpcCalls[rpcCalls.length - 1].patch.markedAsUnread, false);

  // Fresh bridge listProjectUnread(configOverride) reflects persisted config even before syncOverlay pushes state
  const freshSandbox = {
    globalThis: {},
    console, Date, Math, Set, Map, Number, String, Boolean, Array, Object, BigInt, JSON,
    setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    window: { addEventListener() {}, removeEventListener() {} },
    document: {
      head: { appendChild() {} },
      createElement() { return { setAttribute() {}, remove() {}, style: { setProperty() {}, removeProperty() {} } }; },
      querySelector(sel) { return sel.includes('Message input') ? fakeAnchor : null; },
      querySelectorAll() { return []; },
      addEventListener() {}, removeEventListener() {},
      documentElement: { addEventListener() {}, removeEventListener() {}, appendChild() {} },
    },
  };
  freshSandbox.globalThis = freshSandbox;
  vm.runInNewContext(bridgeSrc, freshSandbox);
  const freshListed = freshSandbox.__fy1AgyRetitleBridge.listProjectUnread({
    enabled: false,
    sidebarInbox: { ignoredProjects: ['Fy1Sync'] },
    projectUnread: { mutedProjects: ['proj-cron'], muteMode: 'hide_dot', respectManualUnread: false },
  });
  assert.equal(freshListed.ok, true);
  assert.equal(freshListed.enabled, false);
  assert.equal(freshListed.muteMode, 'hide_dot');
  assert.equal(freshListed.respectManualUnread, false);
  assert.equal(freshListed.projects.find(p => p.projectId === 'proj-cron').muted, true);
  assert.equal(freshListed.projects.find(p => p.projectId === 'proj-app').ignoredInInbox, true);
  freshSandbox.__fy1AgyRetitleBridge.dispose();

  // Pause (enabled: false) blocks auto-mute writes and invalidates in-flight completion
  liveSummaries['c-cron-1'].annotations.markedAsUnread = false;
  liveSummaries['c-cron-1'].lastModifiedTime = ts(900);
  liveSummaries['c-cron-1'].annotations.lastUserViewTime = ts(100);
  let releaseDeferred;
  deferredRpc = new Promise(r => { releaseDeferred = r; });
  const inFlight = RT.runAutoMutePass();
  RT.syncOverlay({ enabled: false, projectUnread: { mutedProjects: ['proj-cron'], muteMode: 'auto_read', respectManualUnread: true } });
  releaseDeferred();
  await inFlight;
  // While paused, further passes do nothing
  liveSummaries['c-cron-1'].lastModifiedTime = ts(950);
  liveSummaries['c-cron-1'].annotations.lastUserViewTime = ts(100);
  const beforePausedCalls = rpcCalls.length;
  assert.equal(await RT.runAutoMutePass(), false);
  assert.equal(rpcCalls.length, beforePausedCalls);

  RT.dispose();
});

test('page-bridge standalone header without native rightHost never nests strips and external button removal self-heals', () => {
  const bridgeSrc = fs.readFileSync(path.join(PLUGIN_ROOT, 'lib', 'page-bridge.js'), 'utf8');
  const ts = sec => ({ seconds: BigInt(sec), nanos: 0 });

  // Minimal DOM node tree with classList, attributes, children, closest, :scope querySelector & MutationObserver capture
  const observers = [];
  class MiniEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.nodeType = 1;
      this.attrs = new Map();
      this.children = [];
      this.parentElement = null;
      this.innerHTML = '';
      this.title = '';
      this._className = '';
      this.style = {
        _props: new Map(),
        setProperty(k, v) { this._props.set(k, v); },
        removeProperty(k) { this._props.delete(k); },
      };
      this.classList = {
        contains: cls => this._className.split(/\s+/).filter(Boolean).includes(cls),
      };
    }
    get className() { return this._className; }
    set className(v) { this._className = String(v || ''); }
    get isConnected() {
      let cur = this;
      while (cur.parentElement) cur = cur.parentElement;
      return cur.tagName === 'DOCUMENT';
    }
    get firstElementChild() { return this.children[0] || null; }
    get firstChild() { return this.children[0] || null; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    appendChild(child) {
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentElement = null;
      }
      return child;
    }
    remove() {
      if (this.parentElement) this.parentElement.removeChild(this);
    }
    matches(sel) {
      return sel.split(',').some(part => {
        const s = part.trim();
        if (!s) return false;
        const chunks = s.match(/(?:\.[^.\[\s>]+|\[[^\]]+\])/g) || [];
        if (!chunks.length) return false;
        return chunks.every(tok => {
          if (tok.startsWith('.')) return this.classList.contains(tok.slice(1));
          const m = tok.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
          if (!m) return false;
          if (m[2] === undefined) return this.hasAttribute(m[1]);
          return this.getAttribute(m[1]) === m[2];
        });
      });
    }
    closest(sel) {
      for (let cur = this; cur && cur.nodeType === 1; cur = cur.parentElement) {
        if (cur.matches(sel)) return cur;
      }
      return null;
    }
    querySelectorAll(sel) {
      const parts = sel.split(',').map(p => p.trim()).filter(Boolean);
      const out = [];
      const walk = (node, directOnly, matchSel) => {
        for (const ch of node.children) {
          if (ch.matches(matchSel) && !out.includes(ch)) out.push(ch);
          if (!directOnly) walk(ch, false, matchSel);
        }
      };
      for (const p of parts) {
        if (p.startsWith(':scope > ')) {
          walk(this, true, p.slice(9).trim());
        } else if (p.includes(' > ')) {
          const [p1, p2] = p.split(' > ').map(x => x.trim());
          const parents = this.querySelectorAll(p1);
          for (const par of parents) {
            for (const ch of par.children) {
              if (ch.matches(p2) && !out.includes(ch)) out.push(ch);
            }
          }
        } else if (p.includes(' ')) {
          const [p1, ...rest] = p.split(/\s+/);
          const parents = this.querySelectorAll(p1);
          for (const par of parents) {
            for (const sub of par.querySelectorAll(rest.join(' '))) {
              if (!out.includes(sub)) out.push(sub);
            }
          }
        } else {
          walk(this, false, p);
        }
      }
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  const docRoot = new MiniEl('DOCUMENT');
  const nav = new MiniEl('nav');
  nav.setAttribute('role', 'navigation');
  nav.setAttribute('aria-label', 'Sidebar');
  docRoot.appendChild(nav);

  // Standalone header with NO native right-side DIV (only h2 inside inner)
  const dropWrap = new MiniEl('div');
  dropWrap.setAttribute('data-sidebar-section-drop-id', 'standalone');
  const sectionHeader = new MiniEl('div');
  sectionHeader.setAttribute('data-testid', 'section-header');
  sectionHeader.setAttribute('data-section-id', 'standalone');
  const inner = new MiniEl('div');
  inner.className = 'group/section-header flex items-center justify-between';
  const h2 = new MiniEl('h2');
  inner.appendChild(h2);
  sectionHeader.appendChild(inner);
  dropWrap.appendChild(sectionHeader);
  nav.appendChild(dropWrap);

  const summaries = {
    'c-standalone-1': {
      annotations: { title: '✅ 独立会话', lastUserViewTime: ts(100) },
      lastModifiedTime: ts(300),
      status: 1,
      trajectoryMetadata: { projectId: 'outside-of-project' },
    },
  };
  const stObj = {
    trajectorySummaries: { summaries },
    sidebarProjects: { projects: [{ id: 'outside-of-project', name: 'Outside of Project' }] },
  };
  nav.__reactFiber$dom = {
    tag: 10,
    memoizedProps: { value: { store: { getState: () => stObj, dispatch() {}, subscribe: () => () => {} } } },
    return: null,
  };

  let scheduledRenders = 0;
  let queuedRaf = null;
  const domSandbox = {
    globalThis: {},
    console, Date, Math, Set, Map, Number, String, Boolean, Array, Object, BigInt, JSON,
    setTimeout, clearTimeout,
    requestAnimationFrame: cb => { scheduledRenders++; queuedRaf = cb; return scheduledRenders; },
    cancelAnimationFrame: () => { queuedRaf = null; },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe() {}
      disconnect() {}
    },
    window: { addEventListener() {}, removeEventListener() {} },
    document: {
      head: { appendChild() {} },
      body: docRoot,
      createElement: tag => new MiniEl(tag),
      querySelector: sel => (sel.includes('[role="navigation"][aria-label="Sidebar"]') ? nav : docRoot.querySelector(sel)),
      querySelectorAll: sel => docRoot.querySelectorAll(sel),
      addEventListener() {}, removeEventListener() {},
      documentElement: { addEventListener() {}, removeEventListener() {}, appendChild() {} },
    },
  };
  domSandbox.globalThis = domSandbox;
  vm.runInNewContext(bridgeSrc, domSandbox);
  const DB = domSandbox.__fy1AgyRetitleBridge;

  DB.syncOverlay({ enabled: true, sidebarInbox: { enabled: false }, projectUnread: { mutedProjects: [], muteMode: 'auto_read', respectManualUnread: true } });

  // Render repeatedly -> standalone without native rightHost must keep strictly 1 strip (never nest 1 -> 2!)
  DB.renderProjectHeaders(stObj);
  DB.renderProjectHeaders(stObj);
  DB.renderProjectHeaders(stObj);
  const strips = sectionHeader.querySelectorAll('.fy1-rt-proj-actions');
  assert.equal(strips.length, 1);
  assert.equal(strips[0].parentElement, inner);
  assert.equal(strips[0].querySelectorAll('.fy1-rt-proj-btn').length, 2);

  // External removal of read button inside strip (WITHOUT data-fy1-removing) -> observer must schedule render and restore button!
  const readBtn = strips[0].querySelector('[data-fy1-proj-act="read"]');
  assert.ok(readBtn);
  readBtn.remove();
  assert.equal(strips[0].querySelectorAll('.fy1-rt-proj-btn').length, 1);
  const sidebarObs = observers[observers.length - 1];
  const beforeRenders = scheduledRenders;
  sidebarObs.cb([{ type: 'childList', target: strips[0], addedNodes: [], removedNodes: [readBtn] }]);
  assert.equal(scheduledRenders, beforeRenders + 1, 'external button removal inside strip must trigger re-render');
  if (queuedRaf) { const fn = queuedRaf; queuedRaf = null; fn(); }
  assert.equal(strips[0].querySelectorAll('.fy1-rt-proj-btn').length, 2, 're-render must restore externally removed button');

  // Intentional removal marked with data-fy1-removing="1" must NOT trigger re-render loop
  const intentional = strips[0].querySelector('[data-fy1-proj-act="read"]');
  intentional.setAttribute('data-fy1-removing', '1');
  const beforeIntentional = scheduledRenders;
  sidebarObs.cb([{ type: 'childList', target: strips[0], addedNodes: [], removedNodes: [intentional] }]);
  assert.equal(scheduledRenders, beforeIntentional, 'intentional removal must not self-trigger observer loop');

  // Native project-header button parity guards:
  // 1. Buttons use data-fy1-tip + aria-label + data-no-drag, NEVER browser raw title tooltips
  for (const btn of strips[0].querySelectorAll('.fy1-rt-proj-btn')) {
    assert.equal(btn.getAttribute('title'), null, 'project action buttons must not set raw browser title');
    assert.ok(btn.getAttribute('data-fy1-tip'), 'project action buttons must provide data-fy1-tip');
    assert.equal(btn.getAttribute('data-no-drag'), '');
    assert.match(btn.className, /hover:bg-secondary/);
    assert.match(btn.className, /hover:bg-sidebar-secondary/);
    assert.match(btn.innerHTML, /width="13"/);
  }
  // 2. Sync visibility + padding-right with native opacity-100 (child-row hover & open menu) with 0ms default transition
  assert.match(bridgeSrc, /:has\(> \[data-testid="project-header-actions"\]\.opacity-100\) > \.\$\{PROJ_ACTIONS_CLASS\}/);
  assert.match(bridgeSrc, /:has\(> \[data-testid="project-header-actions"\]\.opacity-100\) \[data-testid="project-header"\]/);
  assert.match(bridgeSrc, /compact-tooltip surface-glass bg-card text-secondary-foreground/);
  assert.doesNotMatch(bridgeSrc, /\.\$\{PROJ_BTN_CLASS\}\[data-muted="1"\]/);

  DB.dispose();
});
