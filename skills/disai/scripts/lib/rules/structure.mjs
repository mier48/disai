import { safeDecodeUri } from "../urls.mjs";
import { isGenericHeading, nameOf } from "./context.mjs";

const LONG_TEXT_WORDS = 400;
const UNCLEAR_PATH = /_|\s|\/\d{5,}(?:\/|$)|\.(?:php|aspx?)$/;
const ID_PARAMETER = /[?&](?:id|p|pid|item|product_?id|cat|post)=\d+/i;

export function checkStructure({ page, h1s, wordCount, isRemote, siteUrl, canonicalHref }, report) {
  const { headings } = page;
  if (!h1s.length) {
    report("missing-h1", "major", {
      title: "No H1",
      fix: "One main headline that says what the page offers",
      where: "body",
    });
  } else if (h1s.length > 1) {
    report("multiple-h1", "minor", {
      title: `${h1s.length} H1 headings`,
      fix: "Keep one as the main headline. Google tolerates several, but one makes the title clear",
      at: h1s,
      examples: h1s.map(nameOf),
    });
  }

  const empty = headings.filter((heading) => !nameOf(heading));
  if (empty.length) {
    report("empty-heading", "minor", {
      title: "Headings without text",
      fix: "Delete them or write the text",
      at: empty,
    });
  }

  const skipped = headings.filter((heading, i) => i > 0 && heading.level > headings[i - 1].level + 1);
  if (skipped.length) {
    report("skipped-heading-level", "minor", {
      title: "Headings that skip a level",
      fix: "Go down one level at a time. It helps accessibility: Google does not mind the order",
      at: skipped,
      examples: skipped.map((heading) => `h${heading.level} ${heading.text}`),
    });
  }

  const generic = headings.filter((heading) => isGenericHeading(heading.text));
  if (generic.length) {
    report("generic-heading", generic.some(({ level }) => level === 1) ? "major" : "minor", {
      title: "Headings that would fit any website",
      fix: "Write what that section tells the reader",
      at: generic,
      examples: generic.map(({ text }) => text),
    });
  }

  if (wordCount > LONG_TEXT_WORDS && !headings.some(({ level }) => level === 2)) {
    report("no-sections", "major", {
      title: `${wordCount} words without a single H2`,
      fix: "Split the text into sections, with an H2 that sums up each one",
      where: "body",
    });
  }

  const path = isRemote ? safeDecodeUri(siteUrl.pathname) : "";
  const publishedAddress = canonicalHref || (isRemote ? siteUrl.href : "");
  if (UNCLEAR_PATH.test(path) || ID_PARAMETER.test(publishedAddress)) {
    report("unclear-url", "minor", {
      title: "Address that is hard to read",
      fix: "Lowercase words joined by hyphens. Do not change it without a 301 and without permission",
      where: ID_PARAMETER.test(publishedAddress) ? publishedAddress : path,
    });
  }
}
