// A tolerant HTML reader with no dependencies. It does not build a DOM: it collects
// what an SEO and copy audit needs, with line numbers.

import { collapse, words } from "./text.mjs";

// Tags that can appear before the body. Any other one starts it, even if nobody closed <head>.
const HEAD_TAGS = new Set("html head base link meta title style script noscript template".split(" "));
const VOID_TAGS = new Set("area base br col embed hr img input link meta source track wbr".split(" "));
const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title"]);
const HIDDEN_TAGS = new Set(["script", "style", "template", "noscript", "svg", "head", "iframe"]);
const BLOCK_TAGS = new Set(
  (
    "address article aside blockquote body button caption dd details dialog div dl dt fieldset figcaption figure " +
    "footer form h1 h2 h3 h4 h5 h6 header hr label legend li main nav ol option p pre section summary table td th tr ul"
  ).split(" "),
);
const PARAGRAPH_FRIENDLY = new Set(["button", "label", "option"]);
const IMPLICITLY_CLOSED_BY = {
  li: ["li"],
  dt: ["dt", "dd"],
  dd: ["dt", "dd"],
  tr: ["tr", "td", "th"],
  td: ["td", "th"],
  th: ["td", "th"],
  option: ["option"],
};
const LIST_CONTAINERS = new Set(["ul", "ol", "dl", "table", "select"]);
// A menu inside the header or the footer is still a menu, so the first match wins.
const REGIONS = ["nav", "footer", "header", "aside"];
const CONTENT_REGION = "content";
const AUDITED_ATTRIBUTES = ["content", "href", "src", "alt", "title", "aria-label"];

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  middot: "·",
  bull: "•",
  euro: "€",
  pound: "£",
  iquest: "¿",
  iexcl: "¡",
  ordm: "º",
  ordf: "ª",
  deg: "°",
  rarr: "→",
  larr: "←",
  times: "×",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  ntilde: "ñ",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  ccedil: "ç",
  Ccedil: "Ç",
  agrave: "à",
  egrave: "è",
  ograve: "ò",
  iuml: "ï",
};

const MAX_CODE_POINT = 0x10ffff;

export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, entity) => {
    if (entity[0] !== "#") return Object.hasOwn(NAMED_ENTITIES, entity) ? NAMED_ENTITIES[entity] : match;
    const code = /^#x/i.test(entity) ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
    return code > 0 && code <= MAX_CODE_POINT ? String.fromCodePoint(code) : match;
  });
}

/** Whether a link is styled or announced as a button. */
export const looksLikeButton = (className = "", role = "") =>
  role.toLowerCase() === "button" || /(?:^|[\s_-])(?:btn|button|boton|cta)(?:$|[\s_-])/i.test(className);

const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parseAttributes(source) {
  const attributes = {};
  for (const [, name, doubleQuoted, singleQuoted, unquoted] of source.matchAll(ATTRIBUTE)) {
    const key = name.toLowerCase();
    if (!Object.hasOwn(attributes, key)) {
      attributes[key] = decodeEntities(doubleQuoted ?? singleQuoted ?? unquoted ?? "");
    }
  }
  return attributes;
}

/** Returns a function that maps growing positions to line numbers in a single pass. */
function createLineCounter(html) {
  let line = 1;
  let scanned = 0;
  return (position) => {
    for (; scanned < position; scanned++) if (html.charCodeAt(scanned) === 10) line++;
    return line;
  };
}

/** Finds the ">" that ends a tag, skipping the ones inside quoted attribute values. */
function findTagEnd(html, start, lastQuote) {
  let afterEquals = false;
  for (let i = start; i < html.length; i++) {
    const character = html[i];
    if (character === ">") return i;
    if (afterEquals && (character === '"' || character === "'") && i < lastQuote[character]) {
      i = html.indexOf(character, i + 1);
      afterEquals = false;
    } else if (character === "=") afterEquals = true;
    else if (!/\s/.test(character)) afterEquals = false;
  }
  return -1;
}

const endOf = (html, terminator, from) => {
  const index = html.indexOf(terminator, from);
  return index < 0 ? html.length : index + terminator.length;
};

/** Yields open, close, text and raw tokens, each with its line. */
export function* tokenize(html) {
  const lineAt = createLineCounter(html);
  const lastQuote = { '"': html.lastIndexOf('"'), "'": html.lastIndexOf("'") };
  let textStart = 0;
  let position = 0;

  while (position < html.length) {
    const open = html.indexOf("<", position);
    if (open < 0) break;
    const tag = /^<(\/?)([a-z][^\s/>]*)/i.exec(html.slice(open, open + 64));
    const isDeclaration = html[open + 1] === "!" || html[open + 1] === "?";
    if (!tag && !isDeclaration) {
      position = open + 1; // a loose "<" is text
      continue;
    }
    if (open > textStart) yield { type: "text", text: html.slice(textStart, open), line: lineAt(textStart) };

    if (!tag) {
      const isComment = html.startsWith("<!--", open);
      const isCdata = html.startsWith("<![CDATA[", open);
      textStart = position = endOf(html, isComment ? "-->" : isCdata ? "]]>" : ">", open);
      continue;
    }

    const [prefix, slash, rawName] = tag;
    const end = findTagEnd(html, open + prefix.length, lastQuote);
    if (end < 0) return; // like a browser, drop a tag that never ends
    const name = rawName.toLowerCase();
    const line = lineAt(open);
    textStart = position = end + 1;
    if (slash) {
      yield { type: "close", name, line };
      continue;
    }
    const attributes = parseAttributes(html.slice(open + prefix.length, end));
    yield { type: "open", name, attributes, isVoid: VOID_TAGS.has(name), line };

    if (RAW_TEXT_TAGS.has(name)) {
      const closing = new RegExp(`</${name}(?=[\\s/>])`, "gi");
      closing.lastIndex = position;
      const match = closing.exec(html);
      const contentEnd = match ? match.index : html.length;
      yield { type: "raw", name, text: html.slice(position, contentEnd), line };
      yield { type: "close", name, line };
      textStart = position = match ? endOf(html, ">", contentEnd) : html.length;
    }
  }
  if (textStart < html.length) yield { type: "text", text: html.slice(textStart), line: lineAt(textStart) };
}

// Cookie notices are the plugin's text, not the page's. Plugins also put classes on <html> and <body>.
const CONSENT_WIDGET =
  /cmplz-(?:cookiebanner|manage)|onetrust-|cybotcookiebot|didomi-|iubenda-cs|moove_gdpr|cky-(?:consent|modal)|cookie-?(?:law|notice|consent|banner|popup)/i;
const isConsentWidget = (name, { id = "", class: className = "" }) =>
  name !== "html" && name !== "body" && CONSENT_WIDGET.test(`${id} ${className}`);

const isHiddenElement = (name, attributes) =>
  HIDDEN_TAGS.has(name) ||
  isConsentWidget(name, attributes) ||
  Object.hasOwn(attributes, "hidden") ||
  attributes["aria-hidden"] === "true" ||
  /display\s*:\s*none|visibility\s*:\s*hidden/i.test(attributes.style ?? "");

const isHeading = (name) => /^h[1-6]$/.test(name);

/** What to keep from each element, besides its text. */
const RECORDERS = {
  html: ({ page }, { lang = "" }) => (page.lang = lang),
  base: ({ page }, { href = "" }) => (page.baseHref ||= href),
  meta: ({ page }, attributes, line) => page.metas.push({ ...attributes, line }),
  link: ({ page, isBodyStarted }, attributes, line) =>
    page.linkTags.push({ ...attributes, line, isInHead: !isBodyStarted }),
  form: ({ page }) => page.formCount++,
  article: ({ page }) => page.articleCount++,
  a: ({ page }, { name }) => name && page.ids.add(name),
  script: (reader, attributes) => reader.recordScript(attributes),
  img: (reader, attributes, line) => reader.recordImage(attributes, line),
  input: (reader, attributes, line) => reader.recordInput(attributes, line),
};

/** Builds the page model while the tokens go by. */
class PageReader {
  constructor() {
    this.page = {
      lang: "",
      baseHref: "",
      titles: [],
      metas: [],
      linkTags: [],
      headings: [],
      anchors: [],
      buttons: [],
      images: [],
      jsonLd: [],
      blocks: [],
      attributes: [],
      ids: new Set(),
      tagNames: new Set(),
      scriptCount: 0,
      blockingScriptCount: 0,
      formCount: 0,
      articleCount: 0,
    };
    this.stack = [];
    this.openCounts = new Map();
    this.collectors = []; // headings, anchors and buttons still gathering text
    this.scopes = [[]]; // items such as <li> still open, one list per container
    this.templateDepth = 0;
    this.isBodyStarted = false;
    this.block = null;
    this.contentWordCount = 0;
  }

  get current() {
    return this.stack.at(-1);
  }

  get region() {
    return this.current?.region ?? CONTENT_REGION;
  }

  get isHidden() {
    return this.current?.hidden ?? false;
  }

  isOpen(name) {
    return (this.openCounts.get(name) ?? 0) > 0;
  }

  push(node) {
    const parent = this.current;
    const ownRank = REGIONS.indexOf(node.name);
    const parentRank = REGIONS.indexOf(parent?.region);
    const ranks = [ownRank, parentRank].filter((rank) => rank >= 0);
    node.region = ranks.length ? REGIONS[Math.min(...ranks)] : CONTENT_REGION;
    node.hidden = node.hidden || (parent?.hidden ?? false);
    node.isBlock = node.isButton || BLOCK_TAGS.has(node.name);
    node.blockTag = node.isButton ? "button" : node.isBlock ? node.name : (parent?.blockTag ?? "body");
    if (node.name in IMPLICITLY_CLOSED_BY)
      this.scopes.at(-1).push({ name: node.name, depth: this.stack.length });
    if (LIST_CONTAINERS.has(node.name)) this.scopes.push([]);
    this.stack.push(node);
    this.openCounts.set(node.name, (this.openCounts.get(node.name) ?? 0) + 1);
  }

  closeDownTo(depth) {
    while (this.stack.length > depth) {
      const node = this.stack.pop();
      this.openCounts.set(node.name, this.openCounts.get(node.name) - 1);
      if (LIST_CONTAINERS.has(node.name)) this.scopes.pop();
      if (node.name in IMPLICITLY_CLOSED_BY) this.scopes.at(-1).pop();
      if (node.isBlock) this.flushBlock();
      if (node.collector) this.finishCollecting(node.collector);
    }
  }

  closeLast(name) {
    if (this.isOpen(name)) this.closeDownTo(this.stack.findLastIndex((node) => node.name === name));
  }

  flushBlock() {
    if (!this.block) return;
    const text = collapse(this.block.text);
    if (text) this.page.blocks.push({ ...this.block, text });
    if (this.block.region !== "nav") this.contentWordCount += words(text).length;
    this.block = null;
  }

  addText(text, line) {
    if (this.isHidden) return;
    if (!this.block) {
      const tag = this.current?.blockTag ?? "body";
      this.block = { tag, region: this.region, line, text: "" };
    }
    this.block.text += text;
    for (const { texts } of this.collectors) texts.push(text);
  }

  /** Adds a text that is not between tags, such as the value of a button. */
  addWholeBlock(tag, text, line) {
    this.flushBlock();
    this.block = { tag, region: this.region, line, text };
    this.flushBlock();
  }

  /** Adds an item whose text is not known yet. A new heading ends the one left open. */
  collect(list, details) {
    const item = { ...details, text: "", alt: "" };
    list.push(item);
    const unfinished = this.collectors.find((collector) => collector.list === list);
    if (unfinished) this.finishCollecting(unfinished);
    const collector = { list, item, texts: [], alts: [] };
    this.collectors.push(collector);
    return collector;
  }

  finishCollecting(collector) {
    const index = this.collectors.indexOf(collector);
    if (index < 0) return;
    this.collectors.splice(index, 1);
    collector.item.text = collapse(collector.texts.join(""));
    collector.item.alt = collapse(collector.alts.join(" "));
  }

  startBody() {
    if (this.isBodyStarted) return;
    this.isBodyStarted = true;
    this.closeLast("head");
  }

  get isBeforeBody() {
    return ["html", "head", undefined].includes(this.current?.name);
  }

  /** What is inside a template does nothing until a script uses it. Returns whether the token is. */
  skipTemplate({ type, name }) {
    if (name === "template" && type === "open") this.templateDepth++;
    if (name === "template" && type === "close" && this.templateDepth) return Boolean(this.templateDepth--);
    return this.templateDepth > 0;
  }

  read(token) {
    if (this.skipTemplate(token)) return;
    if (token.type === "text") {
      const hasText = /\S/.test(token.text);
      if (hasText && this.isBeforeBody) this.startBody();
      if (hasText || this.block) this.addText(decodeEntities(token.text), token.line);
    } else if (token.type === "raw") this.readRaw(token);
    else if (token.type === "close") this.closeLast(token.name);
    else this.open(token);
  }

  readRaw({ name, text, line }) {
    if (name === "textarea" && !this.isHidden) this.addWholeBlock("text", decodeEntities(text), line);
    if (name === "title" && !this.isOpen("svg")) {
      this.page.titles.push({ text: collapse(decodeEntities(text)), line });
    }
    if (name === "script" && /ld\+json/i.test(this.current?.attributes.type ?? "")) {
      this.page.jsonLd.push({ text: text.trim(), line });
    }
  }

  open({ name, attributes, isVoid, line }) {
    if (name === "body" || (this.isBeforeBody && !HEAD_TAGS.has(name))) this.startBody();
    this.closeImplied(name);
    if (name === "br") this.addText(" ", line);
    this.recordElement(name, attributes, line);
    if (isVoid) return;

    const node = {
      name,
      attributes,
      hidden: isHiddenElement(name, attributes),
      isButton: name === "a" && looksLikeButton(attributes.class, attributes.role),
    };
    if (node.isButton) this.flushBlock();
    this.push(node);
    if (this.isHidden) return;

    const shared = { line, region: this.region, label: attributes["aria-label"] ?? "" };
    if (isHeading(name)) {
      node.collector = this.collect(this.page.headings, { ...shared, level: Number(name[1]) });
    } else if (name === "a") {
      node.collector = this.collect(this.page.anchors, {
        ...shared,
        href: attributes.href ?? null,
        rel: attributes.rel ?? "",
        isButton: node.isButton,
      });
    } else if (name === "button") node.collector = this.collect(this.page.buttons, shared);
  }

  /** Closes what HTML closes on its own when a new tag starts. */
  closeImplied(name) {
    if (name === "a" || name === "button") this.closeLast(name);
    if (isHeading(name) && isHeading(this.current?.name ?? "")) this.closeDownTo(this.stack.length - 1);
    if (!BLOCK_TAGS.has(name)) return;
    if (!PARAGRAPH_FRIENDLY.has(name)) this.closeLast("p");
    const siblings = IMPLICITLY_CLOSED_BY[name];
    if (siblings?.some((sibling) => this.isOpen(sibling))) {
      const open = this.scopes.at(-1).find((item) => siblings.includes(item.name));
      if (open) this.closeDownTo(open.depth);
    }
    this.flushBlock();
  }

  recordElement(name, attributes, line) {
    const { page } = this;
    page.tagNames.add(name);
    if (attributes.id) page.ids.add(attributes.id);
    const isMetadata = name === "meta" || name === "link";
    const isShown = isMetadata || !(this.isHidden || isHiddenElement(name, attributes));
    for (const attribute of AUDITED_ATTRIBUTES) {
      const text = attributes[attribute];
      if (text && isShown) page.attributes.push({ tag: name, name: attribute, text, line });
    }
    RECORDERS[name]?.(this, attributes, line);
  }

  recordInput(attributes, line) {
    if (this.isHidden || isHiddenElement("input", attributes)) return;
    if (!/^(?:submit|button)$/i.test(attributes.type ?? "")) return;
    const text = collapse(attributes.value ?? "");
    this.page.buttons.push({ text, label: "", region: this.region, line });
    this.addWholeBlock("button", text, line);
  }

  recordScript(attributes) {
    if (/json|template|importmap/i.test(attributes.type ?? "")) return;
    this.page.scriptCount++;
    const isDeferred = "async" in attributes || "defer" in attributes || attributes.type === "module";
    if (!this.isBodyStarted && attributes.src && !isDeferred) this.page.blockingScriptCount++;
  }

  recordImage(attributes, line) {
    if (this.isHidden || isHiddenElement("img", attributes)) return;
    this.page.images.push({ attributes, region: this.region, line, wordsBefore: this.contentWordCount });
    // The alt text of a linked image works as the link text.
    for (const { alts } of this.collectors) alts.push(attributes.alt ?? "");
  }

  finish() {
    this.closeDownTo(0);
    this.flushBlock();
    return this.page;
  }
}

export function parsePage(html) {
  const reader = new PageReader();
  for (const token of tokenize(html)) reader.read(token);
  return reader.finish();
}
