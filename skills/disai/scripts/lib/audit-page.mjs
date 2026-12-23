// Runs every rule on one page. Pure: it takes HTML and returns data.

import { PENDING_MARK } from "./lexicon.mjs";
import { createContext, nameOf } from "./rules/context.mjs";
import { checkCopy } from "./rules/copy.mjs";
import { checkIndexing, robotsDirectives } from "./rules/indexing.mjs";
import { checkIntent } from "./rules/intent.mjs";
import { checkLinks } from "./rules/links.mjs";
import { checkMedia } from "./rules/media.mjs";
import { checkProof } from "./rules/proof.mjs";
import { checkSearchResult } from "./rules/search-result.mjs";
import { checkStructure } from "./rules/structure.mjs";
import { checkStructuredData } from "./rules/structured-data.mjs";
import { collapse, pixelWidth, truncate } from "./text.mjs";

/** The passes of the skill, in the order it works through them. */
const RULES_BY_PASS = new Map([
  ["Indexing", checkIndexing],
  ["Intent", checkIntent],
  ["Structure", checkStructure],
  ["Copy", checkCopy],
  ["Proof", checkProof],
  ["Search result", checkSearchResult],
  ["Links", checkLinks],
  ["Images and speed", checkMedia],
  ["Structured data", checkStructuredData],
]);

export const PASSES = [...RULES_BY_PASS.keys()];
export const SEVERITIES = ["critical", "major", "minor"];

const MAX_EXAMPLES = 5;
const MAX_LINES = 6;

const unique = (items) => [...new Set(items)];

function describeLines(items) {
  const lines = unique(items.map(({ line }) => line)).sort((a, b) => a - b);
  if (!lines.length) return "";
  const shown = lines.slice(0, MAX_LINES).join(", ");
  return `line ${shown}${lines.length > MAX_LINES ? "…" : ""}`;
}

/**
 * @typedef {object} Signal
 * @property {string} id
 * @property {string} pass One of PASSES.
 * @property {"critical" | "major" | "minor"} severity
 * @property {string} title What is wrong.
 * @property {string} [subject] The text of the page it is about, when the title needs one.
 * @property {string} fix What to do about it.
 * @property {number} count
 * @property {string} where Lines or part of the page.
 * @property {string[]} examples
 */

/** @returns {Signal} */
export function createSignal(pass, id, severity, { title, fix, at = [], where = "", examples = [] }) {
  return {
    id,
    pass,
    severity,
    title,
    fix,
    count: Math.max(1, at.length),
    where: where || describeLines(at),
    examples: unique(examples.map((example) => truncate(collapse(example)))).slice(0, MAX_EXAMPLES),
  };
}

export const bySeverity = (a, b) =>
  PASSES.indexOf(a.pass) - PASSES.indexOf(b.pass) ||
  SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity);

/** Joins equal signals, like ten questions in the markup that are not on the page. */
function mergeRepeated(signals) {
  const merged = new Map();
  for (const signal of signals) {
    const key = `${signal.id}|${signal.title}`;
    const previous = merged.get(key);
    if (!previous) merged.set(key, signal);
    else {
      previous.count += signal.count;
      previous.examples = unique([...previous.examples, ...signal.examples]).slice(0, MAX_EXAMPLES);
    }
  }
  return [...merged.values()];
}

const PLACE_NAMES = { h1: "headline", li: "list", dd: "list", td: "table", th: "table", button: "button" };
const placeOf = (tag) => PLACE_NAMES[tag] ?? (/^h[2-6]$/.test(tag) ? "heading" : "text");

/** The facts marked as missing, with the places where they are needed. */
export function findPendingFacts({ page, titleItem }) {
  const sources = [
    { ...titleItem, place: "title" },
    ...page.blocks.map(({ tag, text, line }) => ({ text, line, place: placeOf(tag) })),
    ...page.attributes.map(({ tag, name, text, line }) => ({ text, line, place: `${tag} ${name}` })),
    ...page.jsonLd.map(({ text, line }) => ({ text, line, place: "JSON-LD" })),
  ];
  const facts = new Map();
  for (const { text, line, place } of sources) {
    for (const [mark] of text.matchAll(PENDING_MARK)) {
      const fact = collapse(mark.slice(1, -1).replace(/^(?:PENDING|PENDIENTE)\s*:?/, "")) || "unnamed fact";
      const known = facts.get(fact) ?? { fact, places: [], line };
      if (!known.places.includes(place)) known.places.push(place);
      facts.set(fact, known);
    }
  }
  return [...facts.values()];
}

function summarize(context) {
  const { page, title, description, h1s, images, buttons, internalAnchors } = context;
  return {
    title,
    titleWidthPx: pixelWidth(title),
    description,
    h1: h1s.map(nameOf),
    language: context.language,
    wordCount: context.wordCount,
    robots: robotsDirectives(context).all,
    canonical: context.canonicalUrl?.href ?? context.canonicalHref,
    schemaTypes: context.structuredData.types,
    imageCount: images.length,
    internalLinkCount: internalAnchors.length,
    headings: page.headings.map(({ level, text, line }) => ({ level, text, line })),
    buttons: buttons.map(nameOf).filter(Boolean),
    internalLinks: unique(internalAnchors.map(({ target }) => target.href.split("#")[0])),
    blocks: page.blocks.map(({ tag, text, line, region }) => ({ tag, text, line, region })),
  };
}

/**
 * Audits a page.
 *
 * @param {string} html
 * @param {object} [response] What the server said: url, status, headers, redirects and blockedBy.
 */
export function auditPage(html, response) {
  const context = createContext(html, response);
  const signals = [];
  for (const [pass, check] of RULES_BY_PASS) {
    check(context, (id, severity, details) => signals.push(createSignal(pass, id, severity, details)));
  }
  return {
    url: context.response.url,
    status: context.isRemote ? context.response.status : null,
    summary: summarize(context),
    signals: mergeRepeated(signals.sort(bySeverity)),
    pendingFacts: findPendingFacts(context),
  };
}
