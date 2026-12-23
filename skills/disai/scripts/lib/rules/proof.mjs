import { BARE_SUPERLATIVE, CLAIMS } from "../lexicon.mjs";
import { lower } from "../text.mjs";
import { findIn } from "./context.mjs";

const ARTICLE_TYPE = /(?:Article|BlogPosting)$/;
const ARTICLE_WORDS = 400;
const BYLINE = /(?<!\p{L})(?:[Pp]or|[Ee]scrito por|[Aa]utora?|[Bb]y|[Ww]ritten by)\s*:?\s+\p{Lu}/u;
const VISIBLE_DATE = /(?<!\p{L})(?:published|updated|publicado|actualizado)(?!\p{L})[^.\n]{0,20}\d/iu;
const CONTACT_LINK = /^(?:tel:|mailto:|https?:\/\/wa\.me)|contact/i;

// Several <article> tags are a list of cards, and many plugins call the home page an article.
const isArticle = ({ page, structuredData, wordCount, metaContent, isHomePage }) =>
  structuredData.types.some((type) => ARTICLE_TYPE.test(type)) ||
  (!isHomePage &&
    ((page.articleCount === 1 && wordCount > ARTICLE_WORDS) || lower(metaContent("og:type")) === "article"));

function hasAuthor({ page, structuredData, metasNamed, bodyText }) {
  const isAuthorLink = ({ rel = "" }) => /\bauthor\b/.test(rel);
  return (
    structuredData.nodes.some((node) => node.author) ||
    metasNamed("author").length > 0 ||
    page.linkTags.some(isAuthorLink) ||
    page.anchors.some(isAuthorLink) ||
    BYLINE.test(bodyText)
  );
}

const hasDate = ({ page, structuredData, metasNamed, bodyText }) =>
  page.tagNames.has("time") ||
  VISIBLE_DATE.test(bodyText) ||
  structuredData.nodes.some((node) => node.datePublished) ||
  metasNamed("article:published_time").length > 0;

export function checkProof(context, report) {
  const { page, body, sentences, titleItem, descriptionItem } = context;
  const claims = [
    ...CLAIMS.flatMap((pattern) => findIn([titleItem, descriptionItem, ...body], pattern)),
    ...[titleItem, descriptionItem, ...page.headings, ...sentences].filter(({ text }) =>
      BARE_SUPERLATIVE.test(text),
    ),
  ];
  if (claims.length) {
    report("unsourced-claim", "major", {
      title: "Claims that need a source",
      fix: "Ask whether they are true and where they come from. With a figure and a date they stay; without, they go",
      at: claims,
      examples: claims.map(({ text }) => text),
    });
  }

  if (isArticle(context)) {
    if (!hasAuthor(context)) {
      report("missing-author", "major", {
        title: "Article without an author",
        fix: "Sign it with a real name, what they do and a link to their page",
        where: "article",
      });
    }
    if (!hasDate(context)) {
      report("missing-date", "minor", {
        title: "Article without a date",
        fix: "Publication date, and a revision date only if the content changed",
        where: "article",
      });
    }
  }

  if (!page.formCount && !page.anchors.some(({ href }) => CONTACT_LINK.test(href ?? ""))) {
    report("no-contact", "minor", {
      title: "No way to get in touch from the page",
      fix: "A phone number, an email or a contact link in the footer",
      where: "body",
    });
  }
}
