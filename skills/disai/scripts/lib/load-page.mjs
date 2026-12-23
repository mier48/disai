// Reads a page from disk or the web and audits it.

import { relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { auditPage, createSignal } from "./audit-page.mjs";
import { renderPage } from "./browser.mjs";
import { decodeText, encodeText } from "./encoding.mjs";
import { describeError } from "./errors.mjs";
import { readBytes } from "./files.mjs";
import { fetchPage } from "./network.mjs";
import { MAX_ROBOTS_BYTES, findBlockingRule } from "./robots.mjs";
import { isWebAddress } from "./urls.mjs";

const POSSIBLE_BOT_WALL = new Set([401, 403, 429, 503]);
const MIN_RENDERED_WORDS = 60;
const SCRIPT_DEPENDENT_SHARE = 0.5;
// Google may stop at these in the original HTML and never see that a script removes them.
const DECIDED_BEFORE_RENDERING = new Set(["noindex", "nosnippet"]);

async function readRobots(origin) {
  try {
    const { status, bytes } = await fetchPage(`${origin}/robots.txt`);
    if (status === 429 || status >= 500) return { text: "", error: `it returns HTTP ${status}` };
    return { text: status === 200 ? bytes.toString("utf8", 0, MAX_ROBOTS_BYTES) : "", error: null };
  } catch (error) {
    return { text: "", error: describeError(error) };
  }
}

/** Reads each robots.txt once. A missing one blocks nothing; a failing one is reported. */
export function createRobotsReader() {
  const cache = new Map();
  return (url) => {
    const { origin } = new URL(url);
    if (!cache.has(origin)) cache.set(origin, readRobots(origin));
    return cache.get(origin);
  };
}

function scriptDependencySignal(rawWords, renderedWords) {
  return createSignal("Indexing", "js-dependent", "major", {
    title: "More than half of the text depends on JavaScript",
    fix: "Include the main content in the HTML the server sends. Google can run JavaScript, with a delay that varies, and some other robots cannot",
    where: "body",
    examples: [`${rawWords} words without JavaScript, ${renderedWords} with it`],
  });
}

/**
 * Joins the audit of the original HTML with the one of the rendered page. The original counts too:
 * Google may read a `noindex` there and never run the script that removes it.
 */
function mergeAudits(raw, rendered) {
  const found = new Set(rendered.signals.map(({ id }) => id));
  const removed = raw.signals
    .filter(({ id }) => DECIDED_BEFORE_RENDERING.has(id) && !found.has(id))
    .map((signal) => ({ ...signal, where: `${signal.where}, before JavaScript removes it` }));
  const [before, after] = [raw.summary.wordCount, rendered.summary.wordCount];
  const dependsOnScripts = after > MIN_RENDERED_WORDS && before < after * SCRIPT_DEPENDENT_SHARE;
  const extra = dependsOnScripts ? [...removed, scriptDependencySignal(before, after)] : removed;
  const robots = removed.length ? raw.summary.robots : rendered.summary.robots;
  return {
    ...rendered,
    summary: { ...rendered.summary, robots },
    signals: [...extra, ...rendered.signals],
  };
}

async function auditFile(path, browser) {
  const bytes = readBytes(path);
  const url = relative(process.cwd(), resolve(path)) || path;
  const raw = auditPage(decodeText(bytes));
  if (!browser) return { source: bytes, ...raw, url };
  const { html } = await renderPage(browser, pathToFileURL(resolve(path)).href);
  return { source: encodeText(html), ...mergeAudits(raw, auditPage(html)), url };
}

/** Adds what robots.txt says about the page to what the server answered. */
async function withRobots(response, robotsFor) {
  const { text, error } = await robotsFor(response.url);
  return { ...response, blockedBy: findBlockingRule(text, response.url), robotsError: error };
}

async function auditAddress(address, { browser, robotsFor }) {
  const page = await fetchPage(address);
  if (POSSIBLE_BOT_WALL.has(page.status)) {
    throw new Error(
      `returns HTTP ${page.status}. It may be blocking robots rather than failing: open the page in a browser, save the HTML and audit that file`,
    );
  }
  const contentType = page.headers["content-type"] ?? "html";
  if (page.status < 400 && !/html/i.test(contentType)) {
    throw new Error(`it is not an HTML page, it is ${contentType}`);
  }
  const response = await withRobots(page, robotsFor);
  const raw = auditPage(page.text, response);
  if (!browser) {
    // Once saved, the headers are gone: a charset that was only there has to go into the file.
    const isReadableAlone = decodeText(page.bytes) === page.text;
    return {
      source: isReadableAlone ? page.bytes : encodeText(page.text),
      redirects: page.redirects,
      ...raw,
    };
  }
  const { html, url, status = page.status, headers } = await renderPage(browser, page.url);
  const shown = { url: isWebAddress(url) ? url : page.url, status, headers, redirects: page.redirects };
  const rendered = auditPage(html, await withRobots(shown, robotsFor));
  return { source: encodeText(html), redirects: page.redirects, ...mergeAudits(raw, rendered) };
}

/**
 * Audits one target. `source` holds the bytes of the page, to save a copy. A page that cannot
 * be read becomes `{ requestedUrl, url, error }` instead of stopping the rest.
 */
export async function loadAndAudit(target, { browser, robotsFor }) {
  try {
    const audit = isWebAddress(target)
      ? await auditAddress(target, { browser, robotsFor })
      : await auditFile(target, browser);
    return { requestedUrl: target, ...audit };
  } catch (error) {
    return { requestedUrl: target, url: target, error: describeError(error) };
  }
}
