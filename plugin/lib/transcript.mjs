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

function formatHeadTail(text, maxChars = 1600, headChars = 450) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  const tailChars = Math.max(200, maxChars - headChars - 5);
  return `${s.slice(0, headChars)}\n...\n${s.slice(-tailChars)}`;
}

function extractToolName(tc) {
  if (!tc || typeof tc !== 'object') return '';
  return String(tc.name || tc.tool_name || tc.function?.name || '').trim();
}

function toolHasFeedbackRequest(tc) {
  try {
    const args = tc?.args || tc?.arguments || tc?.function?.arguments;
    if (!args) return false;
    const obj = typeof args === 'string' ? JSON.parse(args) : args;
    return Boolean(obj?.ArtifactMetadata?.RequestFeedback === true || obj?.RequestFeedback === true);
  } catch {
    return false;
  }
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
        last_step_index: Number.isInteger(stepIdx) ? stepIdx : turns.length,
        status: entry.status || 'DONE',
        raw_user_text: cleaned,
        has_attachments: hasAttachments,
        messages: cleaned ? [{ role: 'user', text: cleaned }] : [],
        last_assistant_full: '',
        tail_signals: {
          ended_with_error: false,
          pending_tool_names: [],
          has_feedback_artifact: false,
          has_unanswered_user: true,
        },
      };
      turns.push(current);
    } else if (current) {
      if (Number.isInteger(stepIdx)) current.last_step_index = stepIdx;
      if (etype === 'PLANNER_RESPONSE') {
        const content = entry.content;
        const toolCalls = Array.isArray(entry.tool_calls) ? entry.tool_calls : [];
        const hasTools = toolCalls.length > 0;
        const cleaned = typeof content === 'string' && content.trim() ? cleanAssistantText(content) : '';
        if (hasTools) {
          const names = toolCalls.map(extractToolName).filter(Boolean);
          current.tail_signals.pending_tool_names = names;
          if (toolCalls.some(toolHasFeedbackRequest)) {
            current.tail_signals.has_feedback_artifact = true;
          }
          if (cleaned && !current.last_assistant_full) {
            current.last_assistant_full = cleaned;
          }
          current.tail_signals.ended_with_error = entry.status === 'ERROR';
        } else if (cleaned) {
          current.messages = current.messages.filter(m => m.role === 'user');
          current.messages.push({ role: 'assistant', text: cleaned });
          current.assistant_step_index = stepIdx;
          current.last_assistant_full = cleaned;
          current.tail_signals.pending_tool_names = [];
          current.tail_signals.has_unanswered_user = false;
          current.tail_signals.ended_with_error = entry.status === 'ERROR';
        } else if (entry.status === 'ERROR') {
          current.tail_signals.ended_with_error = true;
        }
      } else if (etype === 'ERROR_MESSAGE') {
        current.tail_signals.ended_with_error = true;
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

  const lastTurn = effective.length > 0 ? effective[effective.length - 1] : null;
  const latestId = lastTurn ? lastTurn.id : null;
  const lastAssistantStepIndex = lastTurn ? (lastTurn.assistant_step_index ?? lastTurn.last_step_index ?? null) : null;
  const lastAssistantReply = lastTurn?.last_assistant_full
    ? formatHeadTail(lastTurn.last_assistant_full, 1600, 450)
    : '';
  const tailSignals = lastTurn?.tail_signals || null;
  const hasNotableSignals = Boolean(
    tailSignals && (
      tailSignals.ended_with_error ||
      tailSignals.has_feedback_artifact ||
      tailSignals.has_unanswered_user ||
      (Array.isArray(tailSignals.pending_tool_names) && tailSignals.pending_tool_names.length > 0)
    )
  );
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
    ...(lastAssistantReply ? { last_assistant_reply: lastAssistantReply } : {}),
    ...(hasNotableSignals ? { last_turn_signals: tailSignals } : {}),
    ...(artifactHints.length ? { artifact_hints: artifactHints } : {}),
  };

  const signature = JSON.stringify({
    policy_version: POLICY_VERSION,
    project_hint: projectHint,
    latest_id: latestId,
    last_assistant_step_index: lastAssistantStepIndex,
    last_assistant_reply: lastAssistantReply,
    effective: selected.map(t => ({ id: t.id, messages: t.messages })),
  });
  const fingerprint = crypto.createHash('sha256').update(signature, 'utf8').digest('hex');
  const scopeBasis = String(conversation.project_id || conversation.cwd || '');
  const scopeKey = scopeBasis ? crypto.createHash('sha256').update(scopeBasis, 'utf8').digest('hex') : '';

  return {
    title,
    latestId,
    lastAssistantStepIndex,
    lastAssistantReply,
    tailSignals,
    fingerprint,
    context,
    hasMessages: effective.length > 0,
    turnCount: effective.length,
    scopeKey,
    projectHint,
  };
}
