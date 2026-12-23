import { STOPWORDS } from "../lexicon.mjs";
import { lower, words } from "../text.mjs";
import { nameOf } from "./context.mjs";

const MIN_WORDS = 80;
const MIN_REPEATS = 5;
const MAX_SHARE = 0.07;
const MIN_LISTED_PLACES = 10;
const MAX_TARGET_CHARS = 500;
const PHRASE_LENGTHS = [2, 3, 4];

/** The phrase from the title or headline that takes up most of the text, if any repeats. */
function mostRepeatedPhrase(texts, target) {
  const phrases = new Map();
  for (const text of texts) {
    const list = words(lower(text));
    for (const length of PHRASE_LENGTHS) {
      for (let i = 0; i + length <= list.length; i++) {
        const slice = list.slice(i, i + length);
        if (STOPWORDS.has(slice[0]) || STOPWORDS.has(slice.at(-1))) continue;
        const phrase = slice.join(" ");
        if (!target.includes(phrase)) continue;
        phrases.set(phrase, { phrase, length, count: (phrases.get(phrase)?.count ?? 0) + 1 });
      }
    }
  }
  return [...phrases.values()].sort((a, b) => b.count * b.length - a.count * a.length)[0] ?? null;
}

const isPlaceList = ({ text }) =>
  text
    .split(/,|\s[·|-]\s|\s(?:y|and)\s/)
    .filter((part) => /^\p{Lu}/u.test(part.trim()) && words(part).length <= 4).length >= MIN_LISTED_PLACES;

export function checkIntent({ title, h1s, body, wordCount }, report) {
  // Only the phrase in the title or headline counts. Other repetitions are usually the subject or a data table.
  const target = lower(`${title} ${h1s.map(nameOf).join(" ")}`).slice(0, MAX_TARGET_CHARS);
  const texts = new Set(body.filter(({ tag }) => tag !== "td" && tag !== "th").map(({ text }) => text));
  const top = mostRepeatedPhrase(texts, target);
  if (
    wordCount >= MIN_WORDS &&
    top?.count >= MIN_REPEATS &&
    (top.count * top.length) / wordCount >= MAX_SHARE
  ) {
    report("keyword-stuffing", "major", {
      title: `“${top.phrase}” appears ${top.count} times in ${wordCount} words`,
      fix: "Keep it in the headline and wherever it comes naturally. Repeating it until it sounds odd is spam for Google",
      where: "body",
    });
  }
  const placeLists = body.filter(isPlaceList);
  if (placeLists.length) {
    report("location-list", "major", {
      title: "Long list of places or terms",
      fix: "Say the real area in one sentence. Blocks of cities meant to rank are spam for Google",
      at: placeLists,
      examples: placeLists.map(({ text }) => text),
    });
  }
}
