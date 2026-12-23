import { lower } from "../text.mjs";
import { isPrivateAddress, isWebAddress, normalizePath, resolveUrl } from "../urls.mjs";

const HREFLANG = /^(?:x-default|[a-z]{2,3}(?:-[a-z]{4})?(?:-[a-z]{2})?)$/i;
const VALUED_DIRECTIVES = new Set([
  "max-snippet",
  "max-image-preview",
  "max-video-preview",
  "unavailable_after",
]);
const EMPTY_PAGE_WORDS = 60;

/**
 * Keeps the X-Robots-Tag directives that apply to Googlebot. A robot name covers what follows it
 * on its line. Behind `fetch` all the lines arrive joined, so a name can cover too much.
 */
export function googleDirectives(header) {
  return header.split("\n").flatMap((line) => {
    let agent = "";
    return line
      .split(",")
      .map((part) => {
        const [, name, directive] = /^\s*([\w-]+)\s*:\s*(.*)$/.exec(part) ?? [];
        if (!name || VALUED_DIRECTIVES.has(lower(name))) return { agent, directive: lower(part.trim()) };
        agent = lower(name);
        return { agent, directive: lower(directive.trim()) };
      })
      .filter(({ agent: owner, directive }) => directive && (!owner || owner === "googlebot"))
      .map(({ directive }) => directive);
  });
}

export function robotsDirectives({ metasNamed, response }) {
  const fromMeta = ["robots", "googlebot"].flatMap(metasNamed).map((meta) => lower(meta.content ?? ""));
  const fromHeader = googleDirectives(response.headers["x-robots-tag"] ?? "");
  return { fromHeader: fromHeader.join(", "), all: [...fromMeta, ...fromHeader].filter(Boolean).join(", ") };
}

function checkAccess(context, report) {
  const { status, redirects, blockedBy, robotsError, url } = context.response;
  if (status >= 400) {
    report("http-error", "critical", {
      title: `The page returns HTTP ${status}`,
      fix: "Return 200 if this page should be indexed",
      where: `HTTP ${status}`,
    });
  }
  if (blockedBy) {
    report("robots-blocked", "critical", {
      title: "robots.txt keeps Googlebot out of the page",
      fix: "Allow the path. To hide a page use `noindex`, not robots.txt",
      where: "robots.txt",
      examples: [`Disallow: ${blockedBy}`],
    });
  }
  if (robotsError) {
    report("robots-unavailable", "major", {
      title: "robots.txt cannot be read",
      fix: "It has to return 200, or 404 if there is none. When it fails, Google may stop crawling the site",
      where: "robots.txt",
      examples: [robotsError],
    });
  }
  if (redirects.length > 1) {
    report("redirect-chain", "major", {
      title: `Chain of ${redirects.length} redirects`,
      fix: "Redirect straight to the final address with a single 301",
      where: redirects.map((hop) => `${hop.status} ${hop.url}`).join(" → "),
    });
  }
  if (context.isRemote && url.startsWith("http:") && !isPrivateAddress(url)) {
    report("no-https", "major", {
      title: "The page is served without HTTPS",
      fix: "Serve everything over HTTPS and redirect the HTTP version",
      where: url,
    });
  }
}

const forbidsIndexing = (directives) =>
  /\b(?:noindex|none)\b/.test(directives.replace(/max-image-preview\s*:\s*none/g, ""));
const forbidsSnippets = (directives) => /\bnosnippet\b|max-snippet\s*:\s*0\b/.test(directives);

function checkRobotsDirectives(context, report) {
  const { all, fromHeader } = robotsDirectives(context);
  const sourceOf = (isForbidden) => (isForbidden(fromHeader) ? "X-Robots-Tag header" : "meta robots");
  if (forbidsIndexing(all)) {
    report("noindex", "critical", {
      title: "The page asks not to appear in search",
      fix: "Remove `noindex` if this page should rank. Confirm it first: it may be on purpose",
      where: sourceOf(forbidsIndexing),
      examples: [all],
    });
  }
  if (forbidsSnippets(all)) {
    report("nosnippet", "major", {
      title: "The page forbids snippets",
      fix: "Remove it: without a snippet the page cannot appear in Google's AI answers either",
      where: sourceOf(forbidsSnippets),
      examples: [all],
    });
  }
}

/** Whether a canonical is the page itself. Parameters do not count, and going up to HTTPS is right. */
const isOwnCanonical = (canonical, page) =>
  canonical.host === page.host &&
  normalizePath(canonical.pathname) === normalizePath(page.pathname) &&
  !(canonical.protocol === "http:" && page.protocol === "https:");

function checkCanonical(context, report) {
  const { canonicals, misplacedCanonicals, canonicalHref, canonicalUrl, isRemote, siteUrl } = context;
  if (!canonicals.length && misplacedCanonicals.length) {
    report("missing-canonical", "major", {
      title: "The canonical address is outside `<head>`",
      fix: "Move it to the head: Google ignores it anywhere else",
      at: misplacedCanonicals,
    });
  } else if (!canonicals.length) {
    report("missing-canonical", "minor", {
      title: "No canonical address",
      fix: 'Add `<link rel="canonical">` with the absolute address of this same page',
      where: "head",
    });
  } else if (canonicals.length > 1) {
    report("multiple-canonicals", "major", {
      title: `${canonicals.length} canonical addresses`,
      fix: "Keep one",
      at: canonicals,
      examples: canonicals.map((link) => link.href ?? ""),
    });
  } else if (isRemote && canonicalHref && !(canonicalUrl && isOwnCanonical(canonicalUrl, siteUrl))) {
    report("foreign-canonical", "major", {
      title: "The canonical points to another address",
      fix: "If this page should rank by itself, it is its own canonical",
      at: canonicals,
      examples: [canonicalHref],
    });
  } else if (!isWebAddress(canonicalHref)) {
    report("relative-canonical", "minor", {
      title: "The canonical address is not absolute",
      fix: "Write it in full, with https and the domain",
      at: canonicals,
      examples: [canonicalHref || "(empty)"],
    });
  }
}

function checkHreflang({ page, response, isRemote }, report) {
  const alternates = page.linkTags.filter((link) => link.hreflang);
  const isInvalid = ({ hreflang, href = "" }) =>
    !HREFLANG.test(hreflang) || /-uk$/i.test(hreflang) || !isWebAddress(href);
  const invalid = alternates.filter(isInvalid);
  if (invalid.length) {
    report("invalid-hreflang", "major", {
      title: "hreflang with an invalid code or a relative address",
      fix: "Use codes like `es-ES` or `es-MX`, and absolute addresses",
      at: invalid,
      examples: invalid.map((link) => `${link.hreflang} → ${link.href}`),
    });
  }
  const withoutHash = (url) => url?.split("#")[0];
  const pointsHere = (link) =>
    withoutHash(resolveUrl(link.href, response.url)?.href) === withoutHash(response.url);
  if (isRemote && alternates.length && !alternates.some(pointsHere)) {
    report("hreflang-without-self", "major", {
      title: "hreflang does not include the page itself",
      fix: "Every version links to itself and to the others, and the others link back",
      at: alternates,
    });
  }
}

export function checkIndexing(context, report) {
  const { page, metasNamed, wordCount, language } = context;
  checkAccess(context, report);
  checkRobotsDirectives(context, report);
  checkCanonical(context, report);
  checkHreflang(context, report);

  if (!page.lang) {
    report("missing-lang", "minor", {
      title: "`<html>` has no `lang`",
      fix: `Add ${language ? `\`lang="${language}"\`` : "it, with the language of the page"}. It is for screen readers and browsers: Google reads the text`,
      where: "html",
    });
  }
  if (!metasNamed("viewport").length) {
    report("missing-viewport", "major", {
      title: "No viewport tag",
      fix: 'Add `<meta name="viewport" content="width=device-width, initial-scale=1">`. Google indexes the mobile version',
      where: "head",
    });
  }
  if (metasNamed("keywords").length) {
    report("meta-keywords", "minor", {
      title: "Meta keywords",
      fix: "Delete it: Google does not use it",
      at: metasNamed("keywords"),
    });
  }
  if (wordCount < EMPTY_PAGE_WORDS && page.scriptCount > 0) {
    report("empty-html", "major", {
      title: `The HTML arrives almost empty, with ${wordCount} words`,
      fix: "JavaScript may be adding the content. If you trust the site, repeat with `--render`. If so, include it in the HTML the server sends: not every robot runs JavaScript",
      where: "body",
    });
  }
}
