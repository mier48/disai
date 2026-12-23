import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeEntities, parsePage } from "../skills/disai/scripts/lib/html.mjs";

const blockTexts = (html) => parsePage(html).blocks.map(({ text }) => text);

test("decodes named and numeric entities, and leaves unknown ones", () => {
  assert.equal(decodeEntities("Caf&eacute; &amp; t&#233; &#x20AC; &nope;"), "Café & té € &nope;");
  assert.equal(decodeEntities("&constructor;"), "&constructor;");
});

test("closes <p> and <li> that nobody closed", () => {
  const { blocks } = parsePage("<p>One<p>Two<ul><li>Three<li>Four</ul>");
  assert.deepEqual(
    blocks.map(({ tag, text }) => [tag, text]),
    [
      ["p", "One"],
      ["p", "Two"],
      ["li", "Three"],
      ["li", "Four"],
    ],
  );
});

test("a nested list does not close the item that holds it", () => {
  assert.deepEqual(blockTexts("<ul><li>A<ul><li>B</li></ul>C</li><li>D</li></ul>"), ["A", "B", "C", "D"]);
});

test("ignores hidden elements, comments and code", () => {
  const html =
    '<!-- <h1>no</h1> --><h1>Yes</h1><p hidden>no</p><div style="display: none"><b>no</b></div><script>"<h2>no</h2>"</script><template><p>no</p></template><p aria-hidden="true">no</p>';
  assert.deepEqual(blockTexts(html), ["Yes"]);
  assert.equal(parsePage(html).headings.length, 1);
});

test("a > inside a quoted attribute does not end the tag", () => {
  const { anchors } = parsePage(`<a href="/a" data-x="a > b" title='c>d'>Prices</a>`);
  assert.deepEqual([anchors[0].href, anchors[0].text], ["/a", "Prices"]);
});

test("a stray apostrophe in a tag does not swallow the page", () => {
  assert.deepEqual(blockTexts("<p don't>One</p><p>It's two</p>"), ["One", "It's two"]);
});

test("a new link closes the one left open", () => {
  const { anchors } = parsePage('<a href="/one">One <a href="/two">Two</a>');
  assert.deepEqual(
    anchors.map(({ text }) => text),
    ["One", "Two"],
  );
});

test("counts lines", () => {
  const { headings, images } = parsePage("<html>\n<body>\n\n<h1>\nHello</h1>\n<img src=a.jpg>\n");
  assert.equal(headings[0].line, 4);
  assert.equal(images[0].line, 6);
});

test("the alt of a linked image is the text of the link", () => {
  const { anchors } = parsePage('<a href="/"><img src="l.svg" alt="Pedal, home"></a>');
  assert.equal(anchors[0].alt, "Pedal, home");
});

test("the title of an svg is not the title of the page", () => {
  const { titles } = parsePage("<title>Good</title><svg><title>Icon</title></svg>");
  assert.deepEqual(
    titles.map(({ text }) => text),
    ["Good"],
  );
});

test("a menu in the header is navigation, and a headline there is not", () => {
  const { blocks } = parsePage("<header><nav><a href=/>Home</a></nav><h1>Hello</h1></header>");
  assert.deepEqual(
    blocks.map(({ region }) => region),
    ["nav", "header"],
  );
});

test("the body starts even if nobody closed the head", () => {
  assert.deepEqual(blockTexts("<html><head><title>Shop</title><body><h1>Bikes</h1><p>Repairs</p>"), [
    "Bikes",
    "Repairs",
  ]);
  assert.deepEqual(blockTexts("<head><title>Shop</title><h1>Bikes</h1>"), ["Bikes"]);
  assert.deepEqual(blockTexts("<title>Shop</title>Loose text"), ["Loose text"]);
});

test("knows which links are in the head", () => {
  const { linkTags } = parsePage('<title>x</title><link href="/a"><p>x</p><link href="/b">');
  assert.deepEqual(
    linkTags.map(({ href, isInHead }) => [href, isInHead]),
    [
      ["/a", true],
      ["/b", false],
    ],
  );
});

test("templates and hidden images are not part of the page", () => {
  const page = parsePage(
    '<template><meta name="robots" content="noindex"><img src="a.jpg"><script type="application/ld+json">{}</script></template><img hidden src="b.jpg"><img src="c.jpg">',
  );
  assert.deepEqual([page.metas.length, page.jsonLd.length, page.images.length], [0, 0, 1]);
});

test("a tag inside a template does not close what is outside", () => {
  const page = parsePage(
    '<p>One <template><div><meta name="robots" content="noindex"></div><p>x</template>two</p><img hidden alt="{{ name }}">',
  );
  assert.deepEqual([page.metas.length, page.attributes.length], [0, 0]);
  assert.deepEqual(
    page.blocks.map(({ text }) => text),
    ["One two"],
  );
});

test("a heading inside another ends the first one", () => {
  const { headings } = parsePage("<h1><div>One<h2>Two</h2></div></h1>");
  assert.deepEqual(
    headings.map(({ text }) => text),
    ["One", "Two"],
  );
});

test("survives broken HTML", () => {
  const broken = ["", "<", "a < b", "<div", "</p></p>", "<script>open", "<!--", "<a href='x>y", "<![CDATA[x"];
  for (const html of broken) assert.doesNotThrow(() => parsePage(html), html);
});
