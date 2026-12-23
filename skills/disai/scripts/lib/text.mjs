// Text helpers shared by the rules and the reports.

export const TITLE_MAX_PX = 600;
export const DESCRIPTION_MAX_CHARS = 155;

const EMOJI = /\p{Extended_Pictographic}/u;
const NOT_EMOJI = /[©®™]/gu;
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f]/g;

export const lower = (text) => text.toLowerCase();

/** Collapses whitespace and drops control characters, so page text is safe to print. */
export const collapse = (text) => text.replace(CONTROL_CHARACTERS, "").replace(/\s+/g, " ").trim();

export const words = (text) => text.match(/[\p{L}\p{N}]+(?:['’·-][\p{L}\p{N}]+)*/gu) ?? [];

export const truncate = (text, length = 90) =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

export const countMatches = (text, pattern) => (text.match(pattern) ?? []).length;

export const hasEmoji = (text) => EMOJI.test(text.replace(NOT_EMOJI, ""));

export const removeAccents = (text) => text.normalize("NFD").replace(/\p{M}/gu, "");

/** Rough singular form without accents, enough to notice "bici" and "bicis" in one title. */
export const stem = (word) => removeAccents(lower(word)).replace(/(?:es|s)$/, "");

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);

// Advance widths of Arial, in thousandths of an em. Desktop results use Arial at 20 px.
const ARIAL_WIDTHS = {
  191: "'",
  222: "ijl",
  260: "|",
  278: " !,./:;I[]\\tf",
  333: "()-r`",
  355: '"',
  389: "*",
  500: "ckJsvxyz",
  584: "+<=>~",
  611: "FTZ",
  667: "&ABEKPSVXY",
  722: "CDHNRUw",
  778: "GOQ",
  833: "Mm",
  889: "%",
  944: "W",
  1000: "—…",
  1015: "@",
};
const DEFAULT_WIDTH = 556;
const EMOJI_WIDTH = 1200;
const RESULT_FONT_PX = 20;
const WIDTH_BY_CHARACTER = new Map(
  Object.entries(ARIAL_WIDTHS).flatMap(([width, characters]) =>
    [...characters].map((character) => [character, Number(width)]),
  ),
);

const unitsOf = (character) =>
  WIDTH_BY_CHARACTER.get(character) ?? (EMOJI.test(character) ? EMOJI_WIDTH : DEFAULT_WIDTH);
const toPixels = (units) => (units * RESULT_FONT_PX) / 1000;

/** Approximate width of a title in a desktop search result. */
export function pixelWidth(text) {
  let units = 0;
  for (const character of removeAccents(text)) units += unitsOf(character);
  return Math.round(toPixels(units));
}

/** The start of a text that fits in a width. */
export function cutToPixels(text, maxPx) {
  let units = 0;
  let end = 0;
  for (const character of text) {
    for (const part of removeAccents(character)) units += unitsOf(part);
    if (toPixels(units) > maxPx) break;
    end += character.length;
  }
  return text.slice(0, end);
}
