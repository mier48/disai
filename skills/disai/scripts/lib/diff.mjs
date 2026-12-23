// Pairs the texts of two versions of a page, so a client can read what changed.

import { escapeHtml, lower, words } from "./text.mjs";

const SAME_TEXT_SCORE = 3;
const SAME_KIND_SCORE = 0.3;
const SAME_TAG_BONUS = 0.2;
const MIN_CROSS_KIND_SIMILARITY = 0.6;
const MIN_SHARED_WORDS = 0.35;
// Both comparisons fill a table. Past these sizes they give up detail instead of memory.
const MAX_BLOCK_CELLS = 1_000_000;
const MAX_WORD_CELLS = 4_000_000;

const KINDS = {
  h1: "headline",
  button: "button",
  li: "list",
  dt: "list",
  dd: "list",
  td: "table",
  th: "table",
};
const BODY_KINDS = new Set(["list", "text"]);
export const kindOf = (tag) => KINDS[tag] ?? (/^h[2-6]$/.test(tag) ? "heading" : "text");

/** Share of words two texts have in common, from 0 to 1. */
function wordSimilarity(a, b) {
  if (!a.size || !b.size) return 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const word of small) if (large.has(word)) shared++;
  return (2 * shared) / (a.size + b.size);
}

/** The kind is part of it: a price that stops being the headline is a change. */
const isUnchanged = (before, after) => before.kind === after.kind && before.text === after.text;

/** How well two blocks match. Zero means they must not be shown as the same text. */
function pairScore(before, after) {
  if (before.text === after.text) return SAME_TEXT_SCORE;
  const similarity = wordSimilarity(before.words, after.words);
  // A list item often becomes a paragraph. A button never becomes either.
  const isSameKind =
    before.kind === after.kind || (BODY_KINDS.has(before.kind) && BODY_KINDS.has(after.kind));
  if (!isSameKind) return similarity >= MIN_CROSS_KIND_SIMILARITY ? similarity : 0;
  return SAME_KIND_SCORE + similarity + (before.tag === after.tag ? SAME_TAG_BONUS : 0);
}

/**
 * Aligns two lists in order, with the highest total score. Comparing them whole, and not only
 * between equal texts, keeps each repeated "Buy" button next to its product.
 */
function align(before, after) {
  const columns = after.length + 1;
  const scores = new Float32Array(before.length * after.length);
  const best = new Float32Array((before.length + 1) * columns);
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      const score = Math.fround(pairScore(before[i], after[j])); // as it is stored, to find it again
      scores[i * after.length + j] = score;
      const paired = score ? Math.fround(score + best[(i + 1) * columns + j + 1]) : 0;
      best[i * columns + j] = Math.max(paired, best[(i + 1) * columns + j], best[i * columns + j + 1]);
    }
  }
  const pairs = [];
  let [i, j] = [0, 0];
  while (i < before.length && j < after.length) {
    const score = scores[i * after.length + j];
    const total = best[i * columns + j];
    if (score && total === Math.fround(score + best[(i + 1) * columns + j + 1])) {
      pairs.push([before[i++], after[j++]]);
    } else if (total === best[(i + 1) * columns + j]) pairs.push([before[i++], null]);
    else pairs.push([null, after[j++]]);
  }
  while (i < before.length) pairs.push([before[i++], null]);
  while (j < after.length) pairs.push([null, after[j++]]);
  return pairs;
}

/** For very long pages: drops the texts that are on both sides, as many times as they are. */
function listDifferences(before, after) {
  const keyOf = ({ kind, text }) => `${kind}\n${text}`;
  const withoutThoseIn = (blocks, others) => {
    const available = new Map();
    for (const key of others.map(keyOf)) available.set(key, (available.get(key) ?? 0) + 1);
    return blocks.filter((block) => {
      const left = available.get(keyOf(block)) ?? 0;
      available.set(keyOf(block), left - 1);
      return left <= 0;
    });
  };
  return [
    ...withoutThoseIn(before, after).map((block) => [block, null]),
    ...withoutThoseIn(after, before).map((block) => [null, block]),
  ];
}

const prepare = (block) => ({ ...block, kind: kindOf(block.tag), words: new Set(words(lower(block.text))) });

/**
 * Compares two versions. `changes` holds `[before, after]` pairs of blocks, only for what changed;
 * either side can be null. `isAligned` is false when the pages were too long to pair their texts.
 */
export function diffBlocks(beforeBlocks, afterBlocks) {
  const [before, after] = [beforeBlocks.map(prepare), afterBlocks.map(prepare)];
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && isUnchanged(before[start], after[start])) start++;
  let end = 0;
  while (end < shortest - start && isUnchanged(before.at(-1 - end), after.at(-1 - end))) end++;

  const oldMiddle = before.slice(start, before.length - end);
  const newMiddle = after.slice(start, after.length - end);
  const isAligned = oldMiddle.length * newMiddle.length <= MAX_BLOCK_CELLS;
  const pairs = isAligned ? align(oldMiddle, newMiddle) : listDifferences(oldMiddle, newMiddle);
  return { changes: pairs.filter(([old, fresh]) => !old || !fresh || !isUnchanged(old, fresh)), isAligned };
}

/** Longest common subsequence of words: returns the `[i, j]` pairs that stay the same. */
function commonPairs(a, b) {
  const columns = b.length + 1;
  const lengths = new Uint32Array((a.length + 1) * columns);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i * columns + j] =
        a[i] === b[j]
          ? lengths[(i + 1) * columns + j + 1] + 1
          : Math.max(lengths[(i + 1) * columns + j], lengths[i * columns + j + 1]);
    }
  }
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) pairs.push([i++, j++]);
    else if (lengths[(i + 1) * columns + j] >= lengths[i * columns + j + 1]) i++;
    else j++;
  }
  return pairs;
}

function markWords(list, kept, tag) {
  const marked = list.map((word, i) =>
    kept.has(i) ? escapeHtml(word) : `<${tag}>${escapeHtml(word)}</${tag}>`,
  );
  return marked.join(" ").replaceAll(`</${tag}> <${tag}>`, " ");
}

/**
 * Returns both texts as safe HTML with the changed words marked. When little is shared
 * nothing is marked: a sentence rewritten from scratch reads better clean.
 */
export function highlightChanges(before, after) {
  const [a, b] = [before, after].map((text) => text.split(/\s+/).filter(Boolean));
  const pairs = a.length * b.length <= MAX_WORD_CELLS ? commonPairs(a, b) : [];
  if (!pairs.length || pairs.length / Math.max(a.length, b.length) < MIN_SHARED_WORDS) {
    return [escapeHtml(before), escapeHtml(after)];
  }
  return [
    markWords(a, new Set(pairs.map(([i]) => i)), "del"),
    markWords(b, new Set(pairs.map(([, j]) => j)), "ins"),
  ];
}
