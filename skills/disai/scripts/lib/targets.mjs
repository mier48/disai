// Turns what the user typed (addresses, files, folders, sitemaps) into a list of pages.

import { readdirSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { decodeText } from "./encoding.mjs";
import { UserError, describeError } from "./errors.mjs";
import { readBytes } from "./files.mjs";
import { decodeEntities } from "./html.mjs";
import { fetchPage } from "./network.mjs";
import { MAX_URL_LENGTH, isUnsafeMove, isWebAddress, resolveUrl } from "./urls.mjs";

const IGNORED_FOLDERS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".nuxt",
  ".svelte-kit",
  "vendor",
  "coverage",
]);
const SITEMAP_FILE = /\.xml(?:\.gz)?$/i;
const MAX_CHILD_SITEMAPS = 50;
const CDATA_START = "<![CDATA[";

function findHtmlFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return IGNORED_FOLDERS.has(entry.name) ? [] : findHtmlFiles(path);
    return entry.isFile() && /^\.html?$/i.test(extname(entry.name)) ? [path] : [];
  });
}

function withoutComments(xml) {
  const [start, ...pieces] = xml.split("<!--");
  return (
    start +
    pieces.map((piece) => (piece.includes("-->") ? piece.slice(piece.indexOf("-->") + 3) : "")).join("")
  );
}

/** The text of a `<loc>`. CDATA is literal; anything else can have entities. */
function readLocation(piece) {
  const text = piece.trimStart();
  if (text.startsWith(CDATA_START)) return text.slice(CDATA_START.length).split("]]>", 1)[0].trim();
  return decodeEntities(text.split(/<\/loc>/i, 1)[0]).trim();
}

/** Reads the addresses of a sitemap, and whether it is an index of other sitemaps. */
export function readSitemap(xml) {
  const content = withoutComments(xml);
  const [, ...pieces] = content.split(/<loc>/i);
  return { isIndex: /<sitemapindex[\s>]/i.test(content), locations: pieces.map(readLocation) };
}

/** Only web addresses count, and none that jumps from a public sitemap into a private network. */
function usableLocations(locations, source) {
  const isUsable = (location) =>
    location.length <= MAX_URL_LENGTH &&
    isWebAddress(location) &&
    resolveUrl(location) !== null &&
    !(isWebAddress(source) && isUnsafeMove(source, location));
  return [...new Set(locations.filter(isUsable))];
}

/** The pages of a sitemap. An index is followed one level down, until there are enough pages. */
async function pagesInSitemap({ xml, source }, max, notes) {
  const { isIndex, locations } = readSitemap(xml);
  const found = usableLocations(locations, source);
  if (!isIndex) return found;

  const pages = new Set();
  for (const child of found.slice(0, MAX_CHILD_SITEMAPS)) {
    if (pages.size > max) return [...pages];
    try {
      const sitemap = await readRemoteSitemap(child);
      for (const page of usableLocations(readSitemap(sitemap.xml).locations, sitemap.source)) pages.add(page);
    } catch (error) {
      notes.push(error.message);
    }
  }
  if (found.length > MAX_CHILD_SITEMAPS) {
    notes.push(`only the first ${MAX_CHILD_SITEMAPS} sitemaps of the index were read`);
  }
  return [...pages];
}

/** `source` is the address after the redirects: it decides where its pages may lead. */
async function readRemoteSitemap(address) {
  const { url, status, text } = await fetchPage(address).catch((error) => {
    throw new UserError(`could not read ${address}: ${describeError(error)}`);
  });
  if (status !== 200) throw new UserError(`could not read ${address}: it returns HTTP ${status}`);
  return { xml: text, source: url };
}

async function expand(input, max, notes) {
  const stats = statSync(input, { throwIfNoEntry: false });
  if (stats?.isDirectory()) {
    const files = findHtmlFiles(input).sort();
    if (!files.length) throw new UserError(`there are no .html files in ${resolve(input)}`);
    return files;
  }
  if (stats?.isFile()) {
    if (!SITEMAP_FILE.test(input)) return [input];
    return pagesInSitemap({ xml: decodeText(readBytes(input)), source: input }, max, notes);
  }
  const url = isWebAddress(input) ? resolveUrl(input) : null;
  if (!url) throw new UserError(`“${input}” is not a file, a folder or an address like https://example.com`);
  if (!SITEMAP_FILE.test(url.pathname)) return [input];
  return pagesInSitemap(await readRemoteSitemap(input), max, notes);
}

/** Returns the pages to audit, and notes about what was left out. */
export async function collectTargets(inputs, max) {
  const targets = new Set();
  const notes = [];
  for (const input of inputs) {
    const found = await expand(input, max, notes);
    if (found.length > max) notes.push(`some pages were left out; raise the limit of ${max} with --max`);
    for (const target of found.slice(0, max)) targets.add(target);
  }
  if (!targets.size) throw new UserError(["there are no pages to audit", ...notes].join("\n"));
  return { targets: [...targets], notes };
}
