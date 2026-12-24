/**
 * Pluggable Holiday Theme Registry.
 * Add Valentine's, Halloween, Thanksgiving, Birthdays, 4th of July, etc.
 * as single theme files here without touching the engine!
 * © 2026 Superdooperman
 */
import { christmasTheme } from "./christmas.js";
import { newyearTheme } from "./newyear.js";

export const THEMES = {
  christmas: christmasTheme,
  newyear: newyearTheme
};

export const THEME_LIST = Object.values(THEMES);

export function getTheme(id) {
  return THEMES[id] || christmasTheme;
}
