// Loads pages from a made-up web, so it also runs where local ports are closed.

import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { checkInternalLinks } from "../skills/disai/scripts/lib/check-links.mjs";
import { auditPage } from "../skills/disai/scripts/lib/audit-page.mjs";
import { decodeText } from "../skills/disai/scripts/lib/encoding.mjs";
import { createRobotsReader, loadAndAudit } from "../skills/disai/scripts/lib/load-page.mjs";
import { collectTargets } from "../skills/disai/scripts/lib/targets.mjs";
import { buildPage, createFolder } from "./helpers.mjs";

const PROXY = /^(?:https?|all)_proxy$/i;
const html = (body = "") => ({ body: buildPage({ body }), headers: { "content-type": "text/html" } });
const redirect = (location, status = 301) => ({ status, headers: { location } });

const WEB = {
  "https://a.es/": html(
    '<h1>Inicio</h1><a href="/gone">Tarifas</a><a href="/moved">Horario</a><a href="/ok">Taller</a>',
  ),
  "https://a.es/ok": html("<h1>Taller</h1>"),
  "https://a.es/moved": redirect("/gone"),
  "https://a.es/loop": redirect("/loop"),
  "https://a.es/inside": redirect("http://127.0.0.1:8080/admin"),
  "https://a.es/closed": html(),
  "https://a.es/robots.txt": redirect("/rules.txt"),
  "https://a.es/rules.txt": {
    body: "User-agent: *\nDisallow: /closed",
    headers: { "content-type": "text/plain" },
  },
  "https://b.es/": html("<h1>Inicio</h1>"),
  "https://b.es/robots.txt": { status: 503 },
  "https://b.es/pdf": { body: "%PDF", headers: { "content-type": "application/pdf" } },
  "https://b.es/wall": { status: 403 },
  "https://a.es/index.xml": {
    body: "<sitemapindex><loc>https://a.es/bad.xml</loc><loc>https://a.es/good.xml</loc></sitemapindex>",
  },
  "https://a.es/good.xml": { body: "<urlset><loc>https://a.es/</loc><loc>http://10.0.0.1/</loc></urlset>" },
};

// Each test file runs in its own process, so nothing has to be put back.
for (const name of Object.keys(process.env)) if (PROXY.test(name)) delete process.env[name];
let requestCount = 0;
globalThis.fetch = async (url) => {
  requestCount++;
  const { status = 200, headers = {}, body = "" } = WEB[url] ?? { status: 404 };
  return new Response(body, { status, headers });
};

const audit = (url, browser = null) => loadAndAudit(url, { browser, robotsFor: createRobotsReader() });
const idsOf = ({ signals }) => signals.map(({ id }) => id);

test("follows the redirects of robots.txt, and reports one that fails", async () => {
  assert.ok(idsOf(await audit("https://a.es/closed")).includes("robots-blocked"));
  assert.ok(idsOf(await audit("https://b.es/")).includes("robots-unavailable"));
  assert.ok(!idsOf(await audit("https://a.es/")).includes("robots-unavailable"));
});

test("explains why a page cannot be audited", async () => {
  const cases = {
    "https://a.es/loop": /more than 10 redirects/,
    "https://a.es/inside": /redirects to a private network: 127\.0\.0\.1:8080/,
    "https://b.es/pdf": /not an HTML page, it is application\/pdf/,
    "https://b.es/wall": /returns HTTP 403\. It may be blocking robots/,
  };
  for (const [url, reason] of Object.entries(cases)) assert.match((await audit(url)).error, reason);
});

test("a redirect to a missing page is a broken link", async () => {
  const { signals, checked, total } = await checkInternalLinks([await audit("https://a.es/")]);
  assert.deepEqual([checked, total], [3, 3]);
  assert.deepEqual(signals[0].examples, [
    "404 https://a.es/gone, from https://a.es/",
    "404 https://a.es/moved, from https://a.es/",
  ]);
});

test("a failing child sitemap does not stop the others, and private addresses are dropped", async () => {
  const { targets, notes } = await collectTargets(["https://a.es/index.xml"], 25);
  assert.deepEqual(targets, ["https://a.es/"]);
  assert.match(notes[0], /could not read https:\/\/a\.es\/bad\.xml: it returns HTTP 404/);
});

test("the pages of a public sitemap cannot be private, even below a local index", async () => {
  WEB["https://a.es/child.xml"] = {
    body: "<urlset><loc>http://10.0.0.1/admin</loc><loc>https://a.es/ok</loc></urlset>",
  };
  const index = "<sitemapindex><loc>https://a.es/child.xml</loc></sitemapindex>";
  const folder = createFolder({ "sitemap.xml": index });
  const { targets } = await collectTargets([join(folder, "sitemap.xml")], 25);
  assert.deepEqual(targets, ["https://a.es/ok"]);
});

test("an index of sitemaps that fail does not ask for all of them", async () => {
  const children = Array.from({ length: 500 }, (_, i) => `<loc>https://c.es/${i}.xml</loc>`).join("");
  WEB["https://c.es/sitemap.xml"] = { body: `<sitemapindex>${children}</sitemapindex>` };
  const before = requestCount;
  await assert.rejects(collectTargets(["https://c.es/sitemap.xml"], 1), /only the first 50 sitemaps/);
  assert.equal(requestCount - before, 51);
});

test("a copy of a page can be read without the headers of the server", async () => {
  WEB["https://a.es/latin"] = {
    body: Buffer.from("<h1>Café</h1>", "latin1"),
    headers: { "content-type": "text/html; charset=iso-8859-1" },
  };
  const { source, summary } = await audit("https://a.es/latin");
  assert.deepEqual(summary.h1, ["Café"]);
  assert.deepEqual(auditPage(decodeText(source)).summary.h1, ["Café"]);
});

/** A fake browser: `documents` are the pages the tab goes through, and `requests` what it asks for. */
function createBrowser({ documents, html, url, requests = [] }) {
  const decisions = [];
  const frame = {};
  const listeners = [];
  const tab = {
    on: (_event, listener) => listeners.push(listener),
    mainFrame: () => frame,
    goto: async () => {
      for (const { status, headers = [] } of documents) {
        const response = {
          request: () => ({ isNavigationRequest: () => true }),
          frame: () => frame,
          status: () => status,
          headersArray: async () => headers,
        };
        for (const listener of listeners) listener(response);
      }
    },
    waitForLoadState: async () => {},
    content: async () => html,
    url: () => url,
  };
  const context = {
    route: async (_pattern, handler) => {
      for (const target of requests) {
        await handler({
          request: () => ({ url: () => target }),
          abort: () => decisions.push(["abort", target]),
          continue: () => decisions.push(["continue", target]),
        });
      }
    },
    newPage: async () => tab,
    close: async () => {},
  };
  return { decisions, newContext: async () => context };
}

const LONG_PAGE = buildPage({ body: `<h1>Taller</h1><p>${"Frenos nuevos. ".repeat(40)}</p>` });

test("rendering does not hide a noindex that JavaScript removes, and blocks private requests", async () => {
  WEB["https://a.es/app"] = {
    body: buildPage({ head: '<meta name="robots" content="noindex">' }),
    headers: { "content-type": "text/html" },
  };
  const requests = ["http://192.168.1.1/admin", "https://cdn.es/app.js"];
  const documents = [{ status: 200 }];
  const browser = createBrowser({ documents, html: LONG_PAGE, url: "https://a.es/app/home", requests });
  const page = await audit("https://a.es/app", browser);
  assert.equal(page.url, "https://a.es/app/home");
  assert.equal(page.summary.robots, "noindex");
  assert.match(page.signals.find(({ id }) => id === "noindex").where, /before JavaScript removes it/);
  assert.ok(idsOf(page).includes("js-dependent"));
  assert.deepEqual(browser.decisions, [
    ["abort", "http://192.168.1.1/admin"],
    ["continue", "https://cdn.es/app.js"],
  ]);
});

test("a page that navigates with JavaScript is judged by where it ends", async () => {
  const headers = [
    { name: "X-Robots-Tag", value: "bingbot: nofollow" },
    { name: "X-Robots-Tag", value: "noindex" },
  ];
  const documents = [{ status: 200 }, { status: 302 }, { status: 404, headers }];
  const page = await audit(
    "https://a.es/ok",
    createBrowser({ documents, html: LONG_PAGE, url: "https://a.es/closed" }),
  );
  assert.equal(page.status, 404);
  for (const id of ["http-error", "noindex", "robots-blocked"]) assert.ok(idsOf(page).includes(id), id);
});
