import { typesOf } from "../structured-data.mjs";
import { collapse, lower } from "../text.mjs";

const WHERE = "JSON-LD";
// Businesses without premises: Google does not ask them for an address.
const ORGANIZATION = new Set(["Organization", "Corporation", "OnlineBusiness", "OnlineStore"]);
const BUSINESS =
  /^(?:Organization|Corporation|.*Business|.*Store|Restaurant|Bakery|CafeOrCoffeeShop|Dentist|Physician|MedicalClinic|Hotel|Attorney|LegalService|Plumber|Electrician|RoofingContractor|RealEstateAgent|AutoRepair|BeautySalon|HairSalon|ProfessionalService|TravelAgency|InsuranceAgency)$/;

// Each inner list is a requirement: one of its fields has to be there.
const REQUIRED_FIELDS = {
  Product: [["name"], ["review", "aggregateRating", "offers"]],
  LocalBusiness: [["name"], ["address"]],
  BreadcrumbList: [["itemListElement"]],
  VideoObject: [["name"], ["thumbnailUrl"], ["uploadDate"]],
  SoftwareApplication: [["name"], ["offers"], ["aggregateRating", "review"]],
  Event: [["name"], ["startDate"], ["location"]],
};

const RETIRED_TYPES = {
  FAQPage: "Google stopped showing the FAQ result in May 2026",
  HowTo: "Google no longer shows the HowTo result",
  SearchAction: "Google retired the sitelinks search box in November 2024",
  SpecialAnnouncement: "Google retired it in September 2025",
};

const isBusiness = (types) => types.some((type) => BUSINESS.test(type));
const isReference = (node) => node["@id"] && Object.keys(node).length <= 2;
const isFilled = (value) =>
  typeof value === "object" && value !== null
    ? Object.keys(value).length > 0
    : value !== undefined && value !== null && value !== "";

const toNumber = (text) => Number(text.replace(",", "."));

/** The ratings a text can hold: loose numbers, with a decimal point or a comma. */
const numbersIn = (text) =>
  new Set(
    [...text.matchAll(/(?<![\d.,])\d{1,3}(?:[.,]\d{1,3})?(?!\d|[.,]\d)/g)].map(([number]) =>
      toNumber(number),
    ),
  );

/** The rating of a node as a number, or null when it is not one. */
function ratingOf({ ratingValue }) {
  if (typeof ratingValue !== "number" && typeof ratingValue !== "string") return null;
  const text = String(ratingValue).trim();
  return /^\d{1,3}(?:[.,]\d{1,10})?$/.test(text) ? toNumber(text) : null;
}

function requirementsOf(types) {
  const isLocal = isBusiness(types) && !types.some((type) => ORGANIZATION.has(type));
  const names = Object.keys(REQUIRED_FIELDS).filter((name) => types.includes(name));
  if (isLocal && !names.includes("LocalBusiness")) names.push("LocalBusiness");
  return names.flatMap((name) => REQUIRED_FIELDS[name]);
}

function checkNode(node, { visibleText, visibleNumbers }, report) {
  const types = typesOf(node);
  if (isBusiness(types) && (node.aggregateRating || node.review)) {
    report("self-serving-reviews", "major", {
      title: "The business marks up reviews about itself",
      fix: "Google shows no stars for reviews that a business controls about itself. Remove them from the markup, unless this site independently reviews other businesses",
      where: WHERE,
      examples: [types.join(", ")],
    });
  }
  const rating = types.includes("AggregateRating") ? ratingOf(node) : null;
  if (rating !== null && !visibleNumbers.has(rating)) {
    report("hidden-rating", "critical", {
      title: "The markup states a rating that is not on the page",
      fix: "Show it with its source or remove it: marking up what nobody can see breaks Google's rules",
      where: WHERE,
      examples: [`ratingValue ${node.ratingValue}`],
    });
  }
  if (
    types.includes("Question") &&
    typeof node.name === "string" &&
    !visibleText.includes(lower(collapse(node.name)))
  ) {
    report("hidden-question", "major", {
      title: "The markup has questions that are not on the page",
      fix: "Mark up only what the reader can read",
      where: WHERE,
      examples: [node.name],
    });
  }
  const missing = requirementsOf(types).filter((options) => !options.some((field) => isFilled(node[field])));
  if (missing.length && !isReference(node)) {
    report("missing-fields", "major", {
      title: "Structured data without its required fields",
      fix: "Fill them in with details that are on the page",
      where: WHERE,
      examples: missing.map((options) => `${types[0]}: ${options.join(" or ")}`),
    });
  }
}

export function checkStructuredData({ page, structuredData, fullText }, report) {
  const { nodes, types, broken } = structuredData;
  if (broken.length) {
    const hidesOthers = broken.some(({ isReadable }) => !isReadable);
    report("invalid-json-ld", "critical", {
      title: "JSON-LD that cannot be read",
      fix: `Correct the syntax: right now it counts for nothing${hidesOthers ? ". Then audit again, because the error hides other problems in that block" : ""}`,
      at: broken,
      examples: broken.map(({ error }) => error),
    });
  }
  if (!page.jsonLd.length) {
    report("no-structured-data", "minor", {
      title: "No JSON-LD structured data",
      fix: "Add the type that matches the page, only with visible details. If it already has Microdata or RDFa, this tool does not read them",
      where: "head",
    });
  }
  const retired = types.filter((type) => Object.hasOwn(RETIRED_TYPES, type));
  if (retired.length) {
    report("retired-type", "minor", {
      title: "Markup that no longer earns a rich result",
      fix: "It does no harm, but do not count on it. Visible content stays if it helps the reader",
      where: WHERE,
      examples: retired.map((type) => `${type}: ${RETIRED_TYPES[type]}`),
    });
  }
  const visibleText = lower(collapse(fullText));
  const visible = { visibleText, visibleNumbers: numbersIn(visibleText) };
  for (const node of nodes) checkNode(node, visible, report);
}
