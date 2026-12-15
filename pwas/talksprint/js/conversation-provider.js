// Conversation providers: a common interface for scripted (offline) and live AI partners.
// © 2026 Superdooperman
//
//   class ConversationProvider {
//     id; label;
//     available() -> boolean
//     async start({scenario, speaker, lang}) -> {reply:{text, translation, ...}, node, done}
//     async sendText(text) -> {reply:{text, translation}, done, ok, feedback?, node?}
//     async stop()
//   }
//
// The role-play screen talks ONLY to this interface, so a realtime voice partner can later slot in
// without touching the UI. See docs/AI-PARTNER.md.
import { normalize, similarity } from './ui.js';

export class ConversationProvider {
  constructor(id, label) { this.id = id; this.label = label; }
  available() { return false; }
  async start() { throw new Error('not implemented'); }
  async sendText() { throw new Error('not implemented'); }
  async stop() {}
}

/** Walks a branching scenario graph from scenarios.json. Works fully offline. */
export class ScriptedProvider extends ConversationProvider {
  constructor() { super('scripted', 'Scripted role-play (offline)'); this.scenario = null; this.nodeId = null; this.mistakes = 0; this.turns = []; }
  available() { return true; }

  get node() { return this.scenario && this.nodeId ? this.scenario.nodes[this.nodeId] : null; }

  _out(extra) {
    const n = this.node;
    return Object.assign({ reply: n ? n.say : null, node: n, nodeId: this.nodeId, done: !!(n && (n.end || !(n.choices && n.choices.length))), choices: n ? n.choices || [] : [] }, extra || {});
  }

  async start({ scenario, speaker, lang }) {
    this.scenario = scenario; this.speaker = speaker; this.lang = lang;
    this.nodeId = scenario.start || Object.keys(scenario.nodes)[0];
    this.mistakes = 0; this.turns = [];
    return this._out();
  }

  /** Closest choice by normalized similarity. Returns {choice, score}. */
  match(text) {
    const n = this.node;
    if (!n || !n.choices) return { choice: null, score: 0 };
    let best = null, score = -1;
    const t = normalize(text);
    for (const c of n.choices) {
      const s = normalize(c.text) === t ? 1 : similarity(text, c.text);
      if (s > score) { score = s; best = c; }
    }
    return { choice: best, score };
  }

  async sendText(text) {
    const n = this.node;
    if (!n) return { reply: null, done: true, ok: false };
    const { choice, score } = this.match(text);
    if (!choice || score < 0.5) {
      this.mistakes++;
      this.turns.push({ nodeId: this.nodeId, text, ok: false });
      return Object.assign(this._out(), { ok: false, understood: false, score, feedback: 'I didn’t quite catch that — try one of the options, or tap 💡 for a hint.' });
    }
    this.turns.push({ nodeId: this.nodeId, text: choice.text, ok: !!choice.ok, score });
    if (!choice.ok) {
      this.mistakes++;
      return Object.assign(this._out(), { ok: false, understood: true, choice, score, feedback: choice.feedback || 'Not quite — try another reply.' });
    }
    if (choice.next && this.scenario.nodes[choice.next]) this.nodeId = choice.next;
    else this.nodeId = null; // no next => conversation over
    const out = this._out({ ok: true, choice, score });
    if (!this.nodeId) out.done = true;
    return out;
  }

  async stop() { this.nodeId = null; }
}

/**
 * Placeholder for a live realtime voice partner (OpenAI / xAI realtime APIs).
 * Reads window.TALKSPRINT_CONFIG.aiPartner = {provider, tokenEndpoint, model, voice}.
 * It never holds API keys: a server you control (e.g. a Cloudflare Worker) mints short-lived
 * ephemeral tokens via POST {tokenEndpoint} -> {client_secret, expires_at}.
 * Not implemented yet: available() stays false and the UI shows "coming soon (needs setup)".
 */
export class StubRealtimeProvider extends ConversationProvider {
  constructor() { super('realtime', 'Live AI partner'); }
  config() { return (window.TALKSPRINT_CONFIG && window.TALKSPRINT_CONFIG.aiPartner) || null; }
  configured() { const c = this.config(); return !!(c && c.tokenEndpoint && c.provider); }
  available() { return false; }
  async start() { throw new Error('Live AI partner is coming soon (needs setup) — see docs/AI-PARTNER.md'); }
  async sendText() { throw new Error('Live AI partner not available'); }
}

export const registry = [new ScriptedProvider(), new StubRealtimeProvider()];
export function getProvider(id) {
  const P = { scripted: ScriptedProvider, realtime: StubRealtimeProvider }[id] || ScriptedProvider;
  return new P();
}
