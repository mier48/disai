#!/usr/bin/env node
// Audits the SEO and copy of a page, a folder or a sitemap.

import { auditSite } from "./lib/audit-site.mjs";
import { openBrowser } from "./lib/browser.mjs";
import { checkInternalLinks } from "./lib/check-links.mjs";
import { parseCommand, runCommand } from "./lib/cli.mjs";
import { mapWithLimit } from "./lib/concurrency.mjs";
import { UserError } from "./lib/errors.mjs";
import { isSameFile, writeOutput } from "./lib/files.mjs";
import { createRobotsReader, loadAndAudit } from "./lib/load-page.mjs";
import { createMarkdownReport } from "./lib/markdown-report.mjs";
import { collectTargets } from "./lib/targets.mjs";
import { isWebAddress } from "./lib/urls.mjs";

const USAGE = `usage: node audit.mjs <url | file.html | folder | sitemap.xml> [more…] [options]

  --json <file>    write the full result as JSON
  --save <file>    save the HTML of the page to work on a copy (one page only, never overwrites)
  --render         audit the page after JavaScript runs, in Chromium (needs Playwright; trusted sites only)
  --check-links    check up to 100 internal links
  --max <n>        maximum pages per folder or sitemap, 25 by default
  -h, --help       show this help`;

const OPTIONS = {
  json: { type: "string" },
  save: { type: "string" },
  render: { type: "boolean", default: false },
  "check-links": { type: "boolean", default: false },
  max: { type: "string", default: "25" },
};
const CONCURRENCY = 5;
const BROWSER_CONCURRENCY = 3;

function readMax(value) {
  const max = Number(value);
  if (!Number.isInteger(max) || max < 1)
    throw new UserError(`--max must be a whole number above 0, not “${value}”`);
  return max;
}

/** The JSON must not replace an input of the audit, nor the copy that --save writes. */
function checkJsonPath({ json, save }, inputs) {
  if (!json) return;
  const taken = [...inputs, save].filter((path) => path && !isWebAddress(path));
  if (taken.some((path) => isSameFile(path, json))) {
    throw new UserError(`--json cannot write over ${json}: it is part of this audit`);
  }
}

/** The bytes of the page are only for --save. */
function withoutSource(audit) {
  const page = { ...audit };
  delete page.source;
  return page;
}

async function auditTargets(targets, useBrowser) {
  const browser = useBrowser ? await openBrowser() : null;
  const robotsFor = createRobotsReader();
  try {
    const limit = browser ? BROWSER_CONCURRENCY : CONCURRENCY;
    return await mapWithLimit(targets, limit, (target) => loadAndAudit(target, { browser, robotsFor }));
  } finally {
    await browser?.close();
  }
}

async function main(args) {
  const { values, positionals } = parseCommand(args, OPTIONS, USAGE);
  if (values.help) return console.log(USAGE);
  if (!positionals.length) throw new UserError(USAGE);

  const { targets, notes } = await collectTargets(positionals, readMax(values.max));
  if (values.save && targets.length > 1) throw new UserError("--save only works with one page");
  const inputs = [...positionals, ...targets];
  checkJsonPath(values, inputs);

  const audits = await auditTargets(targets, values.render);
  if (values.save && !audits[0].error) writeOutput(values.save, audits[0].source, { overwrite: false });

  const pages = audits.map(withoutSource);
  const readable = pages.filter((page) => !page.error);
  const working = readable.filter(({ status }) => !(status >= 400)); // an error page has no content to compare
  const siteSignals = auditSite(working);
  if (values["check-links"]) {
    const { signals, checked, total } = await checkInternalLinks(working);
    siteSignals.push(...signals);
    notes.push(`${checked} of ${total} internal links checked`);
  }
  if (values.json) {
    checkJsonPath(values, inputs); // again: now the saved copy exists
    const result = { auditedAt: new Date().toISOString(), pages, siteSignals, notes };
    writeOutput(values.json, `${JSON.stringify(result, null, 2)}\n`);
  }
  console.log(createMarkdownReport({ pages, siteSignals, notes }));
  if (!readable.length) process.exitCode = 1;
}

await runCommand(main);
