/* EdgeTable runtime configuration. © 2026 Superdooperman
 * Plain data, safe to edit on the server without rebuilding anything. Everything here is public.
 *
 * relayUrl  - WebSocket base URL of your own deployed EdgeTable relay (see relay/README.md),
 *             e.g. "wss://edgetable-relay.<your-subdomain>.workers.dev". Empty = no relay.
 * transport - "auto" (relay when relayUrl is set, else local tabs), "local" or "relay".
 * Players can override both in Settings on their own device. */
window.EDGETABLE_CONFIG = {
  relayUrl: "wss://edgetable-relay.mikeazzato.workers.dev",
  transport: "auto"
};
