import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { atomicWriteText } from './lock.mjs';
import { appDataDir, fileUriToPath } from './paths.mjs';
import { RpcClient } from './rpc.mjs';
import { readTranscriptTurns } from './transcript.mjs';

export function pbtxtEscape(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\r\n]+/g, ' ');
}

export function pbtxtUnescape(value) {
  return String(value || '').replace(/\\(["\\])/g, '$1');
}

export function parsePbtxtAnnotation(text) {
  const raw = String(text || '');
  const titleMatch = raw.match(/(?:^|\s)title:\s*"((?:\\.|[^"\\])*)"/);
  const archived = /(?:^|\s)archived:\s*true\b/.test(raw);
  const pinned = /(?:^|\s)pinned:\s*true\b/.test(raw);
  return {
    title: titleMatch ? pbtxtUnescape(titleMatch[1]) : '',
    hasTitleField: Boolean(titleMatch),
    archived,
    pinned,
  };
}

export function replacePbtxtTitle(text, newTitle) {
  const escaped = pbtxtEscape(newTitle);
  const pattern = /(^|\s)title:\s*"(?:\\.|[^"\\])*"/;
  if (pattern.test(text)) {
    return text.replace(pattern, (_, prefix) => `${prefix}title:"${escaped}"`);
  }
  const stripped = String(text || '').trim();
  return stripped ? `title:"${escaped}" ${stripped}` : `title:"${escaped}"`;
}

export class AntigravityStorage {
  constructor({
    dataRoot = null,
    rpcClient = undefined,
    cdpBridge = null,
  } = {}) {
    this.appDir = dataRoot || appDataDir();
    this.rpc = rpcClient === undefined ? new RpcClient() : rpcClient;
    this.cdp = cdpBridge || null;
  }

  get dbPath() {
    return path.join(this.appDir, 'conversation_summaries.db');
  }

  get annotationsDir() {
    return path.join(this.appDir, 'annotations');
  }

  pbtxtPath(conversationId) {
    return path.join(this.annotationsDir, `${conversationId}.pbtxt`);
  }

  transcriptPath(conversationId, explicit = null) {
    if (explicit && fs.existsSync(explicit)) return explicit;
    return path.join(this.appDir, 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
  }

  readPbtxt(conversationId) {
    const p = this.pbtxtPath(conversationId);
    if (!fs.existsSync(p)) return { title: '', hasTitleField: false, archived: false, pinned: false, exists: false };
    try {
      const parsed = parsePbtxtAnnotation(fs.readFileSync(p, 'utf8'));
      return { ...parsed, exists: true };
    } catch {
      return { title: '', hasTitleField: false, archived: false, pinned: false, exists: true };
    }
  }

  readDbMeta(conversationId) {
    if (!fs.existsSync(this.dbPath)) return {};
    let db;
    try {
      db = new DatabaseSync(this.dbPath, { readOnly: true });
      const row = db.prepare(
        'SELECT title, preview, step_count, last_modified_time, workspace_uris, project_id, parent_conversation_id, nesting_depth ' +
        'FROM conversation_summaries WHERE conversation_id = ?'
      ).get(conversationId);
      if (!row) return {};
      let workspaces = [];
      try {
        const parsed = JSON.parse(row.workspace_uris || '[]');
        if (Array.isArray(parsed)) {
          workspaces = parsed.filter(x => typeof x === 'string').map(fileUriToPath).filter(Boolean);
        }
      } catch {}
      return {
        dbTitle: String(row.title || ''),
        preview: String(row.preview || ''),
        stepCount: Number(row.step_count || 0),
        lastModifiedTime: row.last_modified_time || '',
        workspaces,
        projectId: String(row.project_id || ''),
        parentId: String(row.parent_conversation_id || ''),
        nestingDepth: Number(row.nesting_depth || 0),
      };
    } catch {
      return {};
    } finally {
      try { db?.close(); } catch {}
    }
  }

  listTopLevelConversations({ limit = 200, projectId = '' } = {}) {
    if (!fs.existsSync(this.dbPath)) return [];
    let db;
    try {
      db = new DatabaseSync(this.dbPath, { readOnly: true });
      const sql = projectId
        ? "SELECT conversation_id, title, preview, step_count, last_modified_time, workspace_uris, project_id " +
          "FROM conversation_summaries WHERE (parent_conversation_id = '' OR parent_conversation_id IS NULL) AND nesting_depth = 0 AND project_id = ? " +
          "ORDER BY last_modified_time DESC LIMIT ?"
        : "SELECT conversation_id, title, preview, step_count, last_modified_time, workspace_uris, project_id " +
          "FROM conversation_summaries WHERE (parent_conversation_id = '' OR parent_conversation_id IS NULL) AND nesting_depth = 0 " +
          "ORDER BY last_modified_time DESC LIMIT ?";
      const rows = projectId
        ? db.prepare(sql).all(projectId, limit)
        : db.prepare(sql).all(limit);

      return rows.map(row => {
        const cid = String(row.conversation_id);
        const pb = this.readPbtxt(cid);
        let workspaces = [];
        try {
          const parsed = JSON.parse(row.workspace_uris || '[]');
          if (Array.isArray(parsed)) {
            workspaces = parsed.filter(x => typeof x === 'string').map(fileUriToPath).filter(Boolean);
          }
        } catch {}
        return {
          id: cid,
          title: pb.title || String(row.title || ''),
          dbTitle: String(row.title || ''),
          pbtxtTitle: pb.title,
          hasPbtxtTitle: pb.hasTitleField,
          archived: pb.archived,
          pinned: pb.pinned,
          stepCount: Number(row.step_count || 0),
          lastModifiedTime: row.last_modified_time || '',
          projectId: String(row.project_id || ''),
          workspaces,
          cwd: workspaces[0] || '',
        };
      });
    } catch {
      return [];
    } finally {
      try { db?.close(); } catch {}
    }
  }

  async read(conversationId, { transcriptPath = null, workspacePaths = null, cwd = null } = {}) {
    const dbMeta = this.readDbMeta(conversationId);
    const pb = this.readPbtxt(conversationId);
    let rpcConv = null;
    let readBackend = 'disk_fallback';

    if (this.rpc?.available) {
      try {
        rpcConv = await this.rpc.getConversation(conversationId);
        readBackend = 'conversation_service';
      } catch {
        rpcConv = null;
      }
    }

    let cdpSummary = null;
    if (!rpcConv && this.cdp?.getConversationSummary) {
      try {
        cdpSummary = await this.cdp.getConversationSummary(conversationId);
        if (cdpSummary) readBackend = 'cdp_store';
      } catch {
        cdpSummary = null;
      }
    }

    let title = '';
    let archived = false;
    let pinned = false;
    let parentId = dbMeta.parentId || '';
    let projectId = dbMeta.projectId || '';
    let rawAutoSummary = dbMeta.dbTitle || '';

    if (rpcConv) {
      const ann = rpcConv.annotations || {};
      const meta = rpcConv.metadata || {};
      const st = rpcConv.state || {};
      title = ann.title || st.summary || '';
      rawAutoSummary = st.summary || rawAutoSummary;
      archived = Boolean(ann.archived);
      pinned = Boolean(ann.pinned);
      parentId = meta.parentConversationId || parentId;
      projectId = meta.projectId || projectId;
    } else if (cdpSummary) {
      title = cdpSummary.annotationTitle || cdpSummary.summary || pb.title || dbMeta.dbTitle || '';
      rawAutoSummary = cdpSummary.summary || rawAutoSummary;
      archived = Boolean(cdpSummary.archived || pb.archived);
      pinned = Boolean(cdpSummary.pinned || pb.pinned);
      parentId = cdpSummary.parentConversationId || parentId;
      projectId = cdpSummary.projectId || projectId;
    } else {
      title = pb.title || dbMeta.dbTitle || '';
      archived = Boolean(pb.archived);
      pinned = Boolean(pb.pinned);
    }

    const tpath = this.transcriptPath(conversationId, transcriptPath);
    const turns = readTranscriptTurns(tpath);
    const ws = (Array.isArray(workspacePaths) && workspacePaths.filter(Boolean).length ? workspacePaths.filter(Boolean) : null)
      || (dbMeta.workspaces?.length ? dbMeta.workspaces : null)
      || (cwd ? [cwd] : []);

    return {
      id: conversationId,
      name: title,
      raw_auto_summary: rawAutoSummary,
      has_pbtxt_title: pb.hasTitleField,
      has_annotation_title: Boolean(rpcConv?.annotations?.title || cdpSummary?.annotationTitle || pb.hasTitleField),
      archived,
      pinned,
      parent_id: parentId,
      is_subagent: Boolean(parentId) || Number(dbMeta.nestingDepth || 0) > 0,
      project_id: projectId,
      cwd: ws[0] || '',
      workspaces: ws,
      transcript_path: tpath,
      turns,
      read_backend: readBackend,
    };
  }

  async listTitles(projectId = '', { excludeId = '' } = {}) {
    const titles = new Set();
    // Prefer fast local SQLite + pbtxt (~5ms) over rpc.listConversations (~2s on desktop LS)
    if (fs.existsSync(this.dbPath)) {
      for (const item of this.listTopLevelConversations({ limit: 200, projectId })) {
        if (item.id !== excludeId && !item.archived && item.title) {
          titles.add(item.title);
        }
      }
      return titles;
    }
    if (this.cdp?.listSummaries) {
      try {
        const summaries = await this.cdp.listSummaries();
        if (summaries && typeof summaries === 'object') {
          for (const [id, item] of Object.entries(summaries)) {
            if (id === excludeId || item.archived || item.parentConversationId) continue;
            if (projectId && item.projectId && item.projectId !== projectId) continue;
            const t = item.annotationTitle || item.summary || '';
            if (t) titles.add(t);
          }
          return titles;
        }
      } catch {}
    }
    if (this.rpc?.available) {
      try {
        const resp = await this.rpc.listConversations({ projectId, pageSize: 100, includeArchived: false });
        for (const conv of resp.conversations || []) {
          if (conv.id === excludeId) continue;
          const t = conv.annotations?.title || conv.state?.summary || '';
          if (t) titles.add(t);
        }
        return titles;
      } catch {}
    }
    return titles;
  }

  /**
   * 3-tier writeback:
   * 1. Official ConversationService RPC (instant UI + DB + FTS)
   * 2. Sidecar CDP native updateConversationAnnotations (instant UI + DB + FTS hot-refresh)
   * 3. Atomic annotations/<id>.pbtxt + SQLite/FTS5 sync fallback
   */
  async rename(conversationId, title, { allowDiskFallback = true } = {}) {
    let lastError = null;

    if (this.rpc?.available) {
      try {
        await this.rpc.updateTitle(conversationId, title);
        return 'conversation_service';
      } catch (err) {
        lastError = err;
      }
    }

    if (this.cdp?.applyTitle) {
      try {
        const ok = await this.cdp.applyTitle(conversationId, title);
        if (ok) return 'cdp_hot_refresh';
      } catch (err) {
        lastError = err;
      }
    }

    if (!allowDiskFallback) {
      throw lastError || new Error('RPC and CDP unavailable and disk fallback is disabled');
    }

    // Tier 3: atomic pbtxt + best-effort SQLite/FTS5 title sync
    const p = this.pbtxtPath(conversationId);
    const existing = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
    const updatedText = replacePbtxtTitle(existing, title);
    atomicWriteText(p, updatedText);

    this.syncSqliteTitleBestEffort(conversationId, title);
    return 'disk_fallback';
  }

  syncSqliteTitleBestEffort(conversationId, title) {
    if (!fs.existsSync(this.dbPath)) return false;
    let db;
    try {
      db = new DatabaseSync(this.dbPath);
      db.exec('PRAGMA busy_timeout = 2500;');
      const info = db.prepare(
        'UPDATE conversation_summaries SET title = ? WHERE conversation_id = ?'
      ).run(title, conversationId);
      try {
        db.prepare(
          'UPDATE conversations_fts SET title = ? WHERE conversation_id = ? AND chunk_index = -1'
        ).run(title, conversationId);
      } catch {}
      return info.changes > 0;
    } catch {
      return false;
    } finally {
      try { db?.close(); } catch {}
    }
  }

  createBackupSnapshot(backupsDir, tag = 'batch') {
    fs.mkdirSync(backupsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const snapDir = path.join(backupsDir, `${stamp}_${tag}`);
    fs.mkdirSync(snapDir, { recursive: true });
    if (fs.existsSync(this.dbPath)) {
      let db;
      try {
        db = new DatabaseSync(this.dbPath, { readOnly: true });
        const dst = path.join(snapDir, 'conversation_summaries.db').replace(/'/g, "''");
        db.exec(`VACUUM INTO '${dst}'`);
      } catch {
        fs.copyFileSync(this.dbPath, path.join(snapDir, 'conversation_summaries.db'));
      } finally {
        try { db?.close(); } catch {}
      }
    }
    if (fs.existsSync(this.annotationsDir)) {
      fs.cpSync(this.annotationsDir, path.join(snapDir, 'annotations'), { recursive: true });
    }
    return snapDir;
  }
}
