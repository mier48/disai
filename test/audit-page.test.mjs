import assert from "node:assert/strict";
import { test } from "node:test";
import { PASSES, SEVERITIES, auditPage } from "../skills/disai/scripts/lib/audit-page.mjs";
import { pixelWidth } from "../skills/disai/scripts/lib/text.mjs";
import { buildPage, findSignal, jsonLd, signalIds } from "./helpers.mjs";

const PAGE_URL = "https://pedal.example/taller";
const cleanPage = buildPage({
  head: `<link rel="canonical" href="${PAGE_URL}"><meta property="og:title" content="Taller"><meta property="og:description" content="Vigo"><meta property="og:image" content="https://pedal.example/taller.jpg">${jsonLd({ "@context": "https://schema.org", "@type": "BikeStore", name: "Pedal", address: { "@type": "PostalAddress", addressLocality: "Vigo" } })}`,
  body: '<nav><a href="/">Pedal</a></nav><main><h1>Taller de bicicletas en Vigo</h1><p>Trae la bici sin cita. Revisamos frenos, cambio y ruedas, y te llamamos antes de cambiar una pieza.</p><a class="btn" href="/contacto">Ver horario del taller</a><h2>Qué cuesta una revisión</h2><p>La revisión básica cuesta 35 € e incluye ajuste de frenos y cambio.</p><img src="/img/ajuste-de-frenos.webp" alt="Mecánica ajustando el freno de una bici" width="800" height="600"></main>',
});

test("a clean page gives no signals", () => {
  const { signals, pendingFacts } = auditPage(cleanPage, { url: PAGE_URL });
  assert.deepEqual(signals, []);
  assert.deepEqual(pendingFacts, []);
});

const withHead = (head) => buildPage({ head });
const withBody = (body, lang) => buildPage({ body, ...(lang && { lang }) });

const detected = [
  ["noindex", withHead('<meta name="robots" content="noindex, follow">')],
  ["nosnippet", withHead('<meta name="robots" content="max-snippet:0">')],
  ["missing-canonical", buildPage()],
  [
    "multiple-canonicals",
    withHead('<link rel="canonical" href="https://a.es/"><link rel="canonical" href="https://b.es/">'),
  ],
  ["relative-canonical", withHead('<link rel="canonical" href="/x">')],
  ["missing-lang", buildPage({ lang: "" })],
  ["missing-viewport", "<html><body></body></html>"],
  ["invalid-hreflang", withHead('<link rel="alternate" hreflang="es-419" href="https://a.es/">')],
  ["meta-keywords", withHead('<meta name="keywords" content="a, b">')],
  ["empty-html", withBody('<div id="root"></div><script src="/app.js"></script>')],
  [
    "location-list",
    withBody("<p>Vigo, Redondela, Moaña, Cangas, Baiona, Nigrán, Gondomar, Porriño, Mos, Tui, Tomiño</p>"),
  ],
  ["missing-h1", withBody("<h2>Hola</h2>")],
  ["multiple-h1", withBody("<h1>Uno</h1><h1>Dos</h1>")],
  ["empty-heading", withBody("<h1>Uno</h1><h2></h2>")],
  ["skipped-heading-level", withBody("<h1>Uno</h1><h4>Dos</h4>")],
  ["generic-heading", withBody("<h1>¡¡Bienvenidos a Pedal!! 🚴</h1>")],
  ["no-sections", withBody(`<h1>Uno</h1><p>${"Frenos y ruedas. ".repeat(140)}</p>`)],
  ["unclear-url", withHead('<link rel="canonical" href="https://a.es/producto?id=48213">')],
  ["filler", withBody("<p>Ofrecemos soluciones integrales.</p>")],
  ["filler", withBody("<p>We unlock growth.</p>", "en")],
  ["stock-phrase", withBody("<p>No somos solo un taller, somos tu taller.</p>")],
  ["stock-phrase", withBody("<p>In today's fast-paced world, bikes matter.</p>", "en")],
  ["needy-phrase", withBody("<p>No dudes en contactarnos.</p>")],
  ["needy-phrase", withBody("<p>Please do not hesitate to call.</p>", "en")],
  ["placeholder-text", withBody("<p>Lorem ipsum.</p>")],
  ["placeholder-text", withBody("<p>[object Object]</p>")],
  ["placeholder-text", withBody('<img src="a.jpg" alt="{{ product.name }}">')],
  ["exclamation", withBody("<p>¡Ven ya!</p>")],
  ["emoji", withBody("<h2>🔧 Frenos</h2>")],
  ["vague-button", withBody('<a class="btn-primary" href="/x">Saber más →</a>')],
  ["long-sentence", withBody(`<p>${"palabra ".repeat(40)}</p>`)],
  ["long-paragraph", withBody(`<p>${"Frenos nuevos. ".repeat(60)}</p>`)],
  [
    "repeated-paragraph",
    withBody(
      "<p>Revisamos frenos, cambio, ruedas, cadena, luces y dirección de cualquier bici en el día.</p>".repeat(
        2,
      ),
    ),
  ],
  ["title-case", withBody("<h1>Reparamos Bicicletas Urbanas Antiguas</h1>")],
  ["missing-opening-mark", withBody("<p>Cuánto cuesta una revisión?</p>")],
  ["mixed-address", withBody("<p>Trae tu bici. Es tu día. Solicite cita. Llámenos.</p>")],
  [
    "company-centred",
    withBody(
      "<p>Somos un taller. Tenemos piezas. Ofrecemos ruedas. Nuestra tienda, nuestro equipo y nosotros.</p>",
    ),
  ],
  ["unsourced-claim", withBody("<p>Más de 5.000 clientes confían en Pedal.</p>")],
  ["unsourced-claim", withBody("<p>We are the no. 1 workshop and leaders in repairs.</p>")],
  ["unsourced-claim", buildPage({ description: "¡El mejor taller!" })],
  ["missing-author", withHead('<meta property="og:type" content="article">')],
  ["missing-date", withHead('<meta property="og:type" content="article">')],
  ["no-contact", withBody("<h1>Taller</h1>")],
  ["missing-title", buildPage({ title: "" })],
  ["incomplete-title", buildPage({ title: "| Pedal" })],
  ["generic-title", buildPage({ title: "Inicio | Pedal" })],
  ["stuffed-title", buildPage({ title: "Bici Vigo, bicis Vigo, taller bici Vigo" })],
  [
    "long-title",
    buildPage({
      title: "Taller de reparación de bicicletas de montaña, carretera y ciudad en Vigo y alrededores",
    }),
  ],
  ["shouting-title", buildPage({ title: "Taller de bicis en Vigo!" })],
  ["multiple-titles", withHead("<title>Otro</title>")],
  ["missing-description", buildPage({ description: "" })],
  ["short-description", buildPage({ description: "Taller en Vigo." })],
  ["long-description", buildPage({ description: "Reparamos bicicletas. ".repeat(10) })],
  ["description-repeats-title", buildPage({ description: "Taller de bicicletas en Vigo | Pedal" })],
  [
    "keyword-list-description",
    buildPage({ description: "bicis, taller, vigo, frenos, ruedas, cambio, cascos, luces y accesorios" }),
  ],
  ["missing-social-tags", buildPage()],
  ["relative-social-image", withHead('<meta property="og:image" content="/a.jpg">')],
  ["dead-link", withBody('<a href="#">Tarifas</a>')],
  ["empty-link", withBody('<a href="/x"><img src="a.jpg" alt=""></a>')],
  ["vague-link", withBody('<p>Mira las tarifas <a href="/tarifas">aquí</a>.</p>')],
  ["long-link", withBody(`<p><a href="/x">${"palabra ".repeat(20)}</a></p>`)],
  ["broken-fragment", withBody('<a href="#precios">Precios</a>')],
  ["no-internal-links", withBody(`<p>${"Frenos nuevos. ".repeat(90)}</p>`)],
  ["internal-nofollow", withBody('<a href="/tarifas" rel="nofollow">Tarifas</a>')],
  ["missing-alt", withBody('<img src="rueda.jpg">')],
  ["poor-alt", withBody('<img src="rueda.jpg" alt="IMG_2231">')],
  ["stuffed-alt", withBody('<img src="rueda.jpg" alt="bici, bicis, taller bici, bici vigo, bici barata">')],
  ["generic-filename", withBody('<img src="/IMG_2231.jpg" alt="Rueda">')],
  ["missing-dimensions", withBody('<img src="rueda.jpg" alt="Rueda">')],
  ["lazy-hero", withBody('<img src="rueda.jpg" alt="Rueda" loading="lazy">')],
  ["blocking-scripts", withHead('<script src="/a.js"></script>')],
  ["invalid-json-ld", withHead(jsonLd('{"a":1,}'))],
  ["no-structured-data", buildPage()],
  ["retired-type", withHead(jsonLd({ "@type": "HowTo", name: "x" }))],
  [
    "hidden-question",
    withHead(
      jsonLd({ "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "¿Abrís en agosto?" }] }),
    ),
  ],
  [
    "hidden-rating",
    withHead(
      jsonLd({
        "@type": "Product",
        name: "x",
        aggregateRating: { "@type": "AggregateRating", ratingValue: 4.9 },
      }),
    ),
  ],
  [
    "self-serving-reviews",
    withHead(
      jsonLd({ "@graph": [{ "@type": "Dentist", name: "x", address: "y", review: { "@type": "Review" } }] }),
    ),
  ],
  ["missing-fields", withHead(jsonLd({ "@type": "Product", name: "x" }))],
];
for (const [id, html] of detected) {
  test(`detects ${id}`, () => {
    const signal = findSignal(html, id);
    assert.ok(signal, `${id} is missing from: ${signalIds(html).join(", ")}`);
    assert.ok(PASSES.includes(signal.pass));
    assert.ok(SEVERITIES.includes(signal.severity));
    assert.ok(signal.fix && signal.where);
  });
}

const rating = (ratingValue) =>
  jsonLd({ "@type": "Product", name: "x", aggregateRating: { "@type": "AggregateRating", ratingValue } });
const notDetected = [
  [
    "an offer in capitals is not an unfilled note",
    "placeholder-text",
    withBody("<p>TODO INCLUIDO desde 35 €.</p>"),
  ],
  [
    "an example email in a form field is not template text",
    "placeholder-text",
    withBody('<input placeholder="tu@ejemplo.com">'),
  ],
  [
    "“since 2009” is not an outdated year",
    "outdated-year",
    buildPage({ title: "Taller de bicis en Vigo desde 2009" }),
  ],
  ["an empty alt is right for a decorative image", "missing-alt", withBody('<img src="fondo.jpg" alt="">')],
  [
    "a rating on the page with a decimal comma is visible",
    "hidden-rating",
    buildPage({ head: rating("4.8"), body: "<p>Nota media: 4,8 de 5</p>" }),
  ],
  [
    "a proper name in a heading is not title case",
    "title-case",
    withBody("<h1>Taller de bicicletas en Vigo</h1>"),
  ],
  [
    "a question with its opening mark is right",
    "missing-opening-mark",
    withBody("<p>Hola. ¿Cuánto cuesta?</p>"),
  ],
  [
    "an Organization needs no address",
    "missing-fields",
    withHead(jsonLd({ "@type": "Organization", name: "x" })),
  ],
  [
    "a large image preview set to none is not noindex",
    "noindex",
    withHead('<meta name="robots" content="max-image-preview:none">'),
  ],
  [
    "a reference by @id is not an incomplete node",
    "missing-fields",
    withHead(jsonLd({ "@type": "Product", "@id": "#x" })),
  ],
  [
    "a keyboard hint in a tooltip is not template text",
    "placeholder-text",
    withBody('<a href="/x" title="Página al azar [x]">Azar</a>'),
  ],
  [
    "a list of objects in an alt is not keyword stuffing",
    "stuffed-alt",
    withBody('<img src="a.jpg" alt="Oficina en casa: escritorio, silla, planta, lámpara, estantería">'),
  ],
  ["a link back to the top is not dead", "dead-link", withBody('<a href="#">Volver arriba</a>')],
  ["a person's name in a heading is not title case", "title-case", withBody("<h1>Soy Romina Farías</h1>")],
  [
    "a lazy image far down the page is right",
    "lazy-hero",
    withBody(`<p>${"Frenos nuevos. ".repeat(60)}</p><img src="rueda.jpg" alt="Rueda" loading="lazy">`),
  ],
  [
    "an online shop needs no address",
    "missing-fields",
    withHead(jsonLd({ "@type": "OnlineStore", name: "x" })),
  ],
  [
    "a home page is not an article, whatever the plugin says",
    "missing-author",
    withHead('<link rel="canonical" href="https://a.es/es/"><meta property="og:type" content="article">'),
  ],
  [
    "a written date counts as a date",
    "missing-date",
    buildPage({
      head: '<meta property="og:type" content="article">',
      body: "<p>Publicado el 4 de mayo de 2026</p>",
    }),
  ],
  ["Spanish filler is not looked for in French", "filler", withBody("<p>Une excelencia magique.</p>", "fr")],
];
for (const [name, id, html] of notDetected) test(name, () => assert.ok(!signalIds(html).includes(id)));

test("a rating is not visible just because its digits appear inside another number", () => {
  assert.ok(
    findSignal(
      buildPage({ head: rating("5"), body: "<p>Abierto desde 1950, 35 € la hora</p>" }),
      "hidden-rating",
    ),
  );
});

test("a trailing comma in the JSON-LD does not hide its other problems", () => {
  const html = withHead(
    jsonLd(
      '{"@type":"Product","name":"a, }","aggregateRating":{"@type":"AggregateRating","ratingValue":"4.8"},}',
    ),
  );
  assert.ok(findSignal(html, "invalid-json-ld"));
  assert.ok(findSignal(html, "hidden-rating"));
});

test("the canonical counts in the head or in the Link header, not in the body", () => {
  const tag = '<link rel="canonical" href="https://a.es/x">';
  assert.equal(findSignal(buildPage({ body: tag }), "missing-canonical").severity, "major");
  const headers = { link: '<https://a.es/style.css>; rel=preload, <https://a.es/x>; rel="canonical"' };
  assert.deepEqual(
    auditPage(buildPage(), { url: "https://a.es/x", headers }).summary.canonical,
    "https://a.es/x",
  );
  assert.ok(!signalIds(buildPage(), { url: "https://a.es/x", headers }).includes("missing-canonical"));
  const same = signalIds(withHead(tag), { url: "https://a.es/x", headers });
  assert.ok(!same.includes("multiple-canonicals"), "the same address twice is one canonical");
});

test("a relative canonical is compared with where it leads", () => {
  const url = "https://a.es/shop";
  const headers = { link: '</next>; rel="next", <https://a.es/shop>; rel="nofollow canonical"' };
  const ids = (href, response) =>
    signalIds(withHead(`<link rel="canonical" href="${href}">`), { url, ...response });
  assert.ok(ids("/shop", { headers }).includes("relative-canonical"));
  assert.ok(!ids("/shop", { headers }).includes("multiple-canonicals"));
  assert.ok(ids("/other").includes("foreign-canonical"));
});

test("does not guess a language without evidence", () => {
  const signal = findSignal("<h1>Bonjour</h1><p>Merci beaucoup.</p>", "missing-lang");
  assert.match(signal.fix, /language of the page/);
});

test("checks ratings and required fields whatever they hold", () => {
  const rating = (value) =>
    withBody(`<p>Nota: 4,90 de 5</p>${jsonLd({ "@type": "AggregateRating", ratingValue: value })}`);
  assert.ok(!signalIds(rating(4.9)).includes("hidden-rating"));
  assert.ok(signalIds(rating("4.7")).includes("hidden-rating"));
  assert.doesNotThrow(() => auditPage(rating("9".repeat(5_000_000))));
  const product = findSignal(
    withHead(jsonLd({ "@type": "Product", name: "Bici", offers: {} })),
    "missing-fields",
  );
  assert.deepEqual(product.examples, ["Product: review or aggregateRating or offers"]);
});

test("compares canonicals by what the address means", () => {
  const isForeign = (href, url) =>
    signalIds(withHead(`<link rel="canonical" href="${href}">`), { url }).includes("foreign-canonical");
  assert.ok(isForeign("https://a.es/a/b", "https://a.es/a%2Fb"));
  assert.ok(isForeign("http://a.es/x", "https://a.es/x"));
  assert.ok(!isForeign("https://a.es/caf%c3%a9", "https://a.es/café"));
});

test("says when robots.txt fails", () => {
  const signal = findSignal(buildPage(), "robots-unavailable", {
    url: "https://a.es/",
    robotsError: "it answers 503",
  });
  assert.deepEqual(signal.examples, ["it answers 503"]);
});

test("odd structured data does not stop the audit", () => {
  const deep = `${"[".repeat(20_000)}${"]".repeat(20_000)}`;
  const odd = '{"@type":["AggregateRating",null,5],"ratingValue":{"toString":null}}';
  const { signals } = auditPage(withHead([deep, odd, "null", '"x"', ""].map(jsonLd).join("")));
  assert.ok(signals.length > 0);
});

test("cookie notices are not part of the page", () => {
  const notice = `<div id="cmplz-cookiebanner-container"><h2></h2><p>${"palabra ".repeat(40)}</p><a href="#">Aceptar</a></div>`;
  const { summary, signals } = auditPage(`${buildPage({ body: "<h1>Taller</h1>" + notice })}`);
  assert.equal(summary.wordCount, 1);
  assert.ok(!signals.some(({ id }) => ["empty-heading", "long-sentence", "dead-link"].includes(id)));
  const bodyClass = buildPage({ body: "<h1>Taller</h1>" }).replace("<body>", '<body class="cookie-notice">');
  assert.equal(auditPage(bodyClass).summary.wordCount, 1, "a class on <body> must not hide the page");
});

test("a foreign canonical warns, but not when only parameters differ", () => {
  const html = withHead('<link rel="canonical" href="https://a.es/x">');
  assert.ok(signalIds(html, { url: "https://a.es/y" }).includes("foreign-canonical"));
  assert.ok(!signalIds(html, { url: "https://a.es/x?utm_source=b" }).includes("foreign-canonical"));
});

test("reads the response: status, headers, redirects, robots.txt and protocol", () => {
  const ids = signalIds(buildPage({ head: '<link rel="alternate" hreflang="es" href="https://a.es/es">' }), {
    url: "http://a.es/",
    status: 404,
    headers: { "x-robots-tag": "noindex" },
    redirects: [
      { status: 301, url: "http://b.es/" },
      { status: 302, url: "https://b.es/" },
    ],
    blockedBy: "/",
  });
  for (const id of [
    "http-error",
    "noindex",
    "redirect-chain",
    "robots-blocked",
    "no-https",
    "hreflang-without-self",
  ]) {
    assert.ok(ids.includes(id), id);
  }
});

test("an X-Robots-Tag for another robot does not count", () => {
  const idsFor = (header) =>
    signalIds(buildPage(), { url: "https://a.es/", headers: { "x-robots-tag": header } });
  assert.ok(!idsFor("otherbot: noindex, nofollow").includes("noindex"));
  assert.ok(idsFor("otherbot: nofollow, googlebot: noindex").includes("noindex"));
  assert.ok(!idsFor("Slurp: noindex").includes("noindex"));
  assert.ok(idsFor("bingbot: nofollow\nnoindex").includes("noindex"));
  assert.ok(idsFor("max-snippet: 20, noindex").includes("noindex"));
});

test("the year in the title is compared with today", () => {
  const html = buildPage({ title: "Mejores bicis de 2024" });
  assert.ok(signalIds(html, { today: new Date("2026-06-01") }).includes("outdated-year"));
  assert.ok(!signalIds(html, { today: new Date("2024-06-01") }).includes("outdated-year"));
});

test("repetition only counts when it is the search in the title", () => {
  const repeat = (phrase) =>
    Array.from(
      { length: 8 },
      (_, i) => `<p>Parte ${i}: nuestro ${phrase} arregla ruedas, frenos y cadenas cada día.</p>`,
    ).join("");
  assert.ok(signalIds(withBody(repeat("taller de bicicletas"))).includes("keyword-stuffing"));
  assert.ok(!signalIds(withBody(repeat("equipo de montaje"))).includes("keyword-stuffing"));
});

test("finds pending facts everywhere, in both languages, and keeps them apart from signals", () => {
  const html = buildPage({
    head: `<link rel="canonical" href="https://[PENDING: domain]/x">${jsonLd({ "@type": "Organization", telephone: "[PENDING: phone]" })}`,
    body: '<p>Garantía de [PENDIENTE: meses].</p><p>Son [PENDIENTE: meses].</p><img src="a.jpg" alt="[PENDING: what the photo shows]"><a href="/tarifas">Tarifas</a>',
  });
  const { pendingFacts, signals, summary } = auditPage(html);
  assert.deepEqual(
    pendingFacts.map(({ fact, places }) => [fact, places]),
    [
      ["meses", ["text"]],
      ["domain", ["link href"]],
      ["what the photo shows", ["img alt"]],
      ["phone", ["JSON-LD"]],
    ],
  );
  assert.ok(!signals.some(({ id }) => id === "placeholder-text"));
  assert.equal(summary.internalLinkCount, 1, "a mark in the canonical must not hide the internal links");
});

test("the title width ignores accents and adds up every letter", () => {
  assert.equal(pixelWidth("áéí"), pixelWidth("aei"));
  assert.ok(pixelWidth("WWWW") > pixelWidth("iiii") * 3);
});
