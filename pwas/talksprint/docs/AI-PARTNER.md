# Live AI partner — design notes (coming soon, needs setup)

TalkSprint's role-plays run offline through a `ScriptedProvider`. The same `ConversationProvider`
interface (see `js/conversation-provider.js`) is ready for a **live voice partner** that improvises inside
a scenario using each scenario's `aiPrompt`, goal and key sentences.

Until it is configured the Practice screen shows **"Live AI partner — coming soon (needs setup)"**.

## Why a token server?

Realtime voice APIs (OpenAI Realtime, xAI voice) need an API key. **A key must never ship in a static
site** — anyone could copy it. Instead, a tiny server you control holds the key and mints
**short-lived ephemeral tokens** (≈1 minute to start a session). The browser only ever sees those.

## Configuration slot

`config.js`:

```js
window.TALKSPRINT_CONFIG = {
  aiPartner: {
    provider: "openai",                                    // or "xai"
    tokenEndpoint: "https://<your-worker>.workers.dev/session",
    model: "<realtime-model>",
    voice: "<voice>"
  }
};
```

## Worker contract

```
POST {tokenEndpoint}
Content-Type: application/json
{ "scenarioId": "d03a", "lang": "ko", "voice": "<voice>" }

200 OK
{ "client_secret": "<ephemeral token>", "expires_at": 1767225600 }
```

- `client_secret` — ephemeral token for the realtime session (never your API key)
- `expires_at` — unix seconds; the app requests a new one per session
- Return `429` when your own rate limits/budget are hit; the app will fall back to the scripted partner.

## Cloudflare Worker sketch (no keys in code)

```js
// Store the key as a secret:  wrangler secret put PROVIDER_API_KEY
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN, "Access-Control-Allow-Headers": "content-type" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || origin !== env.ALLOWED_ORIGIN) return new Response("forbidden", { status: 403 });
    // optional: simple per-IP budget via KV / Durable Object here
    const body = await req.json().catch(() => ({}));
    const r = await fetch(env.PROVIDER_SESSION_URL, {              // the provider's "create ephemeral session" endpoint
      method: "POST",
      headers: { Authorization: `Bearer ${env.PROVIDER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: env.MODEL, voice: body.voice || env.VOICE })
    });
    if (!r.ok) return new Response("upstream error", { status: 502, headers: cors });
    const j = await r.json();
    return Response.json({ client_secret: j.client_secret?.value ?? j.client_secret, expires_at: j.client_secret?.expires_at ?? j.expires_at }, { headers: cors });
  }
};
```

Lock it down: restrict `ALLOWED_ORIGIN`, add a daily budget, and keep logs off for voice content.

## Costs (approximate)

Realtime speech-to-speech is billed per audio minute. Expect very roughly **5–15 cents per minute of
conversation** depending on provider, model and how much the AI talks. A daily 5-minute chat ≈ $0.25–0.75/day.
Check current pricing before enabling.

## What the provider will do

1. `start({scenario, speaker, lang})` — fetch token, open WebRTC/WebSocket session, send a system prompt built
   from `scenario.aiPrompt`, `goal`, `successCriteria`, the learner's level and register (해요체), and a request
   to stay short, slow and in-scenario.
2. `sendText(text)` — for typed input; voice flows directly over the realtime channel.
3. Transcripts are matched against `keySentenceIds` so successful turns still feed the FSRS deck.
4. `stop()` — close the session.

© 2026 Superdooperman
