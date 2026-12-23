import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { decodeText, encodeText } from "../skills/disai/scripts/lib/encoding.mjs";
import { splitResponse } from "../skills/disai/scripts/lib/network.mjs";
import { findBlockingRule } from "../skills/disai/scripts/lib/robots.mjs";
import { collectTargets, readSitemap } from "../skills/disai/scripts/lib/targets.mjs";
import { isUnsafeMove } from "../skills/disai/scripts/lib/urls.mjs";
import { createFolder } from "./helpers.mjs";

test("splits headers from the body and skips 1xx responses", () => {
  const raw =
    "HTTP/2 103\r\nlink: x\r\n\r\nHTTP/2 200\r\nContent-Type: text/html\r\nX-Robots-Tag: noindex\r\nX-Robots-Tag: nofollow\r\n\r\n<p>a</p>\r\n\r\n<p>b</p>";
  const { status, headers, body } = splitResponse(Buffer.from(raw));
  assert.equal(status, 200);
  assert.equal(headers["x-robots-tag"], "noindex\nnofollow", "each line can name another robot");
  assert.equal(body.toString(), "<p>a</p>\r\n\r\n<p>b</p>");
});

test("decodes the declared charset, from the header or the page, and gzip", () => {
  const latin = Buffer.from("Fontanería", "latin1");
  assert.equal(decodeText(latin, "text/html; charset=ISO-8859-1"), "Fontanería");
  const page = Buffer.from('<meta charset="iso-8859-1"><p>Fontanería</p>', "latin1");
  assert.match(decodeText(page), /Fontanería/);
  assert.equal(decodeText(Buffer.from("Fontanería"), "text/html; charset=made-up"), "Fontanería");
  assert.equal(decodeText(gzipSync("<urlset>")), "<urlset>");
});

const url = (path) => `https://a.es${path}`;

test("robots.txt: the longest rule wins and Allow wins a tie", () => {
  const text =
    "User-agent: *\nDisallow: /private\nAllow: /private/public\nDisallow: /*.pdf$\nDisallow: /x\nAllow: /x";
  assert.equal(findBlockingRule(text, url("/private/a")), "/private");
  assert.equal(findBlockingRule(text, url("/private/public/a")), null);
  assert.equal(findBlockingRule(text, url("/a/b.pdf")), "/*.pdf$");
  assert.equal(findBlockingRule(text, url("/a/b.pdf?x=1")), null);
  assert.equal(findBlockingRule(text, url("/x")), null);
});

test("robots.txt: the Googlebot group replaces the general one", () => {
  const text =
    "User-agent: *\nDisallow: /\n\nUser-agent: Googlebot\nUser-agent: Bingbot\nDisallow: /admin # internal";
  assert.equal(findBlockingRule(text, url("/")), null);
  assert.equal(findBlockingRule(text, url("/admin")), "/admin");
  assert.equal(findBlockingRule(text, url("/"), "otherbot"), "/");
});

test("robots.txt: accented paths, old line endings and wildcards", () => {
  const blocks = (rule, path) => findBlockingRule(`User-agent: *\rDisallow: ${rule}`, url(path)) === rule;
  assert.ok(blocks("/café", "/caf%C3%A9"));
  assert.ok(blocks("/caf%c3%a9", "/café"));
  assert.ok(!blocks("/a/b", "/a%2Fb"), "an encoded slash is not a slash");
  assert.ok(blocks("/a*b*c", "/a-b-c-d"));
  assert.ok(blocks("/a*b$", "/ab-b"));
  assert.ok(!blocks("/a*b$", "/ab-c"));
  assert.ok(!blocks("/a*ab$", "/ab"), "two pieces cannot share a letter");
});

test("reads the addresses of a sitemap, without the commented ones", () => {
  const xml =
    "<urlset><!-- <loc>https://a.es/old</loc> --><url><loc> https://a.es/?a=1&amp;b=2 </loc></url><url><loc><![CDATA[https://a.es/c]]></loc></url></urlset>";
  assert.deepEqual(readSitemap(xml).locations, ["https://a.es/?a=1&b=2", "https://a.es/c"]);
  const literal =
    "<!-- <sitemapindex> --><urlset><loc><![CDATA[https://a.es/?a=1&amp;b[]=2]]></loc></urlset>";
  assert.deepEqual(readSitemap(literal), { isIndex: false, locations: ["https://a.es/?a=1&amp;b[]=2"] });
  assert.equal(readSitemap("<sitemapindex><loc>https://a.es/1.xml</loc></sitemapindex>").isIndex, true);
});

test("a sitemap cannot name local files, and repeated pages do not use up the limit", async () => {
  const pages = ["draft.html", "file:///etc/hosts", "https://a.es/1", "https://a.es/1", "https://a.es/2"];
  const xml = `<urlset>${pages.map((page) => `<url><loc>${page}</loc></url>`).join("")}</urlset>`;
  const folder = createFolder({ "sitemap.xml": xml, "draft.html": "secret" });
  const { targets, notes } = await collectTargets([join(folder, "sitemap.xml")], 2);
  assert.deepEqual(targets, ["https://a.es/1", "https://a.es/2"]);
  assert.deepEqual(notes, []);
});

test("a public page may not lead into a private network", () => {
  const hosts = [
    "127.0.0.1:8080",
    "localhost",
    "localhost.",
    "10.0.0.5",
    "192.168.1.1",
    "172.20.0.1",
    "169.254.169.254",
    "[::1]",
  ];
  for (const host of [...hosts, "[fd00::1]", "[::ffff:10.0.0.1]", "2130706433", "router.local", "intranet"]) {
    assert.ok(isUnsafeMove("https://a.es/", `http://${host}/`), host);
  }
  assert.ok(
    isUnsafeMove("https://10.example.org/", "http://10.0.0.5/"),
    "a name that starts like an address",
  );
  for (const host of ["b.es", "10.b.es", "172.32.0.1", "11.0.0.1", "[2606:4700::1]"]) {
    assert.ok(!isUnsafeMove("https://a.es/", `https://${host}/`), host);
  }
  assert.ok(
    !isUnsafeMove("http://localhost:3000/", "http://localhost:4000/"),
    "a local audit may stay local",
  );
});

test("marks UTF-8 text that declares another charset, so it reads back the same", () => {
  const page = '<meta charset="iso-8859-1"><p>Café</p>';
  assert.equal(decodeText(encodeText(page)), page);
  const [plain, declared] = ["<p>Café</p>", '<meta charset="utf-8"><p>Café</p>'];
  assert.equal(encodeText(plain).toString(), `\ufeff${plain}`, "without a charset, browsers guess");
  assert.equal(encodeText(declared).toString(), declared);
});

test("robots.txt: versions in the agent, and the longest rule once written the same way", () => {
  const versioned = "User-agent: Googlebot/1.2\nDisallow: /";
  assert.equal(findBlockingRule(versioned, url("/a")), "/");
  const mixed = "User-agent: *\nDisallow: /caf%C3%A9\nAllow: /café/x";
  assert.equal(findBlockingRule(mixed, url("/café/x")), null);
  assert.equal(findBlockingRule(mixed, url("/café/y")), "/caf%C3%A9");
});

test("robots.txt: an empty Disallow or an empty file blocks nothing", () => {
  assert.equal(findBlockingRule("User-agent: *\nDisallow:", url("/")), null);
  assert.equal(findBlockingRule("", url("/")), null);
});
