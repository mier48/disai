import { words } from "../text.mjs";
import { safeDecodeUri } from "../urls.mjs";
import { nameOf } from "./context.mjs";
import { isVagueLabel } from "./copy.mjs";

const LONG_ANCHOR_WORDS = 15;
const TEXT_THAT_NEEDS_LINKS = 150;
const BACK_TO_TOP = /(?<!\p{L})(?:top|arriba|subir)(?!\p{L})/iu;

// A link without href is a plain anchor target, unless it shows text and looks clickable.
function goesNowhere(anchor) {
  if (anchor.href === null) return Boolean(nameOf(anchor));
  const href = anchor.href.trim();
  if (href === "#") return !BACK_TO_TOP.test(nameOf(anchor));
  return href === "" || /^javascript:/i.test(href);
}

export function checkLinks({ page, resolvedAnchors, internalAnchors, wordCount }, report) {
  const dead = page.anchors.filter(goesNowhere);
  if (dead.length) {
    report("dead-link", "major", {
      title: "Links that lead nowhere",
      fix: "Set the real address, or use a `<button>` if it is an action",
      at: dead,
      examples: dead.map((anchor) => nameOf(anchor) || "(no text)"),
    });
  }

  const working = resolvedAnchors.filter((anchor) => !goesNowhere(anchor));
  const silent = working.filter((anchor) => !nameOf(anchor));
  if (silent.length) {
    report("empty-link", "major", {
      title: "Links without text",
      fix: "Write the text, the `alt` of the linked image or an `aria-label`",
      at: silent,
      examples: silent.map(({ href }) => href),
    });
  }

  const vague = working.filter((anchor) => !anchor.isButton && isVagueLabel(nameOf(anchor)));
  if (vague.length) {
    report("vague-link", "major", {
      title: "Links that do not say where they go",
      fix: "Name the destination, like `maintenance prices`",
      at: vague,
      examples: vague.map((anchor) => `${nameOf(anchor)} → ${anchor.href}`),
    });
  }

  const long = working.filter(
    ({ region, isButton, text }) =>
      region === "content" && !isButton && words(text).length > LONG_ANCHOR_WORDS,
  );
  if (long.length) {
    report("long-link", "minor", {
      title: `Link texts of more than ${LONG_ANCHOR_WORDS} words`,
      fix: "Link only the words that name the destination",
      at: long,
      examples: long.map(({ text }) => text),
    });
  }

  const pointsToMissingId = ({ href }) =>
    /^#./.test(href) && href !== "#top" && !page.ids.has(safeDecodeUri(href.slice(1)));
  const broken = working.filter(pointsToMissingId);
  if (broken.length) {
    report("broken-fragment", "minor", {
      title: "Links to a section that does not exist",
      fix: "Correct the `id` or the link",
      at: broken,
      examples: broken.map(({ href }) => href),
    });
  }

  const inContent = internalAnchors.filter(({ region }) => region !== "nav" && region !== "footer");
  if (wordCount > TEXT_THAT_NEEDS_LINKS && !inContent.length) {
    report("no-internal-links", "major", {
      title: "The content links to no other page of the site",
      fix: "Add a link inside the text to the page the reader would want next",
      where: "content",
    });
  }

  const nofollow = internalAnchors.filter(({ rel }) => /\bnofollow\b/i.test(rel));
  if (nofollow.length) {
    report("internal-nofollow", "minor", {
      title: "Internal links with nofollow",
      fix: "Remove it from links to your own pages",
      at: nofollow,
      examples: nofollow.map(({ href }) => href),
    });
  }
}
