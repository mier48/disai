import {
  DESCRIPTION_MAX_CHARS,
  TITLE_MAX_PX,
  countMatches,
  lower,
  pixelWidth,
  stem,
  words,
} from "../text.mjs";
import { isWebAddress } from "../urls.mjs";
import { isGenericHeading } from "./context.mjs";

const DESCRIPTION_TOLERANCE = 10;
const DESCRIPTION_MIN_CHARS = 60;
const MAX_TITLE_PARTS = 4;
const TITLE_SEPARATOR = /\s*[|·–—:]\s*|\s+-\s+/;
const YEAR = /(?<!(?:desde|since|fundada en|est\.?)\s)\b(20\d\d)\b/giu;
const SOCIAL_TAGS = ["og:title", "og:description", "og:image"];

function repeatsWords(title) {
  const counts = new Map();
  for (const word of words(title)) {
    if (word.length > 3) counts.set(stem(word), (counts.get(stem(word)) ?? 0) + 1);
  }
  return [...counts.values()].some((count) => count >= 3);
}

function checkTitle({ page, title }, report) {
  const { titles } = page;
  if (titles.length > 1) {
    report("multiple-titles", "major", {
      title: `${titles.length} title tags`,
      fix: "Keep one, inside head",
      at: titles,
      examples: titles.map(({ text }) => text),
    });
  }
  if (!title) {
    report("missing-title", "critical", {
      title: "No `<title>`",
      fix: "What the page is and for whom, with the brand at the end",
      where: "head",
    });
    return;
  }

  const reportTitle = (id, severity, problem) =>
    report(id, severity, { at: titles.slice(0, 1), examples: [title], ...problem });
  const parts = title.split(TITLE_SEPARATOR);
  const width = pixelWidth(title);
  if (parts.some((part) => !part.trim())) {
    reportTitle("incomplete-title", "major", {
      title: "Title with an empty part",
      fix: "Write the name of the page before the brand",
    });
  }
  if (isGenericHeading(parts[0])) {
    reportTitle("generic-title", "major", {
      title: "Generic title",
      fix: "Start with what people search for, not with `Home` or `Welcome`",
    });
  }
  if (width > TITLE_MAX_PX) {
    reportTitle("long-title", "minor", {
      title: `Title of about ${width} px, likely to be cut`,
      fix: `Put what matters in the first ${TITLE_MAX_PX} px, some 55 to 60 characters. It is a guide: Google sets no limit`,
    });
  }
  if (repeatsWords(title) || parts.filter(Boolean).length > MAX_TITLE_PARTS) {
    reportTitle("stuffed-title", "major", {
      title: "Title stuffed with keywords",
      fix: "One sentence that makes sense, and the brand",
    });
  }
  if (/!|\p{Lu}{5,}.*\p{Lu}{5,}/u.test(title)) {
    reportTitle("shouting-title", "minor", {
      title: "Title with an exclamation mark or in capitals",
      fix: "A normal sentence",
    });
  }
}

function checkDescription({ title, description, metasNamed }, report) {
  if (!description) {
    report("missing-description", "major", {
      title: "No meta description",
      fix: "Two sentences: what the reader finds here and the fact that settles it",
      where: "head",
    });
    return;
  }
  const at = metasNamed("description");
  const { length } = description;
  if (length > DESCRIPTION_MAX_CHARS + DESCRIPTION_TOLERANCE) {
    report("long-description", "minor", {
      title: `Meta description of ${length} characters, likely to be cut`,
      fix: `Put what matters in the first ${DESCRIPTION_MAX_CHARS}. It is a guide: Google sets no limit`,
      at,
      examples: [description],
    });
  }
  if (length < DESCRIPTION_MIN_CHARS) {
    report("short-description", "minor", {
      title: `Meta description of ${length} characters`,
      fix: "Use the space: price, area, delivery time, what is included",
      at,
      examples: [description],
    });
  }
  if (lower(description) === lower(title)) {
    report("description-repeats-title", "minor", {
      title: "The meta description repeats the title",
      fix: "Add useful details that do not fit in the title",
      at,
    });
  }
  if (countMatches(description, /,/g) >= 5 && !/[.:]\s/.test(description)) {
    report("keyword-list-description", "major", {
      title: "The meta description is a list of keywords",
      fix: "Write it as a sentence for a person",
      at,
      examples: [description],
    });
  }
}

function checkSocialTags({ metasNamed, metaContent }, report) {
  const missing = SOCIAL_TAGS.filter((name) => !metaContent(name));
  if (missing.length) {
    report("missing-social-tags", "minor", {
      title: "Missing data for shared links",
      fix: "Add it: it is what people see on WhatsApp, LinkedIn or Slack",
      where: "head",
      examples: missing,
    });
  }
  const image = metaContent("og:image");
  if (image && !isWebAddress(image)) {
    report("relative-social-image", "minor", {
      title: "og:image with a relative address",
      fix: "Write the full address",
      at: metasNamed("og:image"),
      examples: [image],
    });
  }
}

export function checkSearchResult(context, report) {
  checkTitle(context, report);
  checkDescription(context, report);
  checkSocialTags(context, report);

  const isOutdated = ({ text }) => {
    const years = [...text.matchAll(YEAR)].map(([, year]) => Number(year));
    return years.length > 0 && years.every((year) => year < context.today.getFullYear());
  };
  const outdated = [context.titleItem, ...context.h1s.slice(0, 1)].filter(isOutdated);
  if (outdated.length) {
    report("outdated-year", "major", {
      title: "Past year in the title",
      fix: "Review the content and then change the year, in that order. Changing only the date fools nobody",
      at: outdated,
      examples: outdated.map(({ text }) => text),
    });
  }
}
