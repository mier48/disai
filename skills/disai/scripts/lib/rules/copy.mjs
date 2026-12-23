import {
  ATTRIBUTE_PLACEHOLDERS,
  COMPANY_WORDS,
  FILLER,
  FORMAL_ADDRESS,
  INFORMAL_ADDRESS,
  NEEDY_PHRASES,
  PLACEHOLDERS,
  READER_WORDS,
  STOCK_PHRASES,
  STOPWORDS,
  VAGUE_LABELS,
} from "../lexicon.mjs";
import { collapse, countMatches, hasEmoji, lower, words } from "../text.mjs";
import { findIn, nameOf } from "./context.mjs";

const LONG_SENTENCE_WORDS = 35;
const LONG_PARAGRAPH_WORDS = 100;
const REPEATED_PARAGRAPH_WORDS = 12;
const MAX_LABEL_CHARS = 60;
const textsOf = (items) => items.map(({ text }) => text);

/** Compares a label without case, arrows, emoji or punctuation. */
export const isVagueLabel = (label) =>
  label.length <= MAX_LABEL_CHARS &&
  VAGUE_LABELS.has(lower(collapse(label.replace(/[^\p{L}\p{N}\s]/gu, " "))));

function checkPhrases({ language, titleItem, descriptionItem, body }, report) {
  if (!FILLER[language]) return;
  const summary = [titleItem, descriptionItem];
  const filler = findIn([...summary, ...body], FILLER[language]);
  if (filler.length) {
    report("filler", filler.length >= 5 ? "major" : "minor", {
      title: "Words that say nothing",
      fix: "Swap them for the fact they hide: what you do, how long it takes, with what, for whom",
      at: filler,
      examples: textsOf(filler).map(lower),
    });
  }
  const stock = findIn(body, STOCK_PHRASES[language]);
  if (stock.length) {
    report("stock-phrase", stock.length >= 3 ? "major" : "minor", {
      title: "Stock phrases from automatic text",
      fix: "Delete the run-up and start with the fact",
      at: stock,
      examples: textsOf(stock),
    });
  }
  const needy = findIn(body, NEEDY_PHRASES[language]);
  if (needy.length) {
    report("needy-phrase", "minor", {
      title: "Lines that ask for the sale as a favour",
      fix: "Say what to do and what happens next, and stop there",
      at: needy,
      examples: textsOf(needy),
    });
  }
}

function checkPlaceholders({ page, titleItem, descriptionItem }, report) {
  const visible = [titleItem, descriptionItem, ...page.blocks, ...page.jsonLd];
  const found = [
    ...PLACEHOLDERS.flatMap((pattern) => findIn(visible, pattern)),
    ...ATTRIBUTE_PLACEHOLDERS.flatMap((pattern) =>
      findIn(
        page.attributes.filter(({ text }) => text !== descriptionItem.text),
        pattern,
      ),
    ),
  ];
  if (found.length) {
    report("placeholder-text", "critical", {
      title: "Template text left unfilled",
      fix: "Write the real detail or remove the block before publishing",
      at: found,
      examples: textsOf(found),
    });
  }
}

/** Sentences that end in "!". It splits the text first, so a long one is read only once. */
function findShouts({ text, line }) {
  const pieces = text.match(/[^.!?¡]+|[.!?¡]+/gu) ?? [];
  return pieces.flatMap((piece, i) => {
    const marks = /^[.?¡]*!+/.exec(piece)?.[0];
    return marks ? [{ line, text: `${pieces[i - 1] ?? ""}${marks}` }] : [];
  });
}

function checkTone({ page, body, titleItem, descriptionItem }, report) {
  const shouts = [descriptionItem, ...body].flatMap(findShouts);
  if (shouts.length) {
    report("exclamation", shouts.length > 3 ? "major" : "minor", {
      title: "Exclamation marks",
      fix: "A full stop, or nothing. If the sentence needs to shout, it lacks a fact",
      at: shouts,
      examples: textsOf(shouts),
    });
  }
  const labelled = [...page.headings, ...page.buttons, ...page.anchors, titleItem, descriptionItem];
  const withEmoji = labelled.filter(({ text }) => hasEmoji(text));
  if (withEmoji.length) {
    report("emoji", "minor", {
      title: "Emoji in headings, buttons or links",
      fix: "Remove them: the text should be enough",
      at: withEmoji,
      examples: textsOf(withEmoji),
    });
  }
}

function checkReadability({ prose, sentences }, report) {
  const long = sentences.filter(({ length }) => length > LONG_SENTENCE_WORDS);
  if (long.length) {
    report("long-sentence", long.length > 3 ? "major" : "minor", {
      title: `Sentences of more than ${LONG_SENTENCE_WORDS} words`,
      fix: "Split them in two: one idea each",
      at: long,
      examples: long.map(({ length, text }) => `${length} words: ${text}`),
    });
  }
  const heavy = prose.filter(({ text }) => words(text).length > LONG_PARAGRAPH_WORDS);
  if (heavy.length) {
    report("long-paragraph", "minor", {
      title: `Paragraphs of more than ${LONG_PARAGRAPH_WORDS} words`,
      fix: "Split them: on a phone they fill the whole screen",
      at: heavy,
    });
  }
  const seen = new Map();
  for (const block of prose) {
    if (words(block.text).length < REPEATED_PARAGRAPH_WORDS) continue;
    const key = lower(block.text);
    if (seen.has(key)) seen.get(key).push(block);
    else seen.set(key, [block]);
  }
  const repeated = [...seen.values()].filter((group) => group.length > 1).flat();
  if (repeated.length) {
    report("repeated-paragraph", "minor", {
      title: "Paragraphs repeated on the same page",
      fix: "Keep one",
      at: repeated,
      examples: textsOf(repeated),
    });
  }
}

/** "Qué Incluye La Revisión". Two capitals alone can be a name, as in "Soy Ana Ruiz". */
const isTitleCase = ({ text }) => {
  const rest = words(text).slice(1);
  const isFunctionWord = (word) => STOPWORDS.has(lower(word));
  const isCapitalised = (word) => /^\p{Lu}/u.test(word);
  const content = rest.filter((word) => word.length > 3 && !isFunctionWord(word));
  if (content.length < 2 || !content.every((word) => /^\p{Lu}\p{Ll}/u.test(word))) return false;
  return content.length >= 3 || rest.some((word) => isFunctionWord(word) && isCapitalised(word));
};

function checkSpanish({ page, body }, report) {
  const titleCased = page.headings.filter(isTitleCase);
  if (titleCased.length >= 2 || titleCased.some(({ level }) => level === 1)) {
    report("title-case", "minor", {
      title: "Headings With A Capital On Every Word",
      fix: "In Spanish only the first word and proper names take a capital",
      at: titleCased,
      examples: textsOf(titleCased),
    });
  }
  const unopened = findIn(body, /(?:^|(?<=[.!?…]\s))[^.!?¿¡…]{3,120}\?/gu);
  if (unopened.length) {
    report("missing-opening-mark", "minor", {
      title: "Spanish questions without `¿`",
      fix: "Open the question where it starts",
      at: unopened,
      examples: textsOf(unopened),
    });
  }
  const informal = findIn(body, INFORMAL_ADDRESS);
  const formal = findIn(body, FORMAL_ADDRESS);
  if (informal.length >= 2 && formal.length >= 2) {
    report("mixed-address", "major", {
      title: "The page mixes `tú` and `usted`",
      fix: "Pick one and keep it across the whole site, buttons included",
      at: formal,
      examples: textsOf([...informal.slice(0, 2), ...formal.slice(0, 2)]),
    });
  }
}

export function checkCopy(context, report) {
  const { buttons, bodyText, language } = context;
  checkPhrases(context, report);
  checkPlaceholders(context, report);
  checkTone(context, report);
  checkReadability(context, report);
  if (language === "es") checkSpanish(context, report);

  const vague = buttons.filter((button) => isVagueLabel(nameOf(button)));
  if (vague.length) {
    report("vague-button", "major", {
      title: "Buttons that do not say what happens",
      fix: "A verb and a result, like `Get a quote` or `See opening hours`",
      at: vague,
      examples: vague.map(nameOf),
    });
  }

  if (COMPANY_WORDS[language]) {
    const company = countMatches(bodyText, COMPANY_WORDS[language]);
    const reader = countMatches(bodyText, READER_WORDS[language]);
    if (company >= 6 && company > reader * 2) {
      report("company-centred", "minor", {
        title: `Mentions the company ${company} times and the reader ${reader}`,
        fix: "Turn it around: what the reader gets, with the company as proof",
        where: "body",
      });
    }
  }
}
