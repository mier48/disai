import assert from "node:assert/strict";
import { existsSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT, buildPage, createFolder, jsonLd, runScript } from "./helpers.mjs";

test("without arguments, shows the usage and exits with 1; with --help, exits with 0", async () => {
  for (const script of ["audit.mjs", "compare.mjs"]) {
    const [bare, help] = await Promise.all([runScript(script, []), runScript(script, ["--help"])]);
    assert.equal(bare.code, 1);
    assert.match(bare.stderr, new RegExp(`usage: node ${script}`));
    assert.equal(help.code, 0);
    assert.match(help.stdout, new RegExp(`usage: node ${script}`));
  }
});

test("rejects bad options with a clear message and no stack trace", async () => {
  const cases = [
    [["x.html", "--maximum"], /Unknown option '--maximum'/],
    [["x.html", "--max", "zero"], /whole number above 0/],
    [["x.html", "--json"], /argument missing/],
    [["missing.html"], /is not a file, a folder or an address/],
  ];
  const results = await Promise.all(cases.map(([args]) => runScript("audit.mjs", args)));
  results.forEach(({ code, stderr }, i) => {
    assert.equal(code, 1);
    assert.match(stderr, cases[i][1]);
    assert.doesNotMatch(stderr, /\n\s+at /);
  });
});

test("audits a folder, writes the JSON and compares pages", async () => {
  const folder = createFolder({
    "a.html": buildPage({ body: "<h1>Uno</h1>" }),
    "nested/b.html": buildPage({ body: "<h1>Dos</h1>" }),
    "node_modules/c.html": buildPage(),
  });
  const { code, stdout } = await runScript("audit.mjs", [folder, "--json", join(folder, "out/result.json")]);
  assert.equal(code, 0);
  assert.match(stdout, /2 pages share the title “Taller de bicicletas en Vigo \| Pedal”/);
  const { pages, siteSignals } = JSON.parse(readFileSync(join(folder, "out/result.json"), "utf8"));
  assert.equal(pages.length, 2);
  assert.ok(siteSignals.some(({ id }) => id === "duplicate-title"));
  assert.ok(!("html" in pages[0]));
});

test("--save never overwrites the original", async () => {
  const folder = createFolder({ "a.html": buildPage() });
  const args = [join(folder, "a.html"), "--save", join(folder, "original.html")];
  assert.equal((await runScript("audit.mjs", args)).code, 0);
  const second = await runScript("audit.mjs", args);
  assert.equal(second.code, 1);
  assert.match(second.stderr, /already exists/);
});

test("the report shows changes and pending facts, and escapes the HTML of the page", async () => {
  const folder = createFolder({
    "before.html": buildPage({ body: "<h1>Reparamos tu bici hoy</h1><p>Texto fijo.</p>" }),
    "after.html": buildPage({
      title: "&lt;script&gt;alert(1)&lt;/script&gt;",
      lang: "&quot;&gt;&lt;img src=x&gt;",
      head: '<link rel="canonical" href="https://[PENDING: domain]/x">',
      body: "<h1>Reparamos tu bici mañana</h1><p>Texto fijo.</p><p>Garantía de [PENDING: months]</p>",
    }),
  });
  const args = ["before.html", "after.html", "report.html"].map((name) => join(folder, name));
  const { code, stdout } = await runScript("compare.mjs", args);
  assert.equal(code, 0);
  assert.match(stdout, /facts to confirm: 2/);
  const report = readFileSync(join(folder, "report.html"), "utf8");
  assert.match(report, /<del>hoy<\/del>/);
  assert.match(report, /<ins>mañana<\/ins>/);
  assert.match(report, /<li>months <span/);
  assert.match(report, /Domain to be confirmed/);
  assert.match(report, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/, "the title is shown, escaped");
  assert.match(report, /lang="&quot;&gt;&lt;img src=x&gt;"/);
  assert.doesNotMatch(report, /<script>|<img/);
  assert.doesNotMatch(report, /Texto fijo/);
});

test("the report refuses to replace one of the pages", async () => {
  const folder = createFolder({ "a.html": buildPage(), "b.html": buildPage() });
  const [a, b] = [join(folder, "a.html"), join(folder, "b.html")];
  const { code, stderr } = await runScript("compare.mjs", [a, b, a]);
  assert.equal(code, 1);
  assert.match(stderr, /cannot replace/);
});

test("no output can replace a page, not even through a link", async () => {
  const folder = createFolder({ "a.html": buildPage(), "b.html": buildPage() });
  const [a, b, link, copy, sitemap] = ["a.html", "b.html", "link.html", "copy.html", "sitemap.xml"].map(
    (name) => join(folder, name),
  );
  symlinkSync(a, link);
  symlinkSync(folder, join(folder, "alias"));
  writeFileSync(sitemap, "<urlset><loc>https://a.invalid/</loc></urlset>");
  const original = readFileSync(a, "utf8");
  const results = await Promise.all([
    runScript("audit.mjs", [a, "--json", a]),
    runScript("audit.mjs", [a, "--json", link]),
    runScript("audit.mjs", [a, "--save", copy, "--json", copy]),
    runScript("audit.mjs", [a, "--save", copy, "--json", join(folder, "alias/copy.html")]),
    runScript("audit.mjs", [sitemap, "--json", sitemap]),
    runScript("compare.mjs", [a, b, link]),
  ]);
  for (const { code, stderr } of results) {
    assert.equal(code, 1);
    assert.match(stderr, /cannot (?:write over|replace)/);
  }
  assert.equal(readFileSync(a, "utf8"), original);
  assert.ok(!existsSync(copy));
});

test("--save keeps the bytes of a page in another charset", async () => {
  const folder = createFolder({
    "a.html": Buffer.from('<meta charset="iso-8859-1"><h1>Café</h1>', "latin1"),
  });
  const [page, copy] = [join(folder, "a.html"), join(folder, "copy.html")];
  await runScript("audit.mjs", [page, "--save", copy]);
  assert.deepEqual(readFileSync(copy), readFileSync(page));
  assert.match((await runScript("audit.mjs", [copy])).stdout, /H1: Café/);
});

test("the text of a page cannot add images, links or HTML to the Markdown report", async () => {
  const markup = jsonLd({ "@type": ["<em>Product</em>", "Product"] });
  const body = `<h1>![x](https://a.es/pixel) &lt;img src=x&gt; \`code\`</h1>${markup}`;
  const folder = createFolder({ "a.html": buildPage({ body }) });
  const { stdout } = await runScript("audit.mjs", [join(folder, "a.html")]);
  assert.match(stdout, /H1: !\[x\]\\\(https/);
  assert.match(stdout, /&lt;em>Product&lt;\/em>: name/);
  assert.doesNotMatch(stdout, /\]\(https|<img|<em>|`code`/);
});

test("examples: the original fails and the corrected one only has pending facts", async () => {
  const paths = ["service.html", "after/service.html"].map((name) => join(ROOT, "examples", name));
  const [before, after] = await Promise.all(paths.map((path) => runScript("audit.mjs", [path])));
  assert.match(before.stdout, /Signals: 2 critical/);
  assert.match(after.stdout, /Signals: 0 critical, 0 major, 0 minor/);
  assert.match(after.stdout, /Do not publish yet: 6 facts to confirm/);
});

/** A small site with redirects, a blocked page, a bot wall and broken links. */
function createSite() {
  const server = createServer((request, response) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const send = (status, type, content, headers = {}) =>
      response.writeHead(status, { "content-type": type, ...headers }).end(content);
    const locations = ["/", "/closed", "/wall"]
      .map((path) => `<url><loc>${base}${path}</loc></url>`)
      .join("");
    const routes = {
      "/robots.txt": () => send(200, "text/plain", "User-agent: *\nDisallow: /closed"),
      "/sitemap.xml": () => send(200, "application/xml", `<urlset>${locations}</urlset>`),
      "/old": () => response.writeHead(301, { location: "/middle" }).end(),
      "/moved": () => response.writeHead(301, { location: "/gone" }).end(),
      "/middle": () => response.writeHead(302, { location: "/" }).end(),
      "/": () =>
        send(
          200,
          "text/html",
          buildPage({ body: '<h1>Inicio</h1><a href="/missing">Tarifas</a><a href="/moved">Horario</a>' }),
        ),
      "/closed": () => send(200, "text/html", buildPage(), { "x-robots-tag": "noindex" }),
      "/wall": () => send(403, "text/html", "no"),
    };
    (routes[request.url] ?? (() => send(404, "text/html", "missing")))();
  });
  return server;
}

test("on a website it follows redirects and reads robots.txt, the sitemap and broken links", async (t) => {
  const server = createSite();
  const isListening = await new Promise((resolve) => {
    server.once("error", () => resolve(false)).listen(0, "127.0.0.1", () => resolve(true));
  });
  if (!isListening) return t.skip("this environment does not allow opening local ports");
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const [sitemap, chain] = await Promise.all([
      runScript("audit.mjs", [`${base}/sitemap.xml`, "--check-links"]),
      runScript("audit.mjs", [`${base}/old`]),
    ]);
    assert.match(sitemap.stdout, /`robots-blocked`/);
    assert.match(sitemap.stdout, /`noindex`/);
    assert.match(sitemap.stdout, /returns HTTP 403\. It may be blocking robots/);
    assert.match(sitemap.stdout, /404 http[^ ]+\/missing/);
    assert.match(sitemap.stdout, /404 http[^ ]+\/moved/, "a redirect to a missing page is broken");
    assert.match(chain.stdout, /Chain of 2 redirects/);
  } finally {
    server.close();
  }
});

test("--render audits what the browser paints and closes it at the end", async () => {
  // A fake Playwright: this checks how it is called, not the browser itself.
  const painted = JSON.stringify(buildPage({ body: "<h1>Taller pintado con JavaScript</h1>" }));
  const folder = createFolder({
    "app.html": buildPage({ body: '<div id="root"></div>' }),
    "package.json": "{}",
    "node_modules/playwright/index.js": `
      const tab = {
        on: () => {},
        url: () => "file:///app.html",
        goto: async () => {},
        waitForLoadState: async () => { throw new Error("never idle"); },
        content: async () => ${painted},
      };
      const context = { route: async () => {}, newPage: async () => tab, close: async () => {} };
      const browser = { newContext: async () => context, close: async () => console.error("browser closed") };
      exports.chromium = { launch: async () => browser };`,
  });
  const { code, stdout, stderr } = await runScript("audit.mjs", ["app.html", "--render"], { cwd: folder });
  assert.equal(code, 0, stderr);
  assert.match(stdout, /H1: Taller pintado con JavaScript/);
  assert.match(stderr, /browser closed/);
});

test("--render without Playwright explains how to install it", async () => {
  const folder = createFolder({ "a.html": buildPage() });
  const { code, stderr } = await runScript("audit.mjs", ["a.html", "--render"], { cwd: folder });
  assert.equal(code, 1);
  assert.match(stderr, /npm install -D playwright/);
});
