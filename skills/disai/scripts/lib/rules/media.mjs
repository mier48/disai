import { lower, stem, words } from "../text.mjs";

const MAX_ALT_CHARS = 180;
const STUFFED_ALT_ITEMS = 5;
const STUFFED_ALT_REPEATS = 3;
const HERO_MAX_WORDS_BEFORE = 80;
const CAMERA_NAME = "(?:img|dsc|image|imagen|foto|photo|pic|captura|screenshot|untitled)";
const NAMELESS_ALT = new RegExp(`^${CAMERA_NAME}[\\s_-]*\\d*$|\\.(?:jpe?g|png|webp|gif|svg|avif)$`, "i");
const NAMELESS_FILE = new RegExp(`^${CAMERA_NAME}?[\\s_-]*\\d*\\.\\w+$`, "i");

const altOf = ({ attributes }) => (attributes.alt ?? "").trim();
const sourceOf = ({ attributes }) => (attributes.src ?? attributes["data-src"] ?? "").split(/[?#]/)[0];
const fileName = (image) =>
  sourceOf(image).startsWith("data:") ? "" : (sourceOf(image).split("/").pop() ?? "");

/** A list of searches repeats its word: "bike, bike shop, cheap bike". A list of objects does not. */
function isStuffed(image) {
  const items = altOf(image)
    .split(",")
    .map((item) => new Set(words(item).map(stem)))
    .filter((item) => item.size);
  const counts = new Map();
  for (const word of items.flatMap((item) => [...item])) counts.set(word, (counts.get(word) ?? 0) + 1);
  return (
    items.length >= STUFFED_ALT_ITEMS && [...counts.values()].some((count) => count >= STUFFED_ALT_REPEATS)
  );
}

const hasDimensions = ({ attributes }) =>
  (attributes.width && attributes.height) || /aspect-ratio|height\s*:/i.test(attributes.style ?? "");

export function checkMedia({ page, images }, report) {
  const withoutAlt = images.filter(({ attributes }) => !("alt" in attributes));
  if (withoutAlt.length) {
    report("missing-alt", "major", {
      title: "Images without `alt`",
      fix: 'Describe what it shows in context. If it is decorative, `alt=""`',
      at: withoutAlt,
      examples: withoutAlt.map(fileName),
    });
  }

  const stuffed = images.filter(isStuffed);
  if (stuffed.length) {
    report("stuffed-alt", "major", {
      title: "`alt` stuffed with keywords",
      fix: "One sentence with what it shows. A list of searches is spam for Google and noise for a screen reader",
      at: stuffed,
      examples: stuffed.map(altOf),
    });
  }

  const poor = images.filter(
    (image) => !isStuffed(image) && (NAMELESS_ALT.test(altOf(image)) || altOf(image).length > MAX_ALT_CHARS),
  );
  if (poor.length) {
    report("poor-alt", "minor", {
      title: "`alt` that does not describe the image",
      fix: "A short sentence with what it shows",
      at: poor,
      examples: poor.map(altOf),
    });
  }

  const nameless = images.filter((image) => NAMELESS_FILE.test(fileName(image)));
  if (nameless.length) {
    report("generic-filename", "minor", {
      title: "Image files without a name",
      fix: "Name new images for what they show, like `condensing-boiler-kitchen.webp`. Renaming old ones is not worth it by itself",
      at: nameless,
      examples: nameless.map(fileName),
    });
  }

  const unsized = images.filter((image) => !hasDimensions(image) && !/\.svg$/i.test(sourceOf(image)));
  if (unsized.length) {
    report("missing-dimensions", "minor", {
      title: "Images without `width` and `height`",
      fix: "Set them so the page does not jump while loading, unless the CSS already reserves the space",
      at: unsized,
      examples: unsized.map(fileName),
    });
  }

  const hero = images.find(
    (image) =>
      image.region !== "nav" &&
      image.wordsBefore <= HERO_MAX_WORDS_BEFORE &&
      !/logo|icon/i.test(fileName(image) + altOf(image)),
  );
  if (hero && lower(hero.attributes.loading ?? "") === "lazy") {
    report("lazy-hero", "major", {
      title: "The first image loads lazily",
      fix: 'Remove `loading="lazy"` and, if it is the main image, add `fetchpriority="high"`',
      at: [hero],
      examples: [fileName(hero)],
    });
  }

  if (page.blockingScriptCount > 0) {
    report("blocking-scripts", "minor", {
      title: `Scripts in head that hold up the page: ${page.blockingScriptCount}`,
      fix: "Add `defer`, or `async` if the script is independent",
      where: "head",
    });
  }
}
