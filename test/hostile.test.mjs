// The tool reads pages nobody has checked. None of them may block it: every case here takes
// minutes, or never ends, when a rule reads the same text again and again.

import assert from "node:assert/strict";
import { test } from "node:test";
import { auditPage } from "../skills/disai/scripts/lib/audit-page.mjs";
import { createHtmlReport } from "../skills/disai/scripts/lib/html-report.mjs";
import { findBlockingRule } from "../skills/disai/scripts/lib/robots.mjs";
import { readSitemap } from "../skills/disai/scripts/lib/targets.mjs";

const SIZE = 150_000;
const MAX_MS = 5_000;
const fill = (piece) => piece.repeat(Math.ceil(SIZE / piece.length));

function assertFast(name, action) {
  const start = performance.now();
  action();
  const elapsed = performance.now() - start;
  assert.ok(elapsed < MAX_MS, `${name} took ${Math.round(elapsed)} ms`);
}

const TAGS = [
  "<p>",
  "<a '",
  '<a b=">" ',
  "<div>",
  "<a>x",
  "<!--",
  "&#",
  "<li>",
  "<ul><li>",
  "<h1><div>x",
  "<b>x",
  "<table><tr><td>",
];
test("repeated tags", () => {
  for (const tag of TAGS) assertFast(tag, () => auditPage(fill(tag)));
  assertFast("images in a link", () => auditPage(`<a href="/">${fill('<img alt="a b">')}</a>`));
});

const TEXTS = [
  "1",
  "1.",
  ".",
  "!",
  "a",
  "A",
  "a, ",
  "Abc ",
  " ",
  "[",
  "[PENDING ",
  "[tu ",
  "{{ ",
  "a? ",
  "¡",
  "más de 1",
  "el mejor ",
  "no somos solo ",
  "it's not just ",
  "a-",
  "🔧",
  "&amp",
  "/",
  "a b. ",
];
for (const lang of ["es", "en"]) {
  test(`repeated text in every place of a page in ${lang}`, () => {
    for (const piece of TEXTS) {
      const text = fill(piece);
      assertFast(`paragraph of “${piece}”`, () => auditPage(`<html lang="${lang}"><p>${text}</p>`));
      assertFast(`head of “${piece}”`, () =>
        auditPage(
          `<html lang="${lang}"><title>${text}</title><meta name="description" content="${text}"><h1>${text}</h1><img src="${text}" alt="${text}"><a class="btn" href="${text}">${text}</a>`,
        ),
      );
    }
  });
}

test("structured data", () => {
  const block = (json) => `<script type="application/ld+json">${json}</script>`;
  assertFast("commas", () => auditPage(block(`{"a":[${fill("1,")}`)));
  assertFast("escaped quotes", () => auditPage(block(`{"a":"${fill('\\"')}`)));
  assertFast("ratings", () =>
    auditPage(
      `<p>${fill("4 ")}</p>${block(`[${Array(3000).fill('{"@type":"AggregateRating","ratingValue":4.9}')}]`)}`,
    ),
  );
});

test("robots.txt and sitemaps", () => {
  const url = `https://a.es/${"a".repeat(5_000)}`;
  assertFast("wildcards", () => findBlockingRule(`User-agent: *\nDisallow: /${"*a".repeat(2_000)}b`, url));
  for (const piece of ["<loc>", "<loc> ", "<!--", " ", "<loc><![CDATA["])
    assertFast(piece, () => readSitemap(fill(piece)));
});

/** Doubling the page must about double the time. Quadratic work would multiply it by four. */
function assertLinear(name, build, size) {
  const measure = (length) => {
    const html = build(length);
    const times = Array.from({ length: 3 }, () => {
      const start = performance.now();
      auditPage(html);
      return performance.now() - start;
    });
    return Math.min(...times);
  };
  measure(size); // warms up the engine
  const [single, double] = [measure(size), measure(size * 2)];
  assert.ok(double < single * 3.2 + 20, `${name}: ${Math.round(single)} ms, then ${Math.round(double)} ms`);
}

test("the time grows with the page, not with its square", () => {
  const sentence = "<p>One two three four five six seven eight nine ten eleven twelve.</p>";
  assertLinear("repeated paragraphs", (n) => sentence.repeat(n), 10_000);
  assertLinear(
    "items far from their list",
    (n) => `<li><ul>${"<div>".repeat(n)}${"<li>x</li>".repeat(n)}`,
    5_000,
  );
  assertLinear("text far from its block", (n) => `<p>${"<b>".repeat(n)}${"<div>a</div>b".repeat(n)}`, 5_000);
});

test("a long base address is not repeated in every link", () => {
  const links = Array.from({ length: 10_000 }, (_, i) => `<a href="p${i}">Página ${i}</a>`).join("");
  const { summary } = auditPage(`<base href="/${"a".repeat(100_000)}/">${links}`, { url: "https://a.es/" });
  assert.equal(summary.internalLinks.length, 10_000);
  assert.ok(summary.internalLinks.join("").length < 1_000_000);
});

test("the report of a page with an endless title", () => {
  const audit = auditPage(`<title>${"a".repeat(SIZE)}</title><h1>${"2019 ".repeat(200_000)}</h1>`);
  assertFast("report", () => createHtmlReport({ before: audit, after: audit, fallbackName: "a.html" }));
});
