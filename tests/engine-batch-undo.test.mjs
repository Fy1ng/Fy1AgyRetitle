import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { backfillDonePrefix, clearAllAttention, runBatchAttentionScan, setConversationAttention } from '../plugin/lib/attention.mjs';
import { runBatchRetitle, scanHistoricalCandidates } from '../plugin/lib/batch.mjs';
import { loadConfig } from '../plugin/lib/config.mjs';
import { processConversation, undoRename } from '../plugin/lib/engine.mjs';
import { loadIconRegistry } from '../plugin/lib/icons.mjs';
import { buildUsageReport, readIconMap, startUsageAttempt } from '../plugin/lib/ledger.mjs';
import { AntigravityStorage } from '../plugin/lib/storage.mjs';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugin');

function makeTempDir(prefix = 'fy1-retitle-eng-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function seedFakeAppDir(appDir, rows) {
  fs.mkdirSync(path.join(appDir, 'annotations'), { recursive: true });
  const dbPath = path.join(appDir, 'conversation_summaries.db');
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE conversation_summaries (
      conversation_id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT "",
      preview TEXT NOT NULL DEFAULT "",
      step_count INTEGER NOT NULL DEFAULT 0,
      last_modified_time TEXT NOT NULL DEFAULT "",
      workspace_uris TEXT NOT NULL DEFAULT "[]",
      project_id TEXT NOT NULL DEFAULT "",
      parent_conversation_id TEXT NOT NULL DEFAULT "",
      nesting_depth INTEGER NOT NULL DEFAULT 0
    );
    CREATE VIRTUAL TABLE conversations_fts USING fts5(conversation_id UNINDEXED, chunk_index UNINDEXED, title);
  `);
  const ins = db.prepare(
    'INSERT INTO conversation_summaries (conversation_id, title, preview, step_count, last_modified_time, workspace_uris, project_id, parent_conversation_id, nesting_depth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insFts = db.prepare('INSERT INTO conversations_fts (conversation_id, chunk_index, title) VALUES (?, -1, ?)');

  for (const r of rows) {
    ins.run(
      r.id, r.dbTitle || '', r.dbTitle || '', r.steps || 2,
      r.mtime || '2026-11-27T00:00:00Z', JSON.stringify(r.workspaces || []),
      r.projectId || 'proj-1', r.parentId || '', r.nestingDepth || 0,
    );
    insFts.run(r.id, r.dbTitle || '');

    if (r.pbtxt !== undefined) {
      fs.writeFileSync(path.join(appDir, 'annotations', `${r.id}.pbtxt`), r.pbtxt, 'utf8');
    }
    if (r.turns) {
      const logDir = path.join(appDir, 'brain', r.id, '.system_generated', 'logs');
      fs.mkdirSync(logDir, { recursive: true });
      fs.writeFileSync(
        path.join(logDir, 'transcript.jsonl'),
        r.turns.map(t => JSON.stringify(t)).join('\n') + '\n',
        'utf8',
      );
    }
  }
  db.close();
}

test('engine handles rename, confirmation skip, manual title lock, conflict retry, and undo', async () => {
  const tmp = makeTempDir();
  try {
    const appDir = path.join(tmp, 'app');
    const dataDir = path.join(tmp, 'data');
    const cid1 = '11111111-2222-4333-8444-555555555555';
    const cid2 = '22222222-3333-4444-8555-666666666666';

    seedFakeAppDir(appDir, [
      {
        id: cid1,
        dbTitle: 'Initial English Stub',
        turns: [
          { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>排查 Docker 容器内存泄漏</USER_REQUEST>' },
          { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已检查 cgroup 限制与堆增长。' },
        ],
      },
      {
        id: cid2,
        dbTitle: '✅ 🐳 容器服务｜内存泄漏排查',
        pbtxt: 'title:"✅ 🐳 容器服务｜内存泄漏排查"\n',
        turns: [
          { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>已有重名会话</USER_REQUEST>' },
        ],
      },
    ]);

    const cdpApplied = [];
    const fakeCdp = {
      async applyTitle(id, title) {
        cdpApplied.push({ id, title });
        // Also mirror to pbtxt so subsequent reads reflect it cleanly in test
        fs.writeFileSync(path.join(appDir, 'annotations', `${id}.pbtxt`), `title:"${title}"\n`, 'utf8');
        return true;
      },
    };
    const backend = new AntigravityStorage({ dataRoot: appDir, rpcClient: null, cdpBridge: fakeCdp });
    const reg = loadIconRegistry(PLUGIN_ROOT);
    const cfg = loadConfig(dataDir);

    let modelCalls = 0;
    const generator = async ctx => {
      modelCalls++;
      if (ctx.conflicting_titles?.length) {
        return {
          candidate: { action: 'rename', category: 'container', icon: 'tech:docker', title: 'Docker 内存｜容器泄漏排查', reason: '消除重名' },
          usage: { total_tokens: 120 },
        };
      }
      return {
        candidate: { action: 'rename', category: 'container', icon: 'tech:docker', title: '容器服务｜内存泄漏排查', reason: '明确目标' },
        usage: { total_tokens: 100 },
      };
    };

    // 1. First run: hits conflict with cid2, retries automatically, writes via CDP hot-refresh
    const r1 = await processConversation({ backend, generator, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(r1.status, 'renamed');
    assert.equal(r1.write_backend, 'cdp_hot_refresh');
    assert.equal(r1.title, '✅ 🐳 Docker 内存｜容器泄漏排查');
    assert.equal(r1.icon_id, 'tech:docker');
    assert.equal(modelCalls, 2);
    assert.equal(cdpApplied.length, 1);
    assert.equal(readIconMap(dataDir)[cid1].iconId, 'tech:docker');

    // 2. Append pure confirmation "好的！" -> zero model calls
    const tpath = backend.transcriptPath(cid1);
    fs.appendFileSync(tpath, JSON.stringify({ step_index: 4, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>好的！</USER_REQUEST>' }) + '\n');
    const r2 = await processConversation({ backend, generator, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(r2.status, 'kept');
    assert.equal(r2.skip_reason, 'confirmation_only');
    assert.equal(modelCalls, 2);

    // 3. Undo restores previous title and clears icon mapping
    const u1 = await undoRename({ backend, dataDir, config: cfg, conversationId: cid1 });
    assert.equal(u1.status, 'undone');
    assert.equal(u1.restored, 1);
    assert.equal(u1.items[0].restored_title, 'Initial English Stub');
    assert.equal(readIconMap(dataDir)[cid1], undefined);

    // 4. Re-rename, then user manually edits title -> locks automatically
    await processConversation({ backend, generator, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true, force: true });
    fs.writeFileSync(path.join(appDir, 'annotations', `${cid1}.pbtxt`), 'title:"我手工改的标题"\n', 'utf8');
    fs.appendFileSync(tpath, JSON.stringify({ step_index: 6, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>再优化一下指标</USER_REQUEST>' }) + '\n');
    const rManual = await processConversation({ backend, generator, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(rManual.status, 'manual_title');
    const rLocked = await processConversation({ backend, generator, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(rLocked.status, 'locked');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('batch scanner protects manual & archived chats, creates snapshot, and supports batch undo', async () => {
  const tmp = makeTempDir();
  try {
    const appDir = path.join(tmp, 'app');
    const dataDir = path.join(tmp, 'data');
    const cidAuto = '33333333-4444-4555-8666-777777777777';
    const cidManual = '44444444-5555-4666-8777-888888888888';
    const cidArchived = '55555555-6666-4777-8888-999999999999';
    const cidAlready = '66666666-7777-4888-8999-aaaaaaaaaaaa';

    seedFakeAppDir(appDir, [
      {
        id: cidAuto,
        dbTitle: 'Investigating Auth Bug',
        turns: [{ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>修复 JWT 刷新令牌失效问题</USER_REQUEST>' }],
      },
      {
        id: cidManual,
        dbTitle: 'Old Auto Summary',
        pbtxt: 'title:"用户自己改的标题"\n',
        turns: [{ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>随便聊聊</USER_REQUEST>' }],
      },
      {
        id: cidArchived,
        dbTitle: 'Old Archived Chat',
        pbtxt: 'title:"Old Archived Chat" archived:true\n',
        turns: [{ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>历史归档</USER_REQUEST>' }],
      },
      {
        id: cidAlready,
        dbTitle: '✨ 侧边栏｜图标渲染',
        pbtxt: 'title:"✨ 侧边栏｜图标渲染"\n',
        turns: [{ step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>已格式化会话</USER_REQUEST>' }],
      },
    ]);

    const backend = new AntigravityStorage({ dataRoot: appDir, rpcClient: null });
    const reg = loadIconRegistry(PLUGIN_ROOT);
    const cfg = loadConfig(dataDir);

    const scan = await scanHistoricalCandidates({ backend, dataDir, config: cfg, registry: reg, limit: 20, unformattedOnly: true });
    assert.equal(scan.eligible, 1);
    assert.equal(scan.candidates[0].id, cidAuto);
    assert.equal(scan.skipped.manual, 1);
    assert.equal(scan.skipped.archived, 1);
    assert.equal(scan.skipped.already_formatted, 1);

    const fakeGen = async () => ({
      candidate: { action: 'rename', category: 'security', icon: '', title: 'JWT 令牌｜刷新失效修复', reason: '明确鉴权修复' },
      usage: { input_tokens: 500, output_tokens: 40, total_tokens: 540 },
    });

    const dry = await runBatchRetitle({ backend, generator: fakeGen, dataDir, config: cfg, registry: reg, apply: false, delayMs: 0 });
    assert.equal(dry.mode, 'dry_run');
    assert.equal(dry.backup_dir, null);
    assert.equal(dry.counts.preview, 1);

    const applied = await runBatchRetitle({ backend, generator: fakeGen, dataDir, config: cfg, registry: reg, apply: true, concurrency: 2, delayMs: 0 });
    assert.equal(applied.mode, 'apply');
    assert.ok(applied.backup_dir && fs.existsSync(applied.backup_dir));
    assert.equal(applied.counts.renamed, 1);
    assert.equal(backend.readPbtxt(cidAuto).title, '✅ 🔒 JWT 令牌｜刷新失效修复');
    assert.equal(readIconMap(dataDir)[cidAuto].category, 'security');

    // Reclassify mode (--all) updates icon-map even for already-formatted conversations,
    // and promotes keep -> rename when category emoji changes so both layers stay aligned
    const allPass = await runBatchRetitle({
      backend,
      generator: async ctx => {
        if (ctx.current_title === '✨ 侧边栏｜图标渲染') {
          return {
            candidate: { action: 'keep', category: 'ui', icon: 'tech:react', title: '侧边栏｜图标渲染', reason: '升级分类与图标' },
            usage: { total_tokens: 100 },
          };
        }
        return {
          candidate: { action: 'rename', category: 'ui', icon: 'tech:react', title: '侧边栏｜图标渲染', reason: '升级图标' },
          usage: { total_tokens: 100 },
        };
      },
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      unformattedOnly: false,
      concurrency: 2,
      delayMs: 0,
    });
    assert.ok(allPass.scan.eligible >= 2);
    assert.equal(backend.readPbtxt(cidAlready).title, '✅ 🎨 侧边栏｜图标渲染');
    assert.equal(readIconMap(dataDir)[cidAlready].iconId, 'tech:react');
    assert.equal(readIconMap(dataDir)[cidAlready].emoji, '🎨');

    const undone = await undoRename({ backend, dataDir, config: cfg, batchId: applied.batch_id });
    assert.equal(undone.status, 'undone');
    assert.equal(undone.restored, 1);
    assert.equal(backend.readPbtxt(cidAuto).title, 'Investigating Auth Bug');

    // Usage ledger aggregation check
    const att = startUsageAttempt(dataDir, { purpose: 'naming', conversationId: cidAuto, provider: 'openai', model: 'deepseek-chat' });
    att.finish('completed', { input_tokens: 1000, output_tokens: 50, total_tokens: 1050 });
    const rep = buildUsageReport(dataDir, 7);
    assert.equal(rep.totals.completed, 1);
    assert.equal(rep.by_model['openai:deepseek-chat'].total_tokens, 1050);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('attention prefix marks awaiting_confirmation/incomplete, bypasses confirmation skip to clear, and supports batch attention scan & undo', async () => {
  const tmp = makeTempDir('fy1-retitle-attn-');
  try {
    const appDir = path.join(tmp, 'app');
    const dataDir = path.join(tmp, 'data');
    const cid1 = '77777777-8888-4999-8aaa-bbbbbbbbbbbb';
    const cid2 = '88888888-9999-4aaa-8bbb-cccccccccccc';

    seedFakeAppDir(appDir, [
      {
        id: cid1,
        dbTitle: '🐛 支付网关｜超时排查',
        pbtxt: 'title:"🐛 支付网关｜超时排查"\n',
        turns: [
          { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>排查支付超时</USER_REQUEST>' },
          { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已定位原因，请确认采用方案 A 还是方案 B？' },
        ],
      },
      {
        id: cid2,
        dbTitle: '✨ 导出模块｜CSV 生成',
        pbtxt: 'title:"✨ 导出模块｜CSV 生成"\n',
        turns: [
          { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>实现 CSV 导出</USER_REQUEST>' },
          { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '只完成了第 1 步，剩余 2 步因超时中断尚未执行。' },
        ],
      },
    ]);

    const backend = new AntigravityStorage({ dataRoot: appDir, rpcClient: null });
    const reg = loadIconRegistry(PLUGIN_ROOT);
    const cfg = loadConfig(dataDir);

    // 1. Live processConversation marks cid1 with ❓ on keep
    let calls = 0;
    const gen = async ctx => {
      calls++;
      if (ctx.last_assistant_reply?.includes('已完成全部修复')) {
        return {
          candidate: { action: 'keep', category: 'bugfix', icon: '', attention: 'none', title: '支付网关｜超时排查', reason: '已完结' },
          usage: { total_tokens: 50 },
        };
      }
      return {
        candidate: { action: 'keep', category: 'bugfix', icon: '', attention: 'awaiting_confirmation', title: '支付网关｜超时排查', reason: '待确认方案' },
        usage: { total_tokens: 50 },
      };
    };

    const r1 = await processConversation({ backend, generator: gen, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(r1.status, 'renamed');
    assert.equal(r1.title, '❓ 🐛 支付网关｜超时排查');
    assert.equal(readIconMap(dataDir)[cid1].attention, 'awaiting_confirmation');

    // 2. User replies ONLY "确认" -> must NOT be skipped by confirmationSkipCount, and marks ✅ once done!
    const tpath = backend.transcriptPath(cid1);
    fs.appendFileSync(tpath, JSON.stringify({ step_index: 2, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>确认</USER_REQUEST>' }) + '\n');
    fs.appendFileSync(tpath, JSON.stringify({ step_index: 3, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已完成全部修复并验证通过。' }) + '\n');
    const r2 = await processConversation({ backend, generator: gen, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(calls, 2);
    assert.equal(r2.status, 'renamed');
    assert.equal(r2.title, '✅ 🐛 支付网关｜超时排查');
    assert.equal(readIconMap(dataDir)[cid1].attention, 'done');

    // 3. Batch attention scan marks cid2 as incomplete (⏳) while leaving cid1 unchanged
    const scanRes = await runBatchAttentionScan({
      backend,
      assessor: async payload => ({
        assessment: payload.last_assistant_reply.includes('尚未执行')
          ? { attention: 'incomplete', reason: '剩余 2 步未执行' }
          : { attention: 'done', reason: '已完成' },
        usage: { total_tokens: 40 },
      }),
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      delayMs: 0,
    });
    assert.equal(scanRes.counts.incomplete, 1);
    assert.equal(scanRes.counts.unchanged, 1);
    assert.equal(backend.readPbtxt(cid2).title, '⏳ ✨ 导出模块｜CSV 生成');

    // 4. Manual mark-done sets ✅, prevents same-turn resurrection on re-scan, and does NOT lock as manual_title!
    const manualDone = await setConversationAttention({
      backend,
      dataDir,
      config: cfg,
      registry: reg,
      conversationId: cid2,
      attention: 'done',
      reason: '侧边栏手动切换状态',
      apply: true,
      isManual: true,
    });
    assert.equal(manualDone.status, 'done');
    assert.equal(backend.readPbtxt(cid2).title, '✅ ✨ 导出模块｜CSV 生成');

    // Re-running batch attention scan on the same assistant step must respect manual override on cid2
    const rescan = await runBatchAttentionScan({
      backend,
      assessor: async payload => ({
        assessment: payload.current_title.includes('导出模块')
          ? { attention: 'incomplete', reason: 'would resurrect cid2' }
          : { attention: 'done', reason: 'cid1 already done' },
        usage: {},
      }),
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      delayMs: 0,
    });
    assert.equal(rescan.counts.incomplete, 0);
    assert.equal(backend.readPbtxt(cid2).title, '✅ ✨ 导出模块｜CSV 生成');

    // Manual edit of ONLY prefix in pbtxt (e.g. ✅ -> ❓) does NOT trigger manual_title lock on next turn
    fs.writeFileSync(path.join(appDir, 'annotations', `${cid1}.pbtxt`), 'title:"❓ 🐛 支付网关｜超时排查"\n', 'utf8');
    fs.appendFileSync(tpath, JSON.stringify({ step_index: 4, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>继续核查一下</USER_REQUEST>' }) + '\n');
    fs.appendFileSync(tpath, JSON.stringify({ step_index: 5, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已完成全部修复并验证通过。' }) + '\n');
    const afterPrefixEdit = await processConversation({ backend, generator: gen, conversationId: cid1, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(afterPrefixEdit.status, 'renamed');
    assert.equal(afterPrefixEdit.title, '✅ 🐛 支付网关｜超时排查');

    // 5. clearAllAttention with strip=true removes all prefixes; backfillDonePrefix restores ✅ with zero LLM calls; undo restores prior state
    const stripped = await clearAllAttention({ backend, dataDir, config: cfg, registry: reg, apply: true, strip: true });
    assert.equal(stripped.cleared, 2);
    assert.equal(backend.readPbtxt(cid2).title, '✨ 导出模块｜CSV 生成');

    const backfilled = await backfillDonePrefix({ backend, dataDir, config: cfg, registry: reg, apply: true });
    assert.equal(backfilled.marked_done, 2);
    assert.equal(backend.readPbtxt(cid2).title, '✅ ✨ 导出模块｜CSV 生成');

    const undone = await undoRename({ backend, dataDir, config: cfg, batchId: backfilled.batch_id });
    assert.equal(undone.restored, 2);
    assert.equal(backend.readPbtxt(cid2).title, '✨ 导出模块｜CSV 生成');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('early PreInvocation naming beats native auto-summary without premature status badge and hands off cleanly to Stop', async () => {
  const tmp = makeTempDir('fy1-retitle-early-');
  try {
    const appDir = path.join(tmp, 'app');
    const dataDir = path.join(tmp, 'data');
    const cid = '99999999-aaaa-4bbb-8ccc-dddddddddddd';

    // Brand new conversation: no transcript.jsonl yet, empty initial title
    seedFakeAppDir(appDir, [
      { id: cid, dbTitle: '' },
    ]);

    let rpcListCalls = 0;
    let rpcAnnTitle = '';
    const fakeRpc = {
      available: true,
      async getConversation(id) {
        assert.equal(id, cid);
        return {
          id,
          metadata: { projectId: 'proj-1' },
          annotations: rpcAnnTitle ? { title: rpcAnnTitle } : {},
          state: { summary: '排查 Electron 渲染进程白屏崩溃' },
        };
      },
      async listConversations() {
        rpcListCalls++;
        return { conversations: [] };
      },
      async updateTitle(id, title) {
        assert.equal(id, cid);
        rpcAnnTitle = title;
        fs.writeFileSync(path.join(appDir, 'annotations', `${cid}.pbtxt`), `title:"${title}"\n`, 'utf8');
        return { annotations: { title } };
      },
    };
    const backend = new AntigravityStorage({ dataRoot: appDir, rpcClient: fakeRpc });
    const reg = loadIconRegistry(PLUGIN_ROOT);
    const cfg = loadConfig(dataDir);

    // 1. Early pass runs from lastUserInput; simulate real Antigravity native auto-summary arriving
    // directly into annotations.title mid-flight (while state.summary stays raw user prompt)
    let calls = 0;
    const gen = async ctx => {
      calls++;
      if (calls === 1) {
        rpcAnnTitle = 'Electron 白屏崩溃排查';
        fs.writeFileSync(path.join(appDir, 'annotations', `${cid}.pbtxt`), `title:"${rpcAnnTitle}"\n`, 'utf8');
        return {
          candidate: { action: 'rename', category: 'bugfix', icon: 'tech:electron', attention: 'done', title: 'Electron 窗口｜修复启动白屏', reason: '首轮抢跑' },
          usage: { total_tokens: 80 },
        };
      }
      return {
        candidate: { action: 'keep', category: 'bugfix', icon: 'tech:electron', attention: 'incomplete', title: 'Electron 窗口｜修复启动白屏', reason: '等待用户测试' },
        usage: { total_tokens: 90 },
      };
    };

    const rEarly = await processConversation({
      backend,
      generator: gen,
      conversationId: cid,
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      fromHook: true,
      early: true,
      lastUserInput: '排查 Electron 渲染进程白屏崩溃',
    });
    assert.equal(rEarly.status, 'renamed');
    assert.equal(rEarly.phase, 'early');
    // Must overwrite native annotations.title AND must NOT stamp premature ✅ while agent is still running
    assert.equal(rEarly.title, '🐛 Electron 窗口｜修复启动白屏');
    assert.equal(backend.readPbtxt(cid).title, '🐛 Electron 窗口｜修复启动白屏');
    assert.equal(readIconMap(dataDir)[cid].attention, 'none');
    // listTitles must have used fast local SQLite instead of slow rpc.listConversations
    assert.equal(rpcListCalls, 0);

    // 2. Duplicate early call is skipped with 0 LLM calls
    const rEarlyDup = await processConversation({
      backend,
      generator: gen,
      conversationId: cid,
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      fromHook: true,
      early: true,
      lastUserInput: '排查 Electron 渲染进程白屏崩溃',
    });
    assert.equal(rEarlyDup.status, 'already_established');
    assert.equal(calls, 1);

    // 3. Reverse race: even if native auto-summary overwrites annotations.title after early wrote it,
    // Stop must NOT falsely lock as manual_title before last_fingerprint is established!
    rpcAnnTitle = 'Electron 白屏崩溃排查';
    fs.writeFileSync(path.join(appDir, 'annotations', `${cid}.pbtxt`), `title:"${rpcAnnTitle}"\n`, 'utf8');

    const logDir = path.join(appDir, 'brain', cid, '.system_generated', 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    fs.writeFileSync(
      path.join(logDir, 'transcript.jsonl'),
      [
        { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>排查 Electron 渲染进程白屏崩溃</USER_REQUEST>' },
        { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已修复白屏并拉起测试窗口，请实测验收。' },
      ].map(x => JSON.stringify(x)).join('\n') + '\n',
      'utf8',
    );

    const rStop = await processConversation({
      backend,
      generator: async () => {
        calls++;
        return {
          candidate: { action: 'rename', category: 'bugfix', icon: 'tech:electron', attention: 'incomplete', title: 'Electron 窗口｜修复启动白屏', reason: '等待用户测试' },
          usage: { total_tokens: 90 },
        };
      },
      conversationId: cid,
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      fromHook: false,
    });
    assert.equal(calls, 2);
    assert.equal(rStop.status, 'renamed');
    assert.equal(rStop.title, '⏳ 🐛 Electron 窗口｜修复启动白屏');
    assert.equal(backend.readPbtxt(cid).title, '⏳ 🐛 Electron 窗口｜修复启动白屏');
    assert.equal(readIconMap(dataDir)[cid].attention, 'incomplete');
    assert.equal(rpcListCalls, 0);

    // 4. Once Stop establishes last_fingerprint, a genuine user manual rename DOES lock cleanly
    rpcAnnTitle = '我自己改的标题';
    fs.writeFileSync(path.join(appDir, 'annotations', `${cid}.pbtxt`), `title:"${rpcAnnTitle}"\n`, 'utf8');
    fs.appendFileSync(
      path.join(logDir, 'transcript.jsonl'),
      JSON.stringify({ step_index: 2, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>继续排查</USER_REQUEST>' }) + '\n',
    );
    const rManualAfterStop = await processConversation({
      backend,
      generator: gen,
      conversationId: cid,
      dataDir,
      config: cfg,
      registry: reg,
      apply: true,
      fromHook: false,
    });
    assert.equal(rManualAfterStop.status, 'manual_title');
    assert.equal(calls, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
