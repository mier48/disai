import { PASSES, SEVERITIES } from "./audit-page.mjs";
import { TITLE_MAX_PX, collapse } from "./text.mjs";

const MAX_BUTTONS = 8;

/** Page text is not trusted: it must not add HTML, code, images or links to the report. */
const escapeMarkdown = (text) =>
  collapse(String(text)).replaceAll("<", "&lt;").replaceAll("`", "'").replaceAll("](", "]\\(");
const tableCell = (text) => escapeMarkdown(text).replaceAll("|", "\\|");
const plural = (count, singular) => `${count} ${singular}${count === 1 ? "" : "s"}`;
const countSeverity = (signals, severity) => signals.filter((signal) => signal.severity === severity).length;

const summarizeSeverities = (signals) =>
  SEVERITIES.map((severity) => `${countSeverity(signals, severity)} ${severity}`).join(", ");

function signalItem({ id, severity, title, subject, count, where, fix, examples }) {
  const about = subject ? ` “${escapeMarkdown(subject)}”` : "";
  const times = count > 1 && !subject ? ` ×${count}` : "";
  const place = where ? ` (${escapeMarkdown(where)})` : "";
  const lines = [`- **${severity}** · ${title}${about}${times}${place} → ${fix} \`${id}\``];
  if (examples.length) lines.push(`  - ${examples.map((text) => `“${escapeMarkdown(text)}”`).join(" · ")}`);
  return lines;
}

function signalLines(signals) {
  return PASSES.flatMap((pass) => {
    const ofPass = signals.filter((signal) => signal.pass === pass);
    return ofPass.length ? ["", `### ${pass}`, "", ...ofPass.flatMap(signalItem)] : [];
  });
}

function pageTable(pages) {
  const rows = pages.map(({ url, error, signals, summary, pendingFacts }) => {
    if (error) return `| ${tableCell(url)} | could not be read: ${tableCell(error)} | | | | |`;
    const counts = SEVERITIES.map((severity) => countSeverity(signals, severity)).join(" | ");
    return `| ${tableCell(url)} | ${counts} | ${pendingFacts.length} | ${summary.wordCount} |`;
  });
  return [
    "",
    "| Page | Critical | Major | Minor | To confirm | Words |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
  ];
}

function summaryLines({ summary, signals }) {
  const { title, titleWidthPx, description, h1, language, wordCount, imageCount, internalLinkCount } =
    summary;
  const show = (text) => escapeMarkdown(text) || "missing";
  const titleSize = title && ` (${title.length} characters, about ${titleWidthPx} of ${TITLE_MAX_PX} px)`;
  const descriptionSize = description && ` (${description.length} characters)`;
  const buttons = [...new Set(summary.buttons)].slice(0, MAX_BUTTONS).join(" · ");
  const content = [
    `${plural(wordCount, "word")}, language \`${escapeMarkdown(language) || "unknown"}\``,
    plural(imageCount, "image"),
    plural(internalLinkCount, "internal link"),
  ];
  return [
    `- Title: ${show(title)}${titleSize}`,
    `- Description: ${show(description)}${descriptionSize}`,
    `- H1: ${show(h1.join(" / "))}`,
    `- Content: ${content.join(", ")}`,
    `- Buttons: ${escapeMarkdown(buttons) || "none"}`,
    `- Structured data: ${escapeMarkdown(summary.schemaTypes.join(", ")) || "none"}`,
    `- Signals: ${summarizeSeverities(signals)}`,
  ];
}

function pendingLines(pendingFacts) {
  if (!pendingFacts.length) return [];
  const facts = pendingFacts.map(
    ({ fact, places, line }) =>
      `- ${escapeMarkdown(fact)} (${escapeMarkdown(places.join(", "))}, line ${line})`,
  );
  return ["", `### Do not publish yet: ${plural(facts.length, "fact")} to confirm`, "", ...facts];
}

function pageSection(page) {
  const heading = ["", `## ${escapeMarkdown(page.url)}`, ""];
  if (page.error) return [...heading, `Could not be read: ${escapeMarkdown(page.error)}`];
  return [
    ...heading,
    ...summaryLines(page),
    ...pendingLines(page.pendingFacts),
    ...signalLines(page.signals),
  ];
}

export function createMarkdownReport({ pages, siteSignals, notes }) {
  const lines = ["# SEO and copy audit"];
  if (pages.length > 1) lines.push(...pageTable(pages));
  if (siteSignals.length) lines.push("", "## Across pages", ...signalLines(siteSignals));
  lines.push(...pages.flatMap(pageSection));
  lines.push(
    "",
    "## What this tool cannot see",
    "",
    "Rankings, search volume, clicks, links from other sites and real speed data. The site's own searches and clicks are in Search Console, search volume in Keyword Planner and speed in PageSpeed Insights. Nothing here is an estimate of them.",
  );
  if (notes.length) lines.push("", ...notes.map((note) => `Note: ${escapeMarkdown(note)}`));
  return lines.join("\n");
}
