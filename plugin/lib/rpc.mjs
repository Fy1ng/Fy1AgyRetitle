export class RpcClient {
  constructor({ lsAddress = process.env.ANTIGRAVITY_LS_ADDRESS, csrfToken = process.env.ANTIGRAVITY_CSRF_TOKEN, timeoutMs = 8000 } = {}) {
    this.lsAddress = String(lsAddress || '').trim();
    this.csrfToken = String(csrfToken || '').trim();
    this.timeoutMs = timeoutMs;
  }

  get available() {
    return Boolean(this.lsAddress && this.csrfToken);
  }

  async call(method, payload) {
    if (!this.available) {
      throw new Error('ANTIGRAVITY_LS_ADDRESS or ANTIGRAVITY_CSRF_TOKEN is missing');
    }
    const url = `http://${this.lsAddress}/product.v1.ConversationService/${method}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': this.csrfToken,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`ConversationService/${method} HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    return text.trim() ? JSON.parse(text) : {};
  }

  async getConversation(conversationId) {
    return this.call('GetConversation', { conversationId });
  }

  async listConversations({ projectId = '', pageSize = 100, includeArchived = false } = {}) {
    const payload = { pageSize, includeArchived, parentConversationId: '' };
    if (projectId) payload.projectId = projectId;
    return this.call('ListConversations', payload);
  }

  async updateTitle(conversationId, title) {
    const updated = await this.call('UpdateConversation', {
      conversationId,
      annotations: { title },
    });
    const got = updated?.annotations?.title;
    if (got !== title) {
      throw new Error(`UpdateConversation readback mismatch: expected ${JSON.stringify(title)}, got ${JSON.stringify(got)}`);
    }
    return updated;
  }
}
