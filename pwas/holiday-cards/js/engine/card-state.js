/**
 * Card state & stateless URL parameter serialization.
 * © 2026 Superdooperman
 */

export const VALID_CASTS = ["none", "rooster", "santa", "both"];

export const THEME_DEFAULTS = {
  christmas: {
    name: "Christmas",
    defaultMessage: "May your life always be filled with light, peace, and love!"
  },
  newyear: {
    name: "New Year's",
    defaultMessage: "Wishing you bright skies, bold adventures, and joy all year long!"
  }
};

export function sanitizeText(value, maxLen, fallback = "") {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
  return cleaned || fallback;
}

export function normalizeCast(cast) {
  const c = String(cast || "").toLowerCase().trim();
  return VALID_CASTS.includes(c) ? c : "both";
}

export function normalizeTheme(themeId, validThemeIds = Object.keys(THEME_DEFAULTS)) {
  const t = String(themeId || "").toLowerCase().trim();
  return validThemeIds.includes(t) ? t : validThemeIds[0] || "christmas";
}

export function parseCardParams(search = "", validThemeIds = Object.keys(THEME_DEFAULTS)) {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const theme = normalizeTheme(params.get("t") || params.get("theme"), validThemeIds);
  const from = sanitizeText(params.get("from"), 32, "Mike");
  const defaultMsg = (THEME_DEFAULTS[theme] && THEME_DEFAULTS[theme].defaultMessage) || THEME_DEFAULTS.christmas.defaultMessage;
  const msg = sanitizeText(params.get("msg"), 180, defaultMsg);
  const cast = normalizeCast(params.get("cast") || "both");
  return { theme, from, msg, cast };
}

export function serializeCardParams(state, validThemeIds = Object.keys(THEME_DEFAULTS)) {
  const theme = normalizeTheme(state.theme, validThemeIds);
  const from = sanitizeText(state.from, 32, "Mike");
  const defaultMsg = (THEME_DEFAULTS[theme] && THEME_DEFAULTS[theme].defaultMessage) || THEME_DEFAULTS.christmas.defaultMessage;
  const msg = sanitizeText(state.msg, 180, defaultMsg);
  const cast = normalizeCast(state.cast);

  const params = new URLSearchParams();
  params.set("t", theme);
  params.set("from", from);
  if (msg !== defaultMsg) {
    params.set("msg", msg);
  }
  params.set("cast", cast);
  return "?" + params.toString();
}
