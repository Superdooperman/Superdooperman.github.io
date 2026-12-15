/* TalkSprint runtime configuration. © 2026 Superdooperman
 * This file is plain data and is safe to edit on your server without rebuilding anything.
 *
 * aiPartner — the optional "Live AI partner" (realtime voice). Leave null to keep it disabled
 * ("coming soon (needs setup)"). To enable it later you need your OWN token endpoint, typically a
 * Cloudflare Worker that holds your API key server-side and mints short-lived ephemeral tokens:
 *
 *   window.TALKSPRINT_CONFIG = {
 *     aiPartner: {
 *       provider: "openai",                                   // or "xai"
 *       tokenEndpoint: "https://<your-worker>.workers.dev/session", // POST -> {client_secret, expires_at}
 *       model: "<realtime-model-name>",
 *       voice: "<voice-name>"
 *     }
 *   };
 *
 * NEVER put an API key in this file — everything here is public. See docs/AI-PARTNER.md.
 */
window.TALKSPRINT_CONFIG = { aiPartner: null };
