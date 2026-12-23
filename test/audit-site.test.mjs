import assert from "node:assert/strict";
import { test } from "node:test";
import { auditPage } from "../skills/disai/scripts/lib/audit-page.mjs";
import { auditSite } from "../skills/disai/scripts/lib/audit-site.mjs";
import { buildPage } from "./helpers.mjs";

test("finds repeated titles, near duplicates and pages nobody links to", () => {
  const text = Array.from({ length: 90 }, (_, i) => `palabra${i}`).join(" ");
  const audit = (path, extra = "") =>
    auditPage(buildPage({ body: `<h1>Taller</h1><p>${text}</p>${extra}` }), { url: `https://a.es${path}` });
  const signals = auditSite([audit("/", '<a href="/vigo">Vigo</a>'), audit("/vigo"), audit("/redondela")]);
  const withId = (id) => signals.filter((signal) => signal.id === id);

  for (const id of ["duplicate-title", "duplicate-description", "duplicate-h1"]) {
    assert.equal(withId(id).length, 1, id);
    assert.equal(withId(id)[0].count, 3, id);
  }
  assert.equal(withId("near-duplicate").length, 3);
  assert.deepEqual(withId("orphan-page")[0].examples, ["https://a.es/redondela"]);
});

test("a link counts through every hop and spelling of an address", () => {
  const audit = (path, extra, body = "") => ({
    requestedUrl: `https://a.es${path}`,
    ...auditPage(buildPage({ title: `Página ${path}`, description: `Sobre ${path}`, body }), {
      url: `https://a.es${path}`,
    }),
    ...extra,
  });
  const signals = auditSite([
    audit("/", {}, '<a href="/hop">Taller</a><a href="/caf%c3%a9/#menu">Café</a>'),
    audit("/new", {
      requestedUrl: "https://a.es/old",
      redirects: [{ status: 301, url: "https://a.es/hop" }],
    }),
    audit("/café"),
  ]);
  assert.deepEqual(signals, []);
});

test("two addresses that lead to the same page are one page", () => {
  const audit = (requestedUrl, path, body = "") => ({
    requestedUrl: `https://a.es${requestedUrl}`,
    ...auditPage(buildPage({ title: `Página ${path}`, description: `Sobre ${path}`, body }), {
      url: `https://a.es${path}`,
    }),
  });
  const signals = auditSite([
    audit("/", "/", '<a href="/old">Taller</a>'),
    audit("/old", "/new"),
    audit("/new", "/new", '<a href="/more">Más</a>'),
    audit("/more", "/more"),
  ]);
  assert.deepEqual(signals, []);
});

test("a single page has nothing to compare", () => {
  assert.deepEqual(auditSite([auditPage(buildPage(), { url: "https://a.es/" })]), []);
});
