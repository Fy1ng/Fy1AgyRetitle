import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { POLICY_VERSION } from './config.mjs';

const STRIP_USER_TAGS = [
  'ADDITIONAL_METADATA',
  'USER_SETTINGS_CHANGE',
  'SYSTEM_MESSAGE',
  'in-app-browser-context',
  'environment_context',
  'recommended_plugins',
  'skills_instructions',
  'app-context',
];

export function extractUserText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const reqMatch = raw.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
  let text = reqMatch ? reqMatch[1] : raw;
  for (const tag of STRIP_USER_TAGS) {
    text = text.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'g'), '');
  }
  return text.trim();
}

export function cleanAssistantText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/<SYSTEM_MESSAGE>[\s\S]*?<\/SYSTEM_MESSAGE>/g, '').trim();
}

export function readTranscriptTurns(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return [];
  let raw;
  try {
    raw = fs.readFileSync(transcriptPath, 'utf8');
  } catch {
    return [];
  }
  const turns = [];
  let current = null;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const etype = entry.type;
    const source = entry.source;
    const stepIdx = entry.step_index;
    if (etype === 'USER_INPUT' && (source === 'USER_EXPLICIT' || source === 'USER' || source == null)) {
      const rawContent = String(entry.content || '');
      const cleaned = extractUserText(rawContent);
      const hasAttachments =
        rawContent.toLowerCase().includes('<attached_') ||
        String(entry.attachments || '').toLowerCase().includes('image');
      current = {
        id: stepIdx != null ? String(stepIdx) : String(turns.length),
        step_index: Number.isInteger(stepIdx) ? stepIdx : turns.length,
        status: entry.status || 'DONE',
        raw_user_text: cleaned,
        has_attachments: hasAttachments,
        messages: cleaned ? [{ role: 'user', text: cleaned }] : [],
      };
      turns.push(current);
    } else if (etype === 'PLANNER_RESPONSE' && current) {
      const content = entry.content;
      const hasTools = Array.isArray(entry.tool_calls) && entry.tool_calls.length > 0;
      if (typeof content === 'string' && content.trim() && !hasTools) {
        const cleaned = cleanAssistantText(content);
        if (cleaned) {
          current.messages = current.messages.filter(m => m.role === 'user');
          current.messages.push({ role: 'assistant', text: cleaned });
          current.assistant_step_index = stepIdx;
        }
      }
    }
  }
  return turns;
}

/**
 * Extract lightweight heading hints from brain/<cid> artifacts when user text is very short or image-only.
 */
export function readArtifactHints(appDir, conversationId) {
  if (!appDir || !conversationId) return [];
  const brainDir = path.join(appDir, 'brain', conversationId);
  if (!fs.existsSync(brainDir)) return [];
  const candidates = ['implementation_plan.md', 'task.md', 'walkthrough.md'];
  const hints = [];
  for (const name of candidates) {
    const fp = path.join(brainDir, name);
    if (!fs.existsSync(fp)) continue;
    try {
      const head = fs.readFileSync(fp, 'utf8').slice(0, 600);
      const heading = head.split(/\r?\n/).map(l => l.trim()).find(l => /^#\s+/.test(l));
      if (heading) {
        hints.push(`${name}: ${heading.replace(/^#+\s+/, '').slice(0, 100)}`);
      }
    } catch {}
  }
  return hints;
}

export function deriveProjectHint(conversation) {
  const cwd = String(conversation.cwd || '').trim();
  if (!cwd) return '';
  const normalized = path.resolve(cwd);
  const home = path.resolve(os.homedir());
  if (normalized.toLowerCase() === home.toLowerCase()) return '';
  const parentName = path.basename(path.dirname(normalized)).toLowerCase();
  if (parentName === 'users' || parentName === 'home') return '';
  const name = path.basename(normalized);
  if (['desktop', 'documents', 'downloads', 'tmp', 'temp', 'project', 'projects'].includes(name.toLowerCase())) {
    return '';
  }
  return /^[\p{L}\p{N}_ .-]{1,64}$/u.test(name) ? name.slice(0, 64) : '';
}

export function buildSnapshot(conversation, config, { appDir = '' } = {}) {
  const turns = Array.isArray(conversation.turns) ? conversation.turns : [];
  const effective = turns.filter(t =>
    Array.isArray(t.messages) && t.messages.some(m => m.role === 'user' && m.text)
  );
  const title = String(conversation.name || '').trim();
  const recentLimit = config.recentTurns || 5;
  const selected = effective.slice(-recentLimit);
  const budget = config.maxContextChars || 12000;
  const msgCount = Math.max(1, selected.reduce((sum, t) => sum + t.messages.length, 0));
  const perMessage = Math.max(200, Math.floor((budget - 2000) / msgCount));

  const recent = selected.map(t => ({
    id: t.id,
    messages: t.messages.map(m => ({
      role: m.role,
      text: String(m.text || '').slice(0, Math.min(perMessage, m.role === 'user' ? 1200 : 500)),
    })),
  }));

  let originalGoal = '';
  if (effective.length > 0) {
    const firstUser = effective[0].messages.find(m => m.role === 'user');
    originalGoal = String(firstUser?.text || '').slice(0, 800);
  }

  const latestId = effective.length > 0 ? effective[effective.length - 1].id : null;
  const projectHint = deriveProjectHint(conversation);

  // Add artifact title hints only if user turns are very short or contain attachments
  const totalUserChars = selected.reduce(
    (sum, t) => sum + t.messages.filter(m => m.role === 'user').reduce((s, m) => s + m.text.length, 0),
    0,
  );
  const hasAttachments = selected.some(t => t.has_attachments);
  const artifactHints = (totalUserChars < 120 || hasAttachments)
    ? readArtifactHints(appDir, conversation.id)
    : [];

  const context = {
    current_title: title,
    project_hint: projectHint,
    original_goal: originalGoal,
    recent_turns: recent,
    ...(artifactHints.length ? { artifact_hints: artifactHints } : {}),
  };

  const signature = JSON.stringify({
    policy_version: POLICY_VERSION,
    project_hint: projectHint,
    latest_id: latestId,
    effective: selected.map(t => ({ id: t.id, messages: t.messages })),
  });
  const fingerprint = crypto.createHash('sha256').update(signature, 'utf8').digest('hex');
  const scopeBasis = String(conversation.project_id || conversation.cwd || '');
  const scopeKey = scopeBasis ? crypto.createHash('sha256').update(scopeBasis, 'utf8').digest('hex') : '';

  return {
    title,
    latestId,
    fingerprint,
    context,
    hasMessages: effective.length > 0,
    turnCount: effective.length,
    scopeKey,
    projectHint,
  };
}
