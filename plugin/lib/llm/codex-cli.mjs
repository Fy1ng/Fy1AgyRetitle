import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { extractJsonObject } from './openai.mjs';
import { buildCliPrompt, isolatedWorkerEnv } from './agy-cli.mjs';

function resolveWindowsCodexBinary(entryPath) {
  const ext = path.extname(entryPath).toLowerCase();
  if (ext === '.exe') return entryPath;
  if (ext !== '.cmd' && ext !== '.bat') {
    throw new Error(`Windows requires native codex.exe; configure codex.bin (got ${entryPath})`);
  }
  const arch = os.arch() === 'arm64' ? 'arm64' : 'x64';
  const target = arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc';
  const parent = path.dirname(entryPath);
  const pkgRoot = path.join(parent, 'node_modules', '@openai', 'codex');
  const roots = [
    pkgRoot,
    path.join(pkgRoot, 'node_modules', '@openai', `codex-win32-${arch}`),
    path.join(parent, 'node_modules', '@openai', `codex-win32-${arch}`),
  ];
  for (const root of roots) {
    for (const folder of ['bin', 'codex']) {
      const candidate = path.join(root, 'vendor', target, folder, 'codex.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  throw new Error('Could not resolve native codex.exe from npm shim; set codex.bin explicitly');
}

function codexResponds(binary) {
  try {
    execFileSync(binary, ['--version'], {
      encoding: 'utf8',
      timeout: 8000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return true;
  } catch {
    return false;
  }
}

export function findCodexBinary(explicit = null) {
  const pathEnv = process.env.PATH || '';
  const sep = process.platform === 'win32' ? ';' : ':';
  const searchNames = process.platform === 'win32' ? ['codex.exe', 'codex.cmd', 'codex'] : ['codex'];

  if (explicit) {
    const resolved = process.platform === 'win32' ? resolveWindowsCodexBinary(explicit) : explicit;
    if (fs.existsSync(resolved) && codexResponds(resolved)) return resolved;
    throw new Error(`Configured codex CLI is not executable: ${explicit}`);
  }

  for (const dir of pathEnv.split(sep)) {
    if (!dir) continue;
    for (const name of searchNames) {
      const full = path.join(dir, name);
      if (!fs.existsSync(full)) continue;
      try {
        const binary = process.platform === 'win32' ? resolveWindowsCodexBinary(full) : full;
        if (codexResponds(binary)) return binary;
      } catch {}
    }
  }
  throw new Error('codex CLI not found; install codex or configure codex.bin');
}

export async function callCodexCli({ dataDir, config, instructions, payload, timeoutMs = 45000 }) {
  const binary = findCodexBinary(config.codex?.bin || null);
  const model = String(config.codex?.model || 'gpt-5.3-codex-spark');
  const workerCwd = path.join(dataDir, 'worker-cwd');
  fs.mkdirSync(workerCwd, { recursive: true });

  const prompt = buildCliPrompt(instructions, payload, { maxPromptChars: 0 });
  const env = isolatedWorkerEnv();
  delete env.CODEX_THREAD_ID;
  delete env.CODEX_SESSION_ID;

  const args = [
    'exec',
    '--ephemeral',
    '--skip-git-repo-check',
    '--model', model,
    '-',
  ];

  const { stdout, stderr, code } = await new Promise((resolve, reject) => {
    const child = execFile(
      binary,
      args,
      {
        cwd: workerCwd,
        env,
        timeout: timeoutMs + 5000,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (err, out, errOut) => {
        if (err && err.killed) {
          reject(new Error('codex CLI naming timed out'));
          return;
        }
        resolve({
          stdout: String(out || ''),
          stderr: String(errOut || ''),
          code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
        });
      },
    );
    child.stdin?.end(prompt, 'utf8');
  });

  if (code !== 0) {
    throw new Error(`codex CLI failed: ${stderr.trim().slice(0, 200) || `exit=${code}`}`);
  }
  const result = extractJsonObject(stdout);
  return { result, usage: {}, model };
}
