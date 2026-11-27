import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { dispatchHookEvent, isDesktopHookEvent } from '../plugin/scripts/hook.mjs';
import { installPlugin } from '../scripts/install.mjs';
import { uninstallPlugin } from '../scripts/uninstall.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN_ROOT = path.join(REPO_ROOT, 'plugin');

function makeTempDir(prefix = 'fy1-retitle-hook-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('hooks.json command runs in native shell and outputs clean {}', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'hooks.json'), 'utf8'));
  const cmd = hooks['fy1-agy-retitle'].Stop[0].command;
  const tmp = makeTempDir();
  try {
    const shell = process.platform === 'win32' ? ['cmd', ['/c', cmd]] : ['sh', ['-c', cmd]];
    const proc = spawnSync(shell[0], shell[1], {
      cwd: PLUGIN_ROOT,
      input: '{}',
      encoding: 'utf8',
      env: { ...process.env, FY1_AGY_RETITLE_DATA: tmp },
      timeout: 10000,
    });
    assert.equal(proc.status, 0, proc.stderr);
    assert.equal(proc.stdout.trim(), '{}');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('hook event filter blocks CLI/IDE and dispatches to sidecar queue or detached worker', () => {
  const tmp = makeTempDir();
  try {
    const appDir = path.join(tmp, 'app');
    const dataDir = path.join(tmp, 'data');
    const cid = '77777777-8888-4999-8aaa-bbbbbbbbbbbb';

    assert.equal(isDesktopHookEvent({ transcriptPath: 'C:\\Users\\a\\.gemini\\antigravity\\brain\\123\\transcript.jsonl' }, appDir), true);
    assert.equal(isDesktopHookEvent({ transcriptPath: 'C:\\Users\\a\\.gemini\\antigravity-cli\\brain\\123\\transcript.jsonl' }, appDir), false);

    const prevApp = process.env.FY1_AGY_APP_DATA_DIR;
    const prevData = process.env.FY1_AGY_RETITLE_DATA;
    process.env.FY1_AGY_APP_DATA_DIR = appDir;
    process.env.FY1_AGY_RETITLE_DATA = dataDir;
    try {
      const event = JSON.stringify({
        hookEventName: 'Stop',
        conversationId: cid,
        transcriptPath: `C:\\Users\\a\\.gemini\\antigravity\\brain\\${cid}\\.system_generated\\logs\\transcript.jsonl`,
        fullyIdle: true,
        continuationActive: false,
        terminationReason: 'NO_TOOL_CALL',
      });

      // 1. Without sidecar heartbeat -> spawns detached worker
      let spawned = null;
      const r1 = dispatchHookEvent(event, {
        env: { ...process.env },
        spawnFn(bin, args, opts) {
          spawned = { bin, args, opts };
          return { unref() {} };
        },
      });
      assert.equal(r1.dispatched, true);
      assert.equal(r1.mode, 'detached_worker');
      assert.equal(spawned.opts.detached, true);
      assert.equal(spawned.opts.windowsHide, true);
      assert.equal(spawned.opts.env.FY1_AGY_RETITLE_WORKER, '1');

      // 2. With fresh sidecar heartbeat -> enqueues JSON file directly
      fs.mkdirSync(path.join(dataDir, 'runtime'), { recursive: true });
      fs.writeFileSync(
        path.join(dataDir, 'runtime', 'sidecar.json'),
        JSON.stringify({ pid: process.pid, heartbeatAt: Date.now() }),
        'utf8',
      );
      const r2 = dispatchHookEvent(event, { env: { ...process.env } });
      assert.equal(r2.dispatched, true);
      assert.equal(r2.mode, 'sidecar_queue');
      assert.equal(r2.phase, 'stop');
      assert.ok(fs.existsSync(path.join(dataDir, 'queue', `${cid}.json`)));

      // 3. PreInvocation early naming: skips when stop is already queued, skips invocationNum > 1 and trivial text, dispatches cleanly for new chat
      const cid2 = '88888888-9999-4aaa-8bbb-cccccccccccc';
      const preBase = {
        hookEventName: 'PreInvocation',
        conversationId: cid2,
        transcriptPath: `C:\\Users\\a\\.gemini\\antigravity\\brain\\${cid2}\\.system_generated\\logs\\transcript.jsonl`,
        invocationNum: 1,
        initialNumSteps: 0,
        lastUserInput: '排查 Electron 渲染进程白屏崩溃',
      };
      const rPreOk = dispatchHookEvent(JSON.stringify(preBase), { env: { ...process.env } });
      assert.equal(rPreOk.dispatched, true);
      assert.equal(rPreOk.phase, 'early');
      const queuedEarly = JSON.parse(fs.readFileSync(path.join(dataDir, 'queue', `${cid2}.json`), 'utf8'));
      assert.equal(queuedEarly.phase, 'early');
      assert.equal(queuedEarly.lastUserInput, '排查 Electron 渲染进程白屏崩溃');

      const rPre2nd = dispatchHookEvent(JSON.stringify({ ...preBase, invocationNum: 2 }), { env: { ...process.env } });
      assert.equal(rPre2nd.dispatched, false);
      assert.equal(rPre2nd.reason, 'not_first_invocation');

      const rPreTrivial = dispatchHookEvent(JSON.stringify({ ...preBase, lastUserInput: '你好！' }), { env: { ...process.env } });
      assert.equal(rPreTrivial.dispatched, false);
      assert.equal(rPreTrivial.reason, 'trivial_early_input');

      // PreInvocation must NOT overwrite an already-queued Stop job
      const rPreBlocked = dispatchHookEvent(JSON.stringify({ ...preBase, conversationId: cid }), { env: { ...process.env } });
      assert.equal(rPreBlocked.dispatched, false);
      assert.equal(rPreBlocked.reason, 'stop_already_queued');
    } finally {
      if (prevApp === undefined) delete process.env.FY1_AGY_APP_DATA_DIR; else process.env.FY1_AGY_APP_DATA_DIR = prevApp;
      if (prevData === undefined) delete process.env.FY1_AGY_RETITLE_DATA; else process.env.FY1_AGY_RETITLE_DATA = prevData;
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('page-bridge.js syntax is valid and install/uninstall scripts work cleanly in sandbox', () => {
  const bridgePath = path.join(PLUGIN_ROOT, 'lib', 'page-bridge.js');
  execFileSync(process.execPath, ['--check', bridgePath], { stdio: 'pipe' });

  const tmp = makeTempDir();
  try {
    const dest = path.join(tmp, 'plugins', 'fy1-agy-retitle');
    const res = installPlugin({ targetDir: dest, runtimeBin: 'C:\\custom\\agy-node.cmd' });
    assert.equal(res.installedDir, dest);
    assert.ok(fs.existsSync(path.join(dest, 'plugin.json')));
    assert.ok(fs.existsSync(path.join(dest, 'hooks.json')));
    const installedHooks = JSON.parse(fs.readFileSync(path.join(dest, 'hooks.json'), 'utf8'));
    assert.ok(installedHooks['fy1-agy-retitle'].PreInvocation[0].command.includes('agy-node.cmd'));
    assert.ok(installedHooks['fy1-agy-retitle'].Stop[0].command.includes('agy-node.cmd'));
    assert.ok(fs.existsSync(path.join(dest, 'sidecars', 'retitle', 'sidecar.json')));
    assert.ok(fs.existsSync(path.join(dest, 'skills', 'fy1-agy-retitle', 'SKILL.md')));

    const un = uninstallPlugin({ targetDir: dest, keepData: true });
    assert.equal(un.removedPlugin, true);
    assert.equal(fs.existsSync(dest), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
