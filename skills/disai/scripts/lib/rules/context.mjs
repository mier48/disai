// Everything the rules need to know about a page, worked out once.

import { parsePage } from "../html.mjs";
import { FUNCTION_WORDS, GENERIC_HEADINGS } from "../lexicon.mjs";
import { parseStructuredData } from "../structured-data.mjs";
import { collapse, countMatches, lower, words } from "../text.mjs";
import { MAX_URL_LENGTH, isWebAddress, resolveUrl } from "../urls.mjs";

const MAX_GENERIC_CHARS = 100;
const MAX_ANCHORS = 20_000; // resolving each one repeats the address of the site
const LINK_HEADER = /<([^<>]{1,2000})>([^<]{0,500})/g;
const LINK_RELATION = /;\s{0,5}rel\s{0,5}=\s{0,5}(?:"([^"]*)"|([^\s;,"]+))/i;
const LOCAL_SITE = "https://local-file.invalid/";
const NOT_A_PAGE = /^(?:mailto|tel|sms|whatsapp|javascript):/i;
// "/", "/es/" or "/es/es/".
const HOME_PATH = /^\/(?:[a-z]{2}(?:[-_][a-z]{2})?\/?){0,2}$/i;
const PROSE_TAGS = new Set(["p", "li", "div", "dd", "blockquote", "td"]);
const SENTENCE_BREAK = /(?<=[.!?…])\s+(?=[\p{Lu}¿¡"«“])/u;

/**
 * The declared language, or the one the text seems to be in: "es", "en" or "" when it cannot be
 * told. Those two are the only ones the lexicon knows.
 */
export function detectLanguage(declared, text) {
  const code = lower(declared).split("-")[0].trim();
  if (code) return code;
  const spanish = countMatches(text, FUNCTION_WORDS.es);
  const english = countMatches(text, FUNCTION_WORDS.en);
  if (!spanish && !english) return "";
  return english > spanish ? "en" : "es";
}

/** The visible name of a link, button or heading. */
export const nameOf = (element) => element.text || element.label || element.alt || "";

export function isGenericHeading(text) {
  if (text.length > MAX_GENERIC_CHARS) return false;
  // Trims punctuation and emoji, so "¡¡Bienvenidos!! 🚀" counts the same as "Bienvenidos".
  const bare = text.replace(/^[^\p{L}\p{N}¿]+|[^\p{L}\p{N}?]+$/gu, "");
  return GENERIC_HEADINGS.some((pattern) => pattern.test(bare));
}

/** Finds a pattern in a list of `{ text, line }` and keeps the line of each match. */
export const findIn = (items, pattern) =>
  items.flatMap((item) => [...item.text.matchAll(pattern)].map(([text]) => ({ line: item.line, text })));

const isCanonical = (relation = "") => /(?:^|\s)canonical(?:\s|$)/i.test(relation);

function canonicalsInHeader({ link = "" }, responseUrl) {
  return [...link.matchAll(LINK_HEADER)]
    .filter(([, , parameters]) => {
      const [, quoted, plain] = LINK_RELATION.exec(parameters) ?? [];
      return isCanonical(quoted ?? plain);
    })
    .map(([, href]) => ({ href, line: 1, target: resolveUrl(href, responseUrl) }));
}

/** Keeps the first of the canonicals that lead to the same address. */
function distinctCanonicals(canonicals) {
  const byAddress = new Map();
  for (const canonical of canonicals) {
    const address = canonical.target?.href ?? canonical.href;
    if (!byAddress.has(address)) byAddress.set(address, canonical);
  }
  return [...byAddress.values()];
}

/** The base of the page's links. Only a sensible `<base>` counts: it is repeated in every link. */
const baseOf = ({ baseHref }, pageUrl) =>
  (baseHref && baseHref.length <= MAX_URL_LENGTH && resolveUrl(baseHref, pageUrl)) || pageUrl;

/**
 * Where the page lives, and the canonical addresses Google takes into account: in the head or in
 * the Link header. A local file has no domain, so its canonical address stands in for it.
 */
function locate(page, { url, headers }) {
  const isRemote = isWebAddress(url);
  const tags = page.linkTags.filter(({ rel }) => isCanonical(rel));
  const complete = tags.find(
    ({ href, isInHead }) => isInHead && isWebAddress(href ?? "") && resolveUrl(href),
  );
  const siteUrl = isRemote ? new URL(url) : new URL(complete?.href ?? LOCAL_SITE);
  const baseUrl = baseOf(page, siteUrl);

  const inHead = tags
    .filter(({ isInHead }) => isInHead)
    .map((tag) => ({ ...tag, target: resolveUrl(tag.href, baseUrl) }));
  const canonicals = distinctCanonicals([...inHead, ...canonicalsInHeader(headers, siteUrl)]);
  const canonicalHref = canonicals[0]?.href ?? "";
  const isKnown = canonicalHref && (isRemote || isWebAddress(canonicalHref));
  return {
    ...{ isRemote, siteUrl, baseUrl },
    isHomePage: (isRemote || complete !== undefined) && HOME_PATH.test(siteUrl.pathname),
    canonicals,
    misplacedCanonicals: tags.filter(({ isInHead }) => !isInHead),
    canonicalHref,
    canonicalUrl: isKnown ? canonicals[0].target : null,
  };
}

function readText(page) {
  const joinTexts = (blocks) => blocks.map((block) => block.text).join("\n");
  const body = page.blocks.filter(({ region }) => region !== "nav" && region !== "footer");
  const prose = body.filter(({ tag }) => PROSE_TAGS.has(tag));
  const sentences = prose.flatMap(({ text, line }) =>
    text.split(SENTENCE_BREAK).map((sentence) => ({ line, text: sentence, length: words(sentence).length })),
  );
  const [bodyText, fullText] = [joinTexts(body), joinTexts(page.blocks)];
  return {
    body,
    prose,
    sentences: sentences.filter(({ length }) => length > 0),
    bodyText,
    fullText,
    wordCount: words(bodyText).length,
    language: detectLanguage(page.lang, fullText),
  };
}

function readAnchors(page, { baseUrl, siteUrl }) {
  const resolvedAnchors = page.anchors
    .slice(0, MAX_ANCHORS)
    .filter(({ href }) => href !== null && !NOT_A_PAGE.test(href.trim()))
    .map((anchor) => ({ ...anchor, target: resolveUrl(anchor.href, baseUrl) }));
  const internalAnchors = resolvedAnchors.filter(
    ({ href, target }) => target?.host === siteUrl.host && !href.startsWith("#"),
  );
  return { resolvedAnchors, internalAnchors };
}

/** Menu buttons are navigation. The ones in the header only count when it holds the headline. */
function findButtons(page, headline) {
  const candidates = [...page.buttons, ...page.anchors.filter(({ isButton }) => isButton)];
  return candidates.filter(
    ({ region }) => region !== "nav" && (region !== "header" || headline?.region === "header"),
  );
}

const isTrackingPixel = ({ attributes }) => attributes.width === "1" && attributes.height === "1";

export function createContext(html, response = {}) {
  const { url = "", status = 200, headers = {}, redirects = [], today = new Date() } = response;
  const { blockedBy = null, robotsError = null } = response;
  const page = parsePage(html);
  const metasNamed = (name) => page.metas.filter((meta) => lower(meta.name ?? meta.property ?? "") === name);
  const metaContent = (name) => collapse(metasNamed(name)[0]?.content ?? "");
  const lineOf = (element) => element?.line ?? 1;

  const location = locate(page, { url, headers });
  const title = page.titles[0]?.text ?? "";
  const description = metaContent("description");
  const h1s = page.headings.filter(({ level }) => level === 1);
  return {
    page,
    response: { url, status, headers, redirects, blockedBy, robotsError },
    today,
    metasNamed,
    metaContent,
    ...location,
    ...readText(page),
    ...readAnchors(page, location),
    title,
    titleItem: { line: lineOf(page.titles[0]), text: title },
    description,
    descriptionItem: { line: lineOf(metasNamed("description")[0]), text: description },
    h1s,
    buttons: findButtons(page, h1s[0]),
    images: page.images.filter((image) => !isTrackingPixel(image)),
    structuredData: parseStructuredData(page.jsonLd),
  };
}
