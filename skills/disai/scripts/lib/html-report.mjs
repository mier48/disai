// The before and after report: one HTML file that opens offline and can be sent to a client.

import { readFileSync } from "node:fs";
import { PASSES } from "./audit-page.mjs";
import { diffBlocks, highlightChanges, kindOf } from "./diff.mjs";
import { DESCRIPTION_MAX_CHARS, TITLE_MAX_PX, cutToPixels, escapeHtml, pixelWidth } from "./text.mjs";
import { isWebAddress, resolveUrl, safeDecodeUri } from "./urls.mjs";

const STYLES = readFileSync(new URL("./html-report.css", import.meta.url), "utf8");
const KIND_LABELS = {
  headline: "Headline",
  heading: "Heading",
  button: "Button",
  list: "List",
  table: "Table",
  text: "Text",
};

const muted = (text) => `<span class="muted">${text}</span>`;
const dropLastWord = (text) => text.replace(/\s+\S*$/, "");

const cutToWidth = (text, maxPx) =>
  pixelWidth(text) <= maxPx ? text : `${dropLastWord(cutToPixels(text, maxPx - pixelWidth(" …")))} …`;

const cutToLength = (text, max) => (text.length <= max ? text : `${dropLastWord(text.slice(0, max))} …`);

/** The first usable address: the one given, or a canonical that is complete. */
function findAddress(candidates) {
  const usable = candidates.find(
    (address) => isWebAddress(address) && !address.includes("[") && resolveUrl(address),
  );
  return usable ? new URL(usable) : null;
}

function resultPreview({ title, description }, address, brand) {
  const breadcrumb = address
    ? [address.host, ...address.pathname.split("/").filter(Boolean).map(safeDecodeUri)].join(" › ")
    : "Domain to be confirmed";
  const siteName = brand || address?.host.replace(/^www\./, "") || "This page";
  const shownTitle = title
    ? escapeHtml(cutToWidth(title, TITLE_MAX_PX))
    : muted("No title: Google picks one");
  const shownDescription = description
    ? escapeHtml(cutToLength(description, DESCRIPTION_MAX_CHARS))
    : muted("No description: Google takes a piece of the page");
  return `<div class="result">
        <div class="site">${escapeHtml(siteName)}<span>${escapeHtml(breadcrumb)}</span></div>
        <div class="result-title">${shownTitle}</div>
        <p>${shownDescription}</p>
      </div>`;
}

function signalTable(before, after) {
  const countIn = (audit, pass) => audit.signals.filter((signal) => signal.pass === pass).length;
  const rows = PASSES.filter((pass) => countIn(before, pass) || countIn(after, pass)).map(
    (pass) =>
      `<tr><th scope="row">${pass}</th><td>${countIn(before, pass)}</td><td>${countIn(after, pass)}</td></tr>`,
  );
  return `<table class="signals">
      <thead><tr><th>Pass</th><th>Before</th><th>After</th></tr></thead>
      <tbody>${rows.join("")}</tbody>
      <tfoot><tr><th scope="row">Total</th><td>${before.signals.length}</td><td>${after.signals.length}</td></tr></tfoot>
    </table>`;
}

function changeRow([before, after]) {
  const [left, right] = highlightChanges(before?.text ?? "", after?.text ?? "");
  const labels = [before, after].filter(Boolean).map(({ tag }) => KIND_LABELS[kindOf(tag)]);
  return `<tr><th scope="row">${[...new Set(labels)].join(" → ")}</th><td data-column="Before">${left || muted("Added")}</td><td data-column="After">${right || muted("Removed")}</td></tr>`;
}

const SIGNALS_NOTE =
  '<p class="muted note">Counted in the HTML of each version. HTTP status, headers and robots.txt are not part of this comparison.</p>';

function changedCopy(before, after, language) {
  const { changes, isAligned } = diffBlocks(before.summary.blocks, after.summary.blocks);
  const note = isAligned
    ? ""
    : '<p class="muted">These pages are too long to pair their texts: what was removed and what was added are listed apart, and changes of order are not shown.</p>';
  if (!changes.length) return `${note}<p class="muted">No changes in the compared text.</p>`;
  return `${note}<table class="changes"><thead><tr><th></th><th>Before</th><th>After</th></tr></thead><tbody lang="${language}">
${changes.map(changeRow).join("\n")}
</tbody></table>`;
}

const section = (heading, content) => `\n    <h2>${heading}</h2>\n    ${content}\n`;
const list = (items) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

export function createHtmlReport({ before, after, url = "", brand = "", fallbackName }) {
  const address = findAddress([url, after.summary.canonical, before.summary.canonical]);
  const name = escapeHtml(after.summary.h1[0] || after.summary.title || fallbackName);
  const facts = after.pendingFacts.map(
    ({ fact, places }) => `${escapeHtml(fact)} ${muted(escapeHtml(places.join(", ")))}`,
  );
  const open = after.signals
    .filter(({ severity }) => severity !== "minor")
    .map(({ title, fix }) => `${escapeHtml(title)}. ${muted(escapeHtml(fix))}`);
  const language = escapeHtml(after.summary.language);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Before and after: ${name}</title>
<style>
${STYLES}</style>
</head>
<body>
  <main>
    <h1 lang="${language}">${name}</h1>
    <p class="muted">Before and after the SEO and copy review${address ? `, ${escapeHtml(address.href)}` : ""}</p>
${section(
  "How it looks on Google",
  `<div class="columns" lang="${language}">
      <div><h3 lang="en">Before</h3>${resultPreview(before.summary, address, brand)}</div>
      <div><h3 lang="en">After</h3>${resultPreview(after.summary, address, brand)}</div>
    </div>
    <p class="muted note">Simulated search result. Google may choose another title or snippet depending on the search.</p>`,
)}${facts.length ? section("To confirm before publishing", list(facts)) : ""}${section("Signals found", `${signalTable(before, after)}${SIGNALS_NOTE}`)}${open.length ? section("Still open", list(open)) : ""}${section(
    "Copy that changed",
    changedCopy(before, after, language),
  )}  </main>
</body>
</html>
`;
}
