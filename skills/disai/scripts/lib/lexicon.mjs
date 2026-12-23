// Words and phrases that give away template copy. The Spanish and English entries are data,
// so they stay in their own language. Entries are regular expressions without word boundaries:
// `phrasePattern` adds them.

const WORD_CHARACTER = "[\\p{L}\\p{N}]";

export const phrasePattern = (phrases) =>
  new RegExp(`(?<!${WORD_CHARACTER})(?:${phrases.join("|")})(?!${WORD_CHARACTER})`, "giu");

/** Adjectives and promises with no fact behind them. */
export const FILLER = {
  es: phrasePattern([
    "revolucionari[oa]s?",
    "revoluciona(?:r|mos|n)?",
    "innovador(?:es|as?)?",
    "vanguardistas?",
    "a la vanguardia",
    "de última generación",
    "disruptiv[oa]s?",
    "sin esfuerzo",
    "sin complicaciones",
    "al siguiente nivel",
    "a otro nivel",
    "(?:potencia|impulsa|transforma|desbloquea|maximiza) (?:tu|tus|su|sus|el|la|todo)",
    "soluciones (?:integrales|globales|a (?:tu |su )?medida|innovadoras|personalizadas)",
    "servicio integral",
    "360º?",
    "experiencia (?:única|inigualable|inolvidable)",
    "calidad (?:inmejorable|insuperable|excepcional)",
    "compromiso con la (?:calidad|excelencia)",
    "máxima calidad",
    "excelencia",
    "amplia (?:gama|experiencia)",
    "profesionales altamente cualificados",
    "equipo de (?:expertos|profesionales)",
    "nos apasiona",
    "pasión por",
    "tu (?:mejor )?(?:aliado|socio)(?: de confianza)?",
    "todo lo que necesitas",
    "sinergias?",
    "holístic[oa]s?",
    "mágic[oa]s?",
    "increíbles?",
    "espectacular(?:es)?",
    "inigualables?",
    "llevamos tu",
  ]),
  en: phrasePattern([
    "supercharge[sd]?",
    "seamless(?:ly)?",
    "unlock(?:s|ing)?",
    "effortless(?:ly)?",
    "revolutioni[sz](?:e|es|ing)",
    "game[- ]chang(?:er|ing)",
    "cutting[- ]edge",
    "next[- ]level",
    "world[- ]class",
    "best[- ]in[- ]class",
    "state[- ]of[- ]the[- ]art",
    "empower(?:s|ing)?",
    "elevates?",
    "leverag(?:e|es|ing)",
    "one[- ]stop[- ]shop",
    "to the next level",
    "look no further",
    "transform your",
    "innovative",
    "passionate about",
    "trusted partner",
    "tailored solutions",
    "magic(?:al)?",
  ]),
};

/** Openings and turns that automatic text repeats. */
export const STOCK_PHRASES = {
  es: phrasePattern([
    "en el mundo actual",
    "en la era digital",
    "en un mundo (?:cada vez más|donde|en el que)",
    "hoy en día",
    "cabe (?:destacar|mencionar|señalar)",
    "es importante (?:destacar|señalar|mencionar|tener en cuenta)",
    "en (?:conclusión|resumen|definitiva)",
    "sumérgete",
    "adéntrate",
    "ya sea que",
    "jueg(?:a|an) un papel (?:fundamental|crucial|clave|esencial)",
    "un sinfín de",
    "un testimonio de",
    "¿sabías que",
    "no (?:es|se trata de|somos) (?:solo|sólo|solamente|simplemente|únicamente) [^.!?]{3,70}?[,;:—–-]\\s*(?:es|sino|se trata|somos)",
    "más que una? [^.!?,]{3,40}, (?:es|somos)",
  ]),
  en: phrasePattern([
    "in today's (?:fast-paced |digital |modern )?(?:world|age|era|landscape)",
    "delv(?:e|es|ing) into",
    "it'?s (?:important|worth) (?:to note|noting)",
    "in conclusion",
    "in summary",
    "whether you'?re",
    "plays? a (?:crucial|vital|key) role",
    "tapestry",
    "a testament to",
    "navigat(?:e|ing) the complexities",
    "dive (?:in|into|deeper)",
    "(?:it'?s|we'?re|this is) not just [^.!?]{3,70}?[,;:—–-]\\s*(?:it'?s|but|we'?re)",
    "more than just an? ",
  ]),
};

/** Lines that sound as if the business needed the sale. */
export const NEEDY_PHRASES = {
  es: phrasePattern([
    "no (?:dudes|dude|duden|dudéis) en (?:contactar|consultar|llamar|escribir|preguntar)[a-zé]*",
    "(?:estaremos|estamos) encantad[oa]s de",
    "(?:esperamos|estamos esperando) (?:tu|su|vuestra) (?:llamada|visita|mensaje|consulta)",
    "¿a qué (?:esperas|espera|estás esperando)",
    "confía en nosotros",
    "danos una oportunidad",
  ]),
  en: phrasePattern([
    "(?:don'?t|do not) hesitate to",
    "(?:we'?d|we would) (?:love|be (?:happy|delighted)) to (?:hear|help)",
    "(?:we )?look(?:ing)? forward to hearing from you",
    "what are you waiting for",
    "give us a chance",
  ]),
};

/** Headings that would fit any company. */
export const GENERIC_HEADINGS = [
  /^(?:inicio|home|bienvenid[oa]s?|welcome|hola|portada)(?![\p{L}\p{N}])/iu,
  /^(?:sobre nosotros|quiénes somos|nuestros? (?:servicios?|productos?|valores|misión|equipo)|nuestra (?:misión|empresa|historia))$/iu,
  /^(?:about us|our (?:services|story|mission|values|team|products))$/iu,
  /^(?:¿?por qué (?:elegirnos|nosotros|confiar en nosotros)\??|why (?:choose )?us\??)$/iu,
  /^(?:características|ventajas|beneficios|testimonios|servicios|contacto)$/iu,
  /^(?:features|benefits|testimonials|services|contact)$/iu,
];

/** Button and link labels that do not say what happens next. */
export const VAGUE_LABELS = new Set([
  ...["aquí", "haz clic aquí", "haz click aquí", "clic aquí", "click aquí", "pincha aquí", "pulsa aquí"],
  ...[
    "saber más",
    "más información",
    "más info",
    "leer más",
    "ver más",
    "más",
    "descubre más",
    "descubrir más",
  ],
  ...[
    "conoce más",
    "enviar",
    "continuar",
    "empezar",
    "empezar ahora",
    "empieza ahora",
    "comenzar",
    "comienza ahora",
  ],
  ...["ir", "ver", "enlace", "link", "web"],
  ...["here", "click here", "learn more", "read more", "more", "more info", "see more", "discover more"],
  ...["submit", "continue", "get started", "start now", "go", "website", "this page", "article"],
]);

/** Claims that need a source. They are not wrong: they have to be confirmed. */
export const CLAIMS = [
  // "+10,000 customers", "miles de clientes"
  /(?:\+\s?\d[\d.,]{0,15}|(?<![\d.,])\d[\d.,]{0,15}\s?\+|más de \d[\d.,]{0,15}|(?:over|more than) \d[\d.,]{0,15}|miles de|cientos de|millones de|thousands of|hundreds of|millions of)\s*(?:k\b|mil\b|millones(?: de)?)?\s*(?:clientes|empresas|usuarios|familias|proyectos|pacientes|alumnos|equipos|negocios|instalaciones|reseñas|customers|clients|companies|users|teams|projects|reviews)/giu,
  // "nº 1", "no. 1", "líderes en", "leading provider"
  /(?<![\p{L}\p{N}])(?:n\.?º\s?1|no\.\s?1|nº\s?uno|número (?:1|uno)|#1|number one|líder(?:es)? (?:en|del?|indiscutibles?)|leading (?:provider|company|platform)|leaders? in)(?![\p{L}\p{N}])/giu,
  // "99 % satisfaction"
  /\d{2,3}(?:[.,]\d{1,3})?\s?%\s*(?:de\s+)?(?:satisfacción|satisfechos|clientes|garantizad[oa]s?|efectiv[oa]s?|segur[oa]s?|natural(?:es)?|satisfaction|guaranteed|of (?:our )?(?:customers|clients))/giu,
  // "3x faster", "10 veces más"
  /(?<![\p{L}\d])\d{1,6}\s?(?:x|veces)\s+(?:más|menos|faster|more|better)/giu,
  // "el mejor taller de Vigo", "the best dentist in Leeds"
  /(?<!\p{L})(?:[Ee]l|[Ll]a|[Ll]os|[Ll]as)\s+mejor(?:es)?\s+(?:\p{Ll}+\s+){1,3}(?:de|en|del)\s+\p{Lu}\p{L}+/gu,
  /(?<!\p{L})[Tt]he best\s+(?:\p{Ll}+\s+){1,3}(?:in|of)\s+\p{Lu}\p{L}+/gu,
];

/** A whole sentence that is only a superlative, like "¡El mejor café!". */
export const BARE_SUPERLATIVE =
  /^[^\p{L}]*(?:(?:el|la|los|las)\s+mejor(?:es)?|the\s+best)\s+\p{L}+(?:\s+\p{L}+)?[^\p{L}]*$/iu;

/** The mark the skill leaves where a fact is missing. Spanish drafts may use PENDIENTE. */
export const PENDING_MARK = /\[(?:PENDING|PENDIENTE)\b[^[\]]{0,300}\]/gu;

const TEMPLATE_SLOTS = [
  /\[(?:x{2,}|nombre|name|empresa|company|ciudad|city|texto|text|teléfono|phone|número|precio|price|insertar[^[\]]{0,60}|insert[^[\]]{0,60}|tu [^[\]]{1,60}|your [^[\]]{1,60})\]/giu,
  /\{\{\s{0,5}[\w.]{1,60}\s{0,5}\}\}/gu,
];

/** Unfilled template text in what the visitor reads. */
export const PLACEHOLDERS = [
  ...TEMPLATE_SLOTS,
  /lorem ipsum|dolor sit amet/giu,
  /\b(?:TODO:|FIXME|XXX+\b|TBD\b)/gu,
  /\b(?:tu empresa|nombre de (?:la|tu) empresa|your company(?: name)?) (?:aquí|here)\b/giu,
  /\b(?:email|correo|info|tu|your)@(?:example|ejemplo|dominio|tudominio|yourdomain)\.\w+/giu,
  /\b(?:123 ?456 ?789|600 ?000 ?000|555[- ]?\d{4})\b/gu,
  /(?<![\p{L}\p{N}])(?:undefined|NaN|\[object Object\])(?![\p{L}\p{N}])/gu,
];

/** The subset that is safe to look for inside attributes, where numbers and codes are normal. */
export const ATTRIBUTE_PLACEHOLDERS = [...TEMPLATE_SLOTS, /lorem ipsum/giu];

const SPANISH_STOPWORDS =
  "a al ante con contra de del desde e el ella en entre es esta este esto la las le lo los más me mi muy no nos o para " +
  "pero por que se si sin sobre son su sus te tu tus u un una unas unos y ya";
const ENGLISH_STOPWORDS =
  "a about an and are as at be by for from has have in is it its of on or our that the this to us was we were will with you your";

export const STOPWORDS = new Set(`${SPANISH_STOPWORDS} ${ENGLISH_STOPWORDS}`.split(" "));

/** Words used to guess the language and to see who the copy talks about. */
export const FUNCTION_WORDS = {
  es: phrasePattern(["el", "la", "los", "las", "de", "que", "para", "con", "una", "tu", "nuestro"]),
  en: phrasePattern(["the", "of", "and", "for", "with", "your", "our", "that", "is"]),
};
export const COMPANY_WORDS = {
  es: phrasePattern([
    "nosotros",
    "nuestr[oa]s?",
    "somos",
    "ofrecemos",
    "contamos",
    "tenemos",
    "disponemos",
    "trabajamos",
    "nos",
  ]),
  en: phrasePattern(["we", "our", "ours", "us", "we're", "we've"]),
};
export const READER_WORDS = {
  es: phrasePattern(["tú", "tus?", "te", "ti", "contigo", "usted(?:es)?"]),
  en: phrasePattern(["you", "your", "yours", "you're"]),
};

/** Spanish forms of address. A page should keep to one. */
export const INFORMAL_ADDRESS = phrasePattern([
  "tú",
  "tus?",
  "contigo",
  "te",
  "descubre",
  "solicita",
  "contáctanos",
  "llámanos",
  "reserva tu",
]);
export const FORMAL_ADDRESS = phrasePattern([
  "usted(?:es)?",
  "contáctenos",
  "llámenos",
  "solicite",
  "descubra",
  "consúltenos",
  "infórmese",
  "confíe",
  "reserve su",
]);
