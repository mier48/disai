#!/usr/bin/env node
// Writes a before and after report from two versions of a page.

import { basename } from "node:path";
import { SEVERITIES, auditPage } from "./lib/audit-page.mjs";
import { parseCommand, runCommand } from "./lib/cli.mjs";
import { decodeText } from "./lib/encoding.mjs";
import { UserError } from "./lib/errors.mjs";
import { isSameFile, readBytes, writeOutput } from "./lib/files.mjs";
import { createHtmlReport } from "./lib/html-report.mjs";
import { isWebAddress } from "./lib/urls.mjs";

const USAGE = `usage: node compare.mjs <before.html> <after.html> <report.html> [options]

It compares the HTML of two files. HTTP status, headers and robots.txt are not part of it.

  --url <address>  public address of the page, for the Google preview. Leave it out if unknown
  --brand <name>   name of the site, for the Google preview
  -h, --help       show this help`;

const OPTIONS = { url: { type: "string" }, brand: { type: "string" } };

const auditFile = (path) => auditPage(decodeText(readBytes(path)));

async function main(args) {
  const { values, positionals } = parseCommand(args, OPTIONS, USAGE);
  if (values.help) return console.log(USAGE);
  if (positionals.length !== 3) throw new UserError(USAGE);
  if (values.url && !isWebAddress(values.url)) {
    throw new UserError(`--url needs an address like https://example.com, not “${values.url}”`);
  }

  const [beforePath, afterPath, reportPath] = positionals;
  if ([beforePath, afterPath].some((path) => isSameFile(path, reportPath))) {
    throw new UserError("the report cannot replace one of the pages it compares");
  }
  const [before, after] = [auditFile(beforePath), auditFile(afterPath)];
  const report = createHtmlReport({ before, after, ...values, fallbackName: basename(afterPath) });
  console.log(`saved ${writeOutput(reportPath, report)}`);

  const count = ({ signals }, severity) => signals.filter((signal) => signal.severity === severity).length;
  const changes = SEVERITIES.map(
    (severity) => `${severity} ${count(before, severity)} → ${count(after, severity)}`,
  );
  console.log(`signals: ${changes.join(", ")}; facts to confirm: ${after.pendingFacts.length}`);
}

await runCommand(main);
