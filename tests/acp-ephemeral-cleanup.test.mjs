import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadConfig, saveConfigPatch } from '../plugin/lib/config.mjs';
import { loadIconRegistry } from '../plugin/lib/icons.mjs';
import { AgyAcpClient } from '../plugin/lib/llm/agy-acp.mjs';
import { callAgyCli } from '../plugin/lib/llm/agy-cli.mjs';
import { callAgyWithFallback, generateCandidate } from '../plugin/lib/llm/router.mjs';
import {
  cleanupSessionArtifacts,
  isValidSessionId,
  sweepCliSessionArtifacts,
} from '../plugin/lib/llm/session-cleanup.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN_ROOT = path.join(REPO_ROOT, 'plugin');

function makeTempDir(prefix = 'fy1-retitle-eph-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function seedSessionArtifacts(cliDir, sessionId, { withSqlitePayload = null } = {}) {
  const convDir = path.join(cliDir, 'conversations');
  const brainDir = path.join(cliDir, 'brain', sessionId);
  const logDir = path.join(brainDir, '.system_generated', 'logs');
  const annDir = path.join(cliDir, 'annotations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(logDir, { recursive: true });
  fs.mkdirSync(annDir, { recursive: true });

  const dbPath = path.join(convDir, `${sessionId}.db`);
  if (withSqlitePayload !== null) {
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec(`
      CREATE TABLE steps (
        idx INTEGER PRIMARY KEY,
        step_type INTEGER NOT NULL DEFAULT 14,
        status INTEGER NOT NULL DEFAULT 3,
        step_payload BLOB
      );
    `);
    const blob = Buffer.concat([
      Buffer.from([0x08, 0x0e, 0x20, 0x03, 0x2a, 0x10]),
      Buffer.from(withSqlitePayload, 'utf8'),
      Buffer.from([0x00, 0xff]),
    ]);
    db.prepare('INSERT INTO steps (idx, step_type, status, step_payload) VALUES (0, 14, 3, ?)').run(blob);
    db.close();
  } else {
    fs.writeFileSync(dbPath, `sqlite-stub-${sessionId}`, 'utf8');
  }
  const walPath = `${dbPath}-wal`;
  const shmPath = `${dbPath}-shm`;
  if (!fs.existsSync(walPath)) fs.writeFileSync(walPath, 'wal-stub', 'utf8');
  if (!fs.existsSync(shmPath)) fs.writeFileSync(shmPath, 'shm-stub', 'utf8');
  fs.writeFileSync(path.join(logDir, 'transcript.jsonl'), '{"step_index":0}\n', 'utf8');
  const annPath = path.join(annDir, `${sessionId}.pbtxt`);
  fs.writeFileSync(annPath, `title:"temp-${sessionId}"\n`, 'utf8');

  return { dbPath, walPath, shmPath, brainDir, annPath };
}

function assertArtifactsRemoved(paths) {
  assert.equal(fs.existsSync(paths.dbPath), false, `expected removed: ${paths.dbPath}`);
  assert.equal(fs.existsSync(paths.walPath), false, `expected removed: ${paths.walPath}`);
  assert.equal(fs.existsSync(paths.shmPath), false, `expected removed: ${paths.shmPath}`);
  assert.equal(fs.existsSync(paths.brainDir), false, `expected removed: ${paths.brainDir}`);
  assert.equal(fs.existsSync(paths.annPath), false, `expected removed: ${paths.annPath}`);
}

function assertArtifactsExist(paths) {
  assert.equal(fs.existsSync(paths.dbPath), true, `expected intact: ${paths.dbPath}`);
  assert.equal(fs.existsSync(paths.brainDir), true, `expected intact: ${paths.brainDir}`);
  assert.equal(fs.existsSync(paths.annPath), true, `expected intact: ${paths.annPath}`);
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
    'INSERT INTO conversation_summaries (conversation_id, title, preview, step_count, last_modified_time, workspace_uris, project_id, parent_conversation_id, nesting_depth) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insFts = db.prepare('INSERT INTO conversations_fts (conversation_id, chunk_index, title) VALUES (?, -1, ?)');

  for (const r of rows) {
    ins.run(
      r.id, r.dbTitle || '', r.dbTitle || '', r.steps || 2,
      r.mtime || '2026-12-29T00:00:00Z', JSON.stringify(r.workspaces || []),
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
        `${r.turns.map(t => JSON.stringify(t)).join('\n')}\n`,
        'utf8',
      );
    }
  }
  db.close();
}

function setupFakeAgyViaNode(dataDir, tracePath) {
  // Using `process.execPath` as `agy.bin` passes `findAgyBinary` (`node --version` -> 0),
  // and `spawn(node, ['acp', '--gemini-dir', ...], { cwd: workerCwd })` executes `worker-cwd/acp.js`
  // cross-platform without Windows Node 22 `.cmd` EINVAL issues!
  const workerCwd = path.join(dataDir, 'worker-cwd');
  fs.mkdirSync(workerCwd, { recursive: true });
  const acpEntryPath = path.join(workerCwd, 'acp.js');
  const scriptSrc = `
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const tracePath = ${JSON.stringify(tracePath)};
const argv = ['acp', ...process.argv.slice(2)];
fs.appendFileSync(tracePath, JSON.stringify({ argv, cwd: process.cwd() }) + '\\n', 'utf8');

const gdIdx = argv.indexOf('--gemini-dir');
const geminiDir = gdIdx >= 0 ? argv[gdIdx + 1] : '';
const cliDir = path.join(geminiDir, 'antigravity-cli');

let seq = 0;
function makeArtifacts(sid) {
  if (!geminiDir) return;
  const convDir = path.join(cliDir, 'conversations');
  const brainDir = path.join(cliDir, 'brain', sid);
  const annDir = path.join(cliDir, 'annotations');
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(brainDir, { recursive: true });
  fs.mkdirSync(annDir, { recursive: true });
  fs.writeFileSync(path.join(convDir, sid + '.db'), 'db-' + sid, 'utf8');
  fs.writeFileSync(path.join(convDir, sid + '.db-wal'), 'wal-' + sid, 'utf8');
  fs.writeFileSync(path.join(convDir, sid + '.db-shm'), 'shm-' + sid, 'utf8');
  fs.writeFileSync(path.join(brainDir, 'transcript.jsonl'), '{}', 'utf8');
  fs.writeFileSync(path.join(annDir, sid + '.pbtxt'), 'title:"tmp"\\n', 'utf8');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', line => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1 } }) + '\\n');
  } else if (msg.method === 'session/new') {
    seq++;
    const sid = 'aaaaaaaa-bbbb-4ccc-8ddd-' + String(seq).padStart(12, '0');
    makeArtifacts(sid);
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } }) + '\\n');
  } else if (msg.method === 'session/set_model' || msg.method === 'session/close') {
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }) + '\\n');
  } else if (msg.method === 'session/prompt') {
    const sid = msg.params.sessionId;
    const text = msg.params.prompt?.[0]?.text || '';
    const title = text.includes('CLI_RENAME_MARKER')
      ? 'CLI重命名｜走隔离ACP验证'
      : '独立Worker｜走隔离ACP验证';
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      method: 'session/update',
      params: {
        sessionId: sid,
        update: {
          sessionUpdate: 'agent_message_chunk',
          content: {
            text: JSON.stringify({
              action: 'rename',
              category: 'plugin',
              icon: '',
              attention: 'done',
              title,
              reason: 'e2e isolated acp test',
            }),
          },
        },
      },
    }) + '\\n');
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: { stopReason: 'end_turn', usage: { inputTokens: 100, outputTokens: 20, totalTokens: 120 } },
    }) + '\\n');
  }
});
`;
  fs.writeFileSync(acpEntryPath, scriptSrc, 'utf8');
  return process.execPath;
}

test('AgyAcpClient physically deletes warmup, normal, failed, startup-stale, and close-residual sessions while preserving credentials', async () => {
  const tmp = makeTempDir('fy1-acp-burn-');
  try {
    const acpGeminiDir = path.join(tmp, 'acp-gemini-dir');
    const cliDir = path.join(acpGeminiDir, 'antigravity-cli');
    const credPath = path.join(acpGeminiDir, 'config', 'config.json');
    const summariesPath = path.join(cliDir, 'conversation_summaries.db');
    const installIdPath = path.join(cliDir, 'installation_id');
    fs.mkdirSync(path.dirname(credPath), { recursive: true });
    fs.mkdirSync(cliDir, { recursive: true });
    fs.writeFileSync(credPath, '{"oauth":"keep-me"}', 'utf8');
    fs.writeFileSync(summariesPath, 'keep-summaries', 'utf8');
    fs.writeFileSync(installIdPath, 'keep-install-id', 'utf8');

    // Pre-seed stale crash artifacts before startup
    const staleId = '11111111-1111-4111-8111-111111111111';
    const stalePaths = seedSessionArtifacts(cliDir, staleId);

    const warmId = '22222222-2222-4222-8222-222222222222';
    const callId = '33333333-3333-4333-8333-333333333333';
    const errId = '44444444-4444-4444-8444-444444444444';
    const closeResidualId = '55555555-5555-4555-8555-555555555555';
    const sessionOrder = [warmId, callId, errId];
    let idx = 0;
    const createdMap = new Map();
    let staleExistedAtSpawn = null;
    let closeResidualPaths = null;

    const fakeSpawn = () => {
      staleExistedAtSpawn = fs.existsSync(stalePaths.dbPath) || fs.existsSync(stalePaths.brainDir);
      const child = new EventEmitter();
      child.pid = 71001;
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
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1 } })}\n`));
            } else if (msg.method === 'session/new') {
              const sid = sessionOrder[idx++];
              createdMap.set(sid, seedSessionArtifacts(cliDir, sid));
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } })}\n`));
            } else if (msg.method === 'session/set_model' || msg.method === 'session/close') {
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} })}\n`));
            } else if (msg.method === 'session/prompt') {
              const sid = msg.params.sessionId;
              if (sid === errId) {
                child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { message: 'simulated prompt boom' } })}\n`));
                return;
              }
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({
                jsonrpc: '2.0',
                method: 'session/update',
                params: {
                  sessionId: sid,
                  update: {
                    sessionUpdate: 'agent_message_chunk',
                    content: { text: '{"action":"rename","category":"plugin","icon":"","attention":"done","title":"ACP回收｜验证用完即焚","reason":"ok"}' },
                  },
                },
              })}\n`));
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({
                jsonrpc: '2.0',
                id: msg.id,
                result: { stopReason: 'end_turn', usage: { totalTokens: 66 } },
              })}\n`));
            }
          }
        },
      };
      // Asynchronous exit with a trailing file dropped right before exit to prove close() waits before sweeping
      child.kill = () => {
        child.killed = true;
        setTimeout(() => {
          closeResidualPaths = seedSessionArtifacts(cliDir, closeResidualId);
          child.exitCode = 0;
          child.emit('exit', 0, null);
        }, 30);
      };
      return child;
    };

    const client = new AgyAcpClient({ dataDir: tmp, binary: 'fake-agy', spawnFn: fakeSpawn });
    const cfg = loadConfig(tmp);

    // 1. ensureStarted sweeps pre-existing stale session BEFORE spawn and deletes warmup session AFTER session/close
    await client.ensureStarted();
    assert.equal(staleExistedAtSpawn, false);
    assertArtifactsRemoved(stalePaths);
    assert.ok(createdMap.has(warmId));
    assertArtifactsRemoved(createdMap.get(warmId));

    // 2. Normal call deletes its own artifacts right after session/close
    const res = await client.call({ config: cfg, instructions: 'JSON only', payload: { original_goal: 'test' }, timeoutMs: 5000 });
    assert.equal(res.result.title, 'ACP回收｜验证用完即焚');
    assert.ok(createdMap.has(callId));
    assertArtifactsRemoved(createdMap.get(callId));

    // 3. Failed call preserves original RPC error AND still burns its temp artifacts
    await assert.rejects(
      () => client.call({ config: cfg, instructions: 'JSON only', payload: { original_goal: 'fail' }, timeoutMs: 5000 }),
      /simulated prompt boom/,
    );
    assert.ok(createdMap.has(errId));
    assertArtifactsRemoved(createdMap.get(errId));

    // 4. close() waits for async child exit and sweeps trailing residuals
    await client.close();
    assert.ok(closeResidualPaths);
    assertArtifactsRemoved(closeResidualPaths);

    // 5. Credentials and non-session CLI state must remain completely untouched
    assert.equal(fs.readFileSync(credPath, 'utf8'), '{"oauth":"keep-me"}');
    assert.equal(fs.readFileSync(summariesPath, 'utf8'), 'keep-summaries');
    assert.equal(fs.readFileSync(installIdPath, 'utf8'), 'keep-install-id');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('AgyAcpClient tolerates Windows EBUSY/EPERM with short retries without breaking naming result and sweeps residual on close/next start', async () => {
  const tmp = makeTempDir('fy1-acp-ebusy-');
  try {
    const cliDir = path.join(tmp, 'acp-gemini-dir', 'antigravity-cli');
    const lockedId = '66666666-6666-4666-8666-666666666666';
    const retryOkId = '77777777-7777-4777-8777-777777777777';
    const nextStartId = '88888888-8888-4888-8888-888888888888';

    // Part A: deterministic EBUSY retry -> recovers on 3rd attempt (delays [80, 120])
    const retryPaths = seedSessionArtifacts(cliDir, retryOkId);
    const sleeps = [];
    let dbUnlinkCalls = 0;
    const flakyFs = {
      lstatSync: p => fs.lstatSync(p),
      existsSync: p => fs.existsSync(p),
      statSync: p => fs.statSync(p),
      readdirSync: p => fs.readdirSync(p),
      rmSync: (p, opts) => fs.rmSync(p, opts),
      unlinkSync(p) {
        if (path.resolve(p) === path.resolve(retryPaths.dbPath)) {
          dbUnlinkCalls++;
          if (dbUnlinkCalls <= 2) {
            const e = new Error('resource busy or locked');
            e.code = 'EBUSY';
            throw e;
          }
        }
        return fs.unlinkSync(p);
      },
    };

    const recovered = await cleanupSessionArtifacts(cliDir, retryOkId, {
      retryDelaysMs: [80, 120, 150],
      fsOps: flakyFs,
      sleepFn: async ms => { sleeps.push(ms); },
    });
    assert.equal(recovered.failed.length, 0);
    assert.deepEqual(sleeps, [80, 120]);
    assertArtifactsRemoved(retryPaths);

    // Part B: persistent EBUSY/EPERM during call() never interrupts naming result, then close() / next ensureStarted() sweeps it
    let lockActive = true;
    const epermSleeps = [];
    let lockedArtifacts = null;
    let lockedDbHandle = null;

    const ebusyFs = {
      lstatSync: p => fs.lstatSync(p),
      existsSync: p => fs.existsSync(p),
      statSync: p => fs.statSync(p),
      readdirSync: p => fs.readdirSync(p),
      rmSync: (p, opts) => fs.rmSync(p, opts),
      unlinkSync(p) {
        if (lockActive && lockedArtifacts && path.resolve(p) === path.resolve(lockedArtifacts.dbPath)) {
          const e = new Error('operation not permitted');
          e.code = 'EPERM';
          throw e;
        }
        return fs.unlinkSync(p);
      },
    };

    let callCount = 0;
    const fakeSpawn = () => {
      const child = new EventEmitter();
      child.pid = 72001 + callCount;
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
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1 } })}\n`));
            } else if (msg.method === 'session/new') {
              callCount++;
              const sid = callCount === 1
                ? '99999999-9999-4999-8999-999999999991'
                : (callCount === 2 ? lockedId : nextStartId);
              if (sid === lockedId) {
                lockedArtifacts = seedSessionArtifacts(cliDir, lockedId, { withSqlitePayload: 'Fy1 AGY Retitle lock test' });
                // Also hold a real SQLite handle open on Windows to exercise genuine OS lock alongside EPERM fallback
                lockedDbHandle = new DatabaseSync(lockedArtifacts.dbPath);
              }
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } })}\n`));
            } else if (msg.method === 'session/set_model' || msg.method === 'session/close') {
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} })}\n`));
            } else if (msg.method === 'session/prompt') {
              const sid = msg.params.sessionId;
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({
                jsonrpc: '2.0',
                method: 'session/update',
                params: {
                  sessionId: sid,
                  update: {
                    sessionUpdate: 'agent_message_chunk',
                    content: { text: '{"action":"rename","category":"bugfix","icon":"","attention":"done","title":"Windows句柄｜EBUSY容错通过","reason":"ok"}' },
                  },
                },
              })}\n`));
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({
                jsonrpc: '2.0',
                id: msg.id,
                result: { stopReason: 'end_turn', usage: { totalTokens: 30 } },
              })}\n`));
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

    const client = new AgyAcpClient({
      dataDir: tmp,
      binary: 'fake-agy',
      spawnFn: fakeSpawn,
      cleanupRetryDelaysMs: [80, 120, 150],
      cleanupFsOps: ebusyFs,
      sleepFn: async ms => { epermSleeps.push(ms); },
    });
    const cfg = loadConfig(tmp);

    // call() MUST succeed even though lockedId.db threw EPERM/EBUSY across all 3 retries
    const res = await client.call({ config: cfg, instructions: 'JSON only', payload: { original_goal: 'ebusy' }, timeoutMs: 5000 });
    assert.equal(res.result.title, 'Windows句柄｜EBUSY容错通过');
    assert.ok(epermSleeps.length >= 3);
    assert.equal(fs.existsSync(lockedArtifacts.dbPath), true);
    assert.equal(fs.existsSync(lockedArtifacts.annPath), false);
    assert.equal(fs.existsSync(lockedArtifacts.brainDir), false);

    // Release OS handle & EPERM lock, then close() sweeps the residual .db cleanly
    if (lockedDbHandle) { lockedDbHandle.close(); lockedDbHandle = null; }
    lockActive = false;
    await client.close();
    assertArtifactsRemoved(lockedArtifacts);

    // Also verify next ensureStarted() sweeps any residual dropped while closed
    const residualForRestart = seedSessionArtifacts(cliDir, 'aaaaaaaa-1111-4222-8333-444444444444');
    await client.ensureStarted();
    assertArtifactsRemoved(residualForRestart);
    await client.close();

    // Part C: pure real fs (zero fsOps stub) against a genuinely open SQLite DB handle
    const realLockId = 'abababab-1111-4222-8333-444444444444';
    const realLockPaths = seedSessionArtifacts(cliDir, realLockId, { withSqlitePayload: 'Fy1 AGY Retitle real handle lock' });
    const realHandle = new DatabaseSync(realLockPaths.dbPath);
    try {
      const realAttempt = await cleanupSessionArtifacts(cliDir, realLockId, { retryDelaysMs: [10, 10] });
      assert.equal(realAttempt.skipped, false);
      assert.equal(fs.existsSync(realLockPaths.annPath), false);
      assert.equal(fs.existsSync(realLockPaths.brainDir), false);
    } finally {
      realHandle.close();
    }
    const sweptAfterRelease = await sweepCliSessionArtifacts(cliDir, { retryDelaysMs: [10, 10] });
    assert.equal(sweptAfterRelease.failed.length, 0);
    assertArtifactsRemoved(realLockPaths);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('session cleanup strictly blocks path traversal and invalid session IDs without deleting innocent files', async () => {
  const tmp = makeTempDir('fy1-acp-sec-');
  try {
    const cliDir = path.join(tmp, 'acp-gemini-dir', 'antigravity-cli');
    const credFile = path.join(tmp, 'acp-gemini-dir', 'config', 'credentials.json');
    const outsideVictim = path.join(tmp, 'outside-victim.db');
    const nonSessionDb = path.join(cliDir, 'conversations', 'custom-user-note.db');
    const summariesDb = path.join(cliDir, 'conversation_summaries.db');

    fs.mkdirSync(path.dirname(credFile), { recursive: true });
    fs.mkdirSync(path.dirname(nonSessionDb), { recursive: true });
    fs.mkdirSync(path.join(cliDir, 'brain'), { recursive: true });
    fs.mkdirSync(path.join(cliDir, 'annotations'), { recursive: true });
    fs.writeFileSync(credFile, 'secret', 'utf8');
    fs.writeFileSync(outsideVictim, 'victim', 'utf8');
    fs.writeFileSync(nonSessionDb, 'not-a-session-id', 'utf8');
    fs.writeFileSync(summariesDb, 'summaries', 'utf8');

    const badIds = [
      '',
      null,
      undefined,
      'short1',
      'a'.repeat(65),
      '../../config/credentials',
      '../conversation_summaries',
      '..\\..\\outside-victim',
      '11111111-2222-4333-8444-555555555555/../../evil',
      '11111111-2222-4333-8444-555555555555\\..\\evil',
      'zzzzzzzz-2222-4333-8444-555555555555',
      '11111111\u00002222',
    ];

    for (const bad of badIds) {
      assert.equal(isValidSessionId(bad), false, `should reject: ${String(bad)}`);
      const r = await cleanupSessionArtifacts(cliDir, bad);
      assert.equal(r.skipped, true);
      assert.equal(r.reason, 'invalid_session_id');
    }

    // Sweep must ignore non-session-ID files and never step outside {conversations,brain,annotations}
    const validResidual = seedSessionArtifacts(cliDir, 'abcdef01-2345-4678-89ab-cdef01234567');
    await sweepCliSessionArtifacts(cliDir);
    assertArtifactsRemoved(validResidual);
    assert.equal(fs.existsSync(credFile), true);
    assert.equal(fs.existsSync(outsideVictim), true);
    assert.equal(fs.existsSync(nonSessionDb), true);
    assert.equal(fs.existsSync(summariesDb), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('router callAgyWithFallback defaults to one-shot isolated ACP, self-heals transient ACP failure once, and only then falls back to CLI', async () => {
  const tmp = makeTempDir('fy1-router-iso-');
  try {
    const cfgAuto = loadConfig(tmp);
    const cfgAcpOnly = { ...cfgAuto, agy: { ...cfgAuto.agy, transport: 'acp' } };
    const cfgPrint = { ...cfgAuto, agy: { ...cfgAuto.agy, transport: 'print' } };
    const reg = loadIconRegistry(PLUGIN_ROOT);

    // 1. Missing acpClient + transport=auto -> auto-creates one-shot isolated AgyAcpClient, closes in finally, never calls CLI
    let oneShotCreated = 0;
    let oneShotClosed = 0;
    let cliCalls = 0;
    const rOneShot = await generateCandidate({
      dataDir: tmp,
      conversationId: '11111111-2222-4333-8444-555555555555',
      config: cfgAuto,
      context: { current_title: 'Old', original_goal: '实现路由隔离', recent_turns: [{ id: '0', messages: [{ role: 'user', text: '实现路由隔离' }] }] },
      registry: reg,
      pluginRoot: PLUGIN_ROOT,
      acpClient: null,
      createAcpClient(opts) {
        oneShotCreated++;
        assert.equal(opts.dataDir, tmp);
        return {
          async call() {
            return {
              result: { action: 'rename', category: 'feature', icon: '', attention: 'done', title: '路由隔离｜默认走ACP', reason: 'ok' },
              usage: { total_tokens: 40 },
              transport: 'acp',
            };
          },
          async close() { oneShotClosed++; },
        };
      },
      callAgyCliFn: async () => { cliCalls++; throw new Error('CLI should not be called'); },
    });
    assert.equal(rOneShot.candidate.title, '路由隔离｜默认走ACP');
    assert.equal(oneShotCreated, 1);
    assert.equal(oneShotClosed, 1);
    assert.equal(cliCalls, 0);

    // 2. Persistent AgyAcpClient hits transient crash on attempt 1 -> closes, re-spawns clean isolated ACP, succeeds on retry 1 without calling CLI
    let spawnAttempt = 0;
    const cliDir = path.join(tmp, 'acp-gemini-dir', 'antigravity-cli');
    const retrySpawn = () => {
      spawnAttempt++;
      const curAttempt = spawnAttempt;
      const child = new EventEmitter();
      child.pid = 73000 + curAttempt;
      child.killed = false;
      child.exitCode = null;
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      let sidSeq = 0;
      child.stdin = {
        writable: true,
        end() { this.writable = false; },
        write(chunk) {
          for (const line of String(chunk).split(/\r?\n/).filter(Boolean)) {
            const msg = JSON.parse(line);
            if (msg.method === 'initialize') {
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { protocolVersion: 1 } })}\n`));
            } else if (msg.method === 'session/new') {
              sidSeq++;
              const sid = `bbbbbbbb-000${curAttempt}-4000-8000-00000000000${sidSeq}`;
              seedSessionArtifacts(cliDir, sid);
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { sessionId: sid } })}\n`));
            } else if (msg.method === 'session/set_model' || msg.method === 'session/close') {
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} })}\n`));
            } else if (msg.method === 'session/prompt') {
              if (curAttempt === 1) {
                child.exitCode = 1;
                child.emit('exit', 1, null);
                return;
              }
              const sid = msg.params.sessionId;
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({
                jsonrpc: '2.0',
                method: 'session/update',
                params: {
                  sessionId: sid,
                  update: {
                    sessionUpdate: 'agent_message_chunk',
                    content: { text: '{"action":"rename","category":"ops","icon":"","attention":"done","title":"ACP自愈｜重拉隔离进程成功","reason":"ok"}' },
                  },
                },
              })}\n`));
              child.stdout.emit('data', Buffer.from(`${JSON.stringify({
                jsonrpc: '2.0',
                id: msg.id,
                result: { stopReason: 'end_turn', usage: { totalTokens: 55 } },
              })}\n`));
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

    const persistentClient = new AgyAcpClient({ dataDir: tmp, binary: 'fake-agy', spawnFn: retrySpawn });
    let retryCliCalls = 0;
    const rHealed = await callAgyWithFallback({
      dataDir: tmp,
      config: cfgAuto,
      instructions: 'JSON only',
      payload: { original_goal: 'heal' },
      timeoutMs: 5000,
      acpClient: persistentClient,
      callAgyCliFn: async () => { retryCliCalls++; throw new Error('CLI should not be called'); },
    });
    assert.equal(rHealed.result.title, 'ACP自愈｜重拉隔离进程成功');
    assert.equal(spawnAttempt, 2);
    assert.equal(retryCliCalls, 0);
    await persistentClient.close();
    // Both crashed attempt 1 and succeeded attempt 2 artifacts must be gone
    assert.deepEqual(fs.readdirSync(path.join(cliDir, 'conversations')), []);
    assert.deepEqual(fs.readdirSync(path.join(cliDir, 'brain')), []);
    assert.deepEqual(fs.readdirSync(path.join(cliDir, 'annotations')), []);

    // 3. Persistent ACP fails both attempt 1 and retry -> falls back to CLI once
    let failAcpCalls = 0;
    let failAcpCloses = 0;
    let fallbackCliCalls = 0;
    const brokenAcp = {
      health: () => ({ inFlight: 0 }),
      isReady: () => false,
      async call() {
        failAcpCalls++;
        throw new Error('ACP RPC timed out: session/prompt');
      },
      async close() { failAcpCloses++; },
    };
    const rFallback = await callAgyWithFallback({
      dataDir: tmp,
      config: cfgAuto,
      instructions: 'JSON only',
      payload: { original_goal: 'fallback' },
      timeoutMs: 5000,
      acpClient: brokenAcp,
      callAgyCliFn: async () => {
        fallbackCliCalls++;
        return { result: { action: 'keep', title: '降级｜成功' }, usage: {}, model: 'm' };
      },
    });
    assert.equal(rFallback.result.title, '降级｜成功');
    assert.equal(failAcpCalls, 2);
    assert.ok(failAcpCloses >= 1);
    assert.equal(fallbackCliCalls, 1);

    // 4. transport=acp never falls back to CLI
    let acpOnlyCliCalls = 0;
    await assert.rejects(
      () => callAgyWithFallback({
        dataDir: tmp,
        config: cfgAcpOnly,
        instructions: 'JSON only',
        payload: { original_goal: 'strict-acp' },
        timeoutMs: 5000,
        acpClient: null,
        createAcpClient: () => ({
          async call() { throw new Error('ACP exited (1)'); },
          async close() {},
        }),
        callAgyCliFn: async () => { acpOnlyCliCalls++; return {}; },
      }),
      /ACP exited/,
    );
    assert.equal(acpOnlyCliCalls, 0);

    // 5. Persistent ACP with active sibling (inFlight > 0) does NOT kill shared client; retries with isolated one-shot ACP
    let sharedCloseCount = 0;
    let isolatedRetryCreated = 0;
    let isolatedRetryClosed = 0;
    const busySharedAcp = {
      health: () => ({ inFlight: 1 }),
      isReady: () => true,
      async call() { throw new Error('ACP RPC timed out: session/prompt'); },
      async close() { sharedCloseCount++; },
    };
    const rBusyRetry = await callAgyWithFallback({
      dataDir: tmp,
      config: cfgAuto,
      instructions: 'JSON only',
      payload: { original_goal: 'busy-shared' },
      timeoutMs: 5000,
      acpClient: busySharedAcp,
      createAcpClient(opts) {
        isolatedRetryCreated++;
        assert.equal(opts.dataDir, tmp);
        return {
          async call() { return { result: { action: 'keep', title: '并发自愈｜不中断兄弟会话' }, usage: {}, transport: 'acp' }; },
          async close() { isolatedRetryClosed++; },
        };
      },
      callAgyCliFn: async () => { throw new Error('CLI should not be called'); },
    });
    assert.equal(rBusyRetry.result.title, '并发自愈｜不中断兄弟会话');
    assert.equal(sharedCloseCount, 0);
    assert.equal(isolatedRetryCreated, 1);
    assert.equal(isolatedRetryClosed, 1);

    // 6. transport=print skips ACP completely
    let printAcpCreated = 0;
    let printCliCalls = 0;
    await callAgyWithFallback({
      dataDir: tmp,
      config: cfgPrint,
      instructions: 'JSON only',
      payload: { original_goal: 'print-only' },
      timeoutMs: 5000,
      acpClient: null,
      createAcpClient: () => { printAcpCreated++; return {}; },
      callAgyCliFn: async () => {
        printCliCalls++;
        return { result: { action: 'keep' }, usage: {}, model: 'm' };
      },
    });
    assert.equal(printAcpCreated, 0);
    assert.equal(printCliCalls, 1);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('callAgyCli cleans its own session via envelope UUID or read-only SQLite steps fingerprint while preserving manual CLI sessions', async () => {
  const tmp = makeTempDir('fy1-cli-selfclean-');
  try {
    const dataDir = path.join(tmp, 'data');
    const fakeCliDir = path.join(tmp, 'global-antigravity-cli');
    const cfg = loadConfig(dataDir);

    // Existing manual user CLI session (must NEVER be deleted)
    const manualExistingId = '10101010-2020-4030-8040-505050505050';
    const manualExistingPaths = seedSessionArtifacts(fakeCliDir, manualExistingId, {
      withSqlitePayload: '帮我写一个 Python 爬虫抓取新闻标题',
    });

    // Subcase A: envelope returns session_id UUID -> cleaned immediately; concurrent manual session untouched
    const envSessionId = '12121212-3434-4565-8787-909090909090';
    const manualConcurrentId = '13131313-3434-4565-8787-909090909090';
    let envPaths = null;
    let manualConcurrentPaths = null;
    let capturedArgs = null;

    const rEnv = await callAgyCli({
      dataDir,
      config: cfg,
      instructions: 'You are the Fy1 AGY Retitle session title classifier and editor.',
      payload: { original_goal: 'Envelope cleanup test' },
      timeoutMs: 10000,
      cliDataDir: fakeCliDir,
      binaryOverride: 'fake-agy',
      execFileFn: (_bin, args, _opts, cb) => {
        capturedArgs = [...args];
        envPaths = seedSessionArtifacts(fakeCliDir, envSessionId, {
          withSqlitePayload: 'You are the Fy1 AGY Retitle session title classifier and editor.',
        });
        manualConcurrentPaths = seedSessionArtifacts(fakeCliDir, manualConcurrentId, {
          withSqlitePayload: '用户手工对话：Rust 借用检查器报错排查',
        });
        cb(null, JSON.stringify({
          status: 'SUCCESS',
          session_id: envSessionId,
          response: '{"action":"rename","category":"ops","icon":"","attention":"done","title":"降级自洁｜信封UUID回收","reason":"ok"}',
          usage: { total_tokens: 77 },
        }), '');
      },
    });
    assert.equal(rEnv.result.title, '降级自洁｜信封UUID回收');
    assert.equal(capturedArgs.some(a => a.includes('gemini-dir') || a.includes('app-data-dir')), false);
    assertArtifactsRemoved(envPaths);
    assertArtifactsExist(manualExistingPaths);
    assertArtifactsExist(manualConcurrentPaths);

    // Subcase B: envelope has NO session_id -> diff + node:sqlite read-only steps fingerprint check cleans ONLY plugin DB
    const diffPluginId = '14141414-3434-4565-8787-909090909090';
    const diffManualId = '15151515-3434-4565-8787-909090909090';
    let diffPluginPaths = null;
    let diffManualPaths = null;

    const rDiff = await callAgyCli({
      dataDir,
      config: cfg,
      instructions: 'You are the Fy1 AGY Retitle session title classifier and editor.',
      payload: { original_goal: 'SQLite fingerprint diff test' },
      timeoutMs: 10000,
      cliDataDir: fakeCliDir,
      binaryOverride: 'fake-agy',
      execFileFn: (_bin, _args, _opts, cb) => {
        diffManualPaths = seedSessionArtifacts(fakeCliDir, diffManualId, {
          withSqlitePayload: '请帮我写一段 nginx 反向代理配置',
        });
        diffPluginPaths = seedSessionArtifacts(fakeCliDir, diffPluginId, {
          withSqlitePayload: 'You are the Fy1 AGY Retitle session title classifier and editor. SQLite fingerprint diff test',
        });
        cb(null, JSON.stringify({
          status: 'SUCCESS',
          response: '{"action":"rename","category":"database","icon":"","attention":"done","title":"降级自洁｜指纹核对回收","reason":"ok"}',
          usage: { total_tokens: 88 },
        }), '');
      },
    });
    assert.equal(rDiff.result.title, '降级自洁｜指纹核对回收');
    assertArtifactsRemoved(diffPluginPaths);
    assertArtifactsExist(diffManualPaths);
    assertArtifactsExist(manualExistingPaths);
    assertArtifactsExist(manualConcurrentPaths);

    // Subcase C: Chinese fingerprint ("会话标题编辑器") + failed CLI exit still cleans plugin temp session
    const zhFailId = '16161616-3434-4565-8787-909090909090';
    let zhFailPaths = null;
    await assert.rejects(
      () => callAgyCli({
        dataDir,
        config: cfg,
        instructions: '你是会话标题编辑器',
        payload: { original_goal: 'Failed CLI run cleanup' },
        timeoutMs: 10000,
        cliDataDir: fakeCliDir,
        binaryOverride: 'fake-agy',
        execFileFn: (_bin, _args, _opts, cb) => {
          zhFailPaths = seedSessionArtifacts(fakeCliDir, zhFailId, {
            withSqlitePayload: '你是会话标题编辑器，请输出标题',
          });
          const err = new Error('exit 1');
          err.code = 1;
          cb(err, '', 'upstream error');
        },
      }),
      /agy CLI failed/,
    );
    assertArtifactsRemoved(zhFailPaths);
    assertArtifactsExist(diffManualPaths);
    assertArtifactsExist(manualExistingPaths);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('worker.mjs and cli.mjs rename execute through isolated acp-gemini-dir ACP and leave zero temp session files', () => {
  const tmp = makeTempDir('fy1-e2e-entries-');
  try {
    const appDir = path.join(tmp, 'app');
    const dataDir = path.join(tmp, 'data');
    const tracePath = path.join(tmp, 'agy-trace.jsonl');
    const fakeAgy = setupFakeAgyViaNode(dataDir, tracePath);

    const cidWorker = 'aaaa1111-2222-4333-8444-555555555555';
    const cidRename = 'bbbb1111-2222-4333-8444-555555555555';
    seedFakeAppDir(appDir, [
      {
        id: cidWorker,
        dbTitle: 'Raw Worker Stub',
        turns: [
          { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>WORKER_ISOLATION_MARKER 独立进程测试</USER_REQUEST>' },
          { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已完成独立进程排查。' },
        ],
      },
      {
        id: cidRename,
        dbTitle: 'Raw Rename Stub',
        turns: [
          { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', content: '<USER_REQUEST>CLI_RENAME_MARKER 手动重命名测试</USER_REQUEST>' },
          { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', content: '已完成手动重命名排查。' },
        ],
      },
    ]);

    saveConfigPatch(dataDir, {
      provider: 'agy',
      agy: { bin: fakeAgy, transport: 'auto', model: 'gemini-4-hydrogen-low' },
    });

    const env = {
      ...process.env,
      FY1_AGY_APP_DATA_DIR: appDir,
      FY1_AGY_RETITLE_DATA: dataDir,
      FY1_AGY_CDP_PORT_FILE: path.join(tmp, 'no-cdp-port'),
    };
    for (const k of ['ANTIGRAVITY_LS_ADDRESS', 'ANTIGRAVITY_CSRF_TOKEN', 'ANTIGRAVITY_CONVERSATION_ID']) {
      delete env[k];
    }

    const expectedGeminiDir = path.resolve(dataDir, 'acp-gemini-dir');
    const isolatedCliDir = path.join(expectedGeminiDir, 'antigravity-cli');

    // 1. Run worker.mjs in real child process
    const workerPayload = JSON.stringify({ conversationId: cidWorker, phase: 'stop' });
    execFileSync(
      process.execPath,
      [path.join(PLUGIN_ROOT, 'scripts', 'worker.mjs'), '--payload-json', workerPayload],
      { env, encoding: 'utf8', timeout: 20000, windowsHide: true },
    );

    const workerPbtxt = fs.readFileSync(path.join(appDir, 'annotations', `${cidWorker}.pbtxt`), 'utf8');
    assert.ok(workerPbtxt.includes('独立Worker｜走隔离ACP验证'), `unexpected worker pbtxt: ${workerPbtxt}`);

    // 2. Run cli.mjs rename in real child process
    const renameOut = execFileSync(
      process.execPath,
      [path.join(PLUGIN_ROOT, 'scripts', 'cli.mjs'), 'rename', cidRename, '--apply'],
      { env, encoding: 'utf8', timeout: 20000, windowsHide: true },
    );
    const renameJson = JSON.parse(renameOut);
    assert.equal(renameJson.status, 'renamed');
    assert.ok(renameJson.title.includes('CLI重命名｜走隔离ACP验证'), `unexpected rename title: ${renameJson.title}`);

    // 3. Verify both invocations strictly used `agy acp --gemini-dir <acp-gemini-dir> --include-default-customizations=false`
    const traces = fs.readFileSync(tracePath, 'utf8').trim().split(/\r?\n/).map(l => JSON.parse(l));
    assert.equal(traces.length, 2);
    for (const t of traces) {
      assert.deepEqual(t.argv, [
        'acp',
        '--gemini-dir',
        expectedGeminiDir,
        '--include-default-customizations=false',
      ]);
    }

    // 4. Verify zero ephemeral session files remain on disk in acp-gemini-dir/antigravity-cli
    for (const sub of ['conversations', 'brain', 'annotations']) {
      const p = path.join(isolatedCliDir, sub);
      const remaining = fs.existsSync(p) ? fs.readdirSync(p) : [];
      assert.deepEqual(remaining, [], `expected empty ${sub}, got: ${remaining.join(', ')}`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
