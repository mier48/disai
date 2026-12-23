// What only shows when pages are compared: repeated titles, two pages for the same
// search and pages nobody links to.

import { createSignal } from "./audit-page.mjs";
import { collapse, lower, truncate, words } from "./text.mjs";
import { isWebAddress, normalizePath, resolveUrl } from "./urls.mjs";

const SHINGLE_WORDS = 5;
const MIN_SHINGLES = 60;
const NEAR_DUPLICATE = 0.6;
const MIN_PAGES_FOR_ORPHANS = 3;

/** One spelling per address: without the fragment or the final slash, and with the same encoding. */
function keyOf(url) {
  const address = isWebAddress(url) ? resolveUrl(url) : null;
  if (!address) return url;
  return `${address.origin}${normalizePath(address.pathname).replace(/\/$/, "")}${address.search}`;
}

/** Two addresses that redirect to the same page are one page. */
function mergeAliases(audits) {
  const pages = [...new Map(audits.map((page) => [page.url.split("#")[0], page])).values()];
  const aliases = new Map();
  for (const { requestedUrl, redirects = [], url } of audits) {
    for (const address of [requestedUrl, ...redirects.map((hop) => hop.url)]) {
      if (address) aliases.set(keyOf(address), keyOf(url));
    }
  }
  return { pages, aliases };
}

/** The pages that share a value, with that value as its first page writes it. */
function groupBy(pages, valueOf) {
  const groups = new Map();
  for (const page of pages) {
    const value = collapse(valueOf(page.summary) ?? "");
    if (!value) continue;
    const group = groups.get(lower(value)) ?? { subject: truncate(value, 60), urls: [] };
    group.urls.push(page.url);
    groups.set(lower(value), group);
  }
  return [...groups.values()].filter(({ urls }) => urls.length > 1);
}

/** Every run of five words, to measure how much text two pages share. */
function shinglesOf({ summary }) {
  const body = summary.blocks.filter(({ region }) => region !== "nav" && region !== "footer");
  const list = words(lower(body.map(({ text }) => text).join(" ")));
  const shingles = new Set();
  for (let i = 0; i + SHINGLE_WORDS <= list.length; i++) {
    shingles.add(list.slice(i, i + SHINGLE_WORDS).join(" "));
  }
  return shingles;
}

function similarity(a, b) {
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const shingle of small) if (large.has(shingle)) shared++;
  return shared / (a.size + b.size - shared);
}

function findNearDuplicates(pages) {
  const prints = pages.map((page) => ({ url: page.url, shingles: shinglesOf(page) }));
  const comparable = prints.filter(({ shingles }) => shingles.size >= MIN_SHINGLES);
  return comparable.flatMap((page, i) =>
    comparable
      .slice(i + 1)
      .map((other) => ({ urls: [page.url, other.url], share: similarity(page.shingles, other.shingles) }))
      .filter(({ share }) => share > NEAR_DUPLICATE),
  );
}

function findOrphans(pages, aliases) {
  const linked = new Set();
  for (const page of pages) {
    for (const link of page.summary.internalLinks) {
      const target = aliases.get(keyOf(link)) ?? keyOf(link);
      if (target !== keyOf(page.url)) linked.add(target);
    }
  }
  const isInnerPage = ({ url }) => isWebAddress(url) && new URL(url).pathname !== "/";
  return pages.filter((page) => isInnerPage(page) && !linked.has(keyOf(page.url)));
}

export function auditSite(audits) {
  const { pages, aliases } = mergeAliases(audits);
  const signals = [];
  const report = (pass, id, severity, { title, subject, fix, urls }) =>
    signals.push({
      ...createSignal(pass, id, severity, { title, fix, where: "several pages", examples: urls }),
      ...(subject && { subject }),
      count: urls.length,
    });

  for (const { subject, urls } of groupBy(pages, (summary) => summary.title)) {
    const title = `${urls.length} pages share the title`;
    const fix = "Give each page its own title";
    report("Search result", "duplicate-title", "major", { title, subject, fix, urls });
  }
  for (const { subject, urls } of groupBy(pages, (summary) => summary.description)) {
    const title = `${urls.length} pages share the description`;
    const fix = "Give each page its own description";
    report("Search result", "duplicate-description", "minor", { title, subject, fix, urls });
  }
  for (const { subject, urls } of groupBy(pages, (summary) => summary.h1[0])) {
    const title = `${urls.length} pages share the H1`;
    const fix =
      "If they answer the same search, join them with a 301. If not, let each headline say how it differs";
    report("Intent", "duplicate-h1", "major", { title, subject, fix, urls });
  }
  for (const { share, urls } of findNearDuplicates(pages)) {
    const title = `Two pages are ${Math.round(share * 100)}% alike, comparing runs of five words`;
    const fix =
      "Join them, or give each one content the other lacks. Pages that only change the city risk being treated as doorway pages";
    report("Intent", "near-duplicate", "major", { title, fix, urls });
  }
  const orphans = pages.length >= MIN_PAGES_FOR_ORPHANS ? findOrphans(pages, aliases) : [];
  if (orphans.length) {
    const title = "Pages that none of the other audited pages link to";
    const fix = "Link them from the related page, inside the text";
    report("Links", "orphan-page", "major", { title, fix, urls: orphans.map(({ url }) => url) });
  }
  return signals;
}
