import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { ROOT, SKILL } from "./helpers.mjs";

const read = (path) => readFileSync(path, "utf8");
const LIB = join(SKILL, "scripts/lib");
const references = readdirSync(join(SKILL, "references")).filter((name) => name.endsWith(".md"));
const MARKDOWN = [
  join(ROOT, "README.md"),
  join(SKILL, "SKILL.md"),
  ...references.map((name) => join(SKILL, "references", name)),
];

test("documents only link files that exist", () => {
  for (const path of MARKDOWN) {
    const links = [...read(path).matchAll(/(?:\]\(|src=")(?!https?:|#)([^)#"]+)/g)].map(([, link]) => link);
    for (const link of links) assert.ok(existsSync(join(dirname(path), link)), `${path} links to ${link}`);
  }
});

test("the links inside the README lead to one of its headings", () => {
  const readme = read(join(ROOT, "README.md"));
  const toAnchor = (heading) =>
    heading
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .replace(/\s/g, "-");
  const anchors = [...readme.matchAll(/^#{1,3} (.+)$/gm)].map(([, heading]) => toAnchor(heading));
  for (const [, anchor] of readme.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(anchors.includes(anchor), anchor);
});

test("the skill mentions every reference", () => {
  const skill = read(join(SKILL, "SKILL.md"));
  for (const name of references) assert.ok(skill.includes(`references/${name}`), name);
});

test("the templates of structured data are valid JSON", () => {
  const blocks = [...read(join(SKILL, "references/structured-data.md")).matchAll(/```json\n([\s\S]*?)```/g)];
  assert.ok(blocks.length >= 4);
  for (const [, block] of blocks) assert.doesNotThrow(() => JSON.parse(block), block);
});

test("signals.md lists exactly the signals the code reports", () => {
  const code = [LIB, join(LIB, "rules")]
    .flatMap((folder) => readdirSync(folder).map((name) => join(folder, name)))
    .filter((path) => path.endsWith(".mjs"))
    .map(read)
    .join("\n");
  const calls =
    /\breport(?:Title)?\(\s*(?:"[^"]+",\s*)?"([a-z0-9-]+)",\s*(?:"(?:critical|major|minor)"|\w+[.(])/g;
  const created = /createSignal\("[^"]+", "([a-z0-9-]+)"/g;
  const inCode = [...code.matchAll(calls), ...code.matchAll(created)].map(([, id]) => id);

  const listed = read(join(SKILL, "references/signals.md"))
    .split("\n")
    .filter((line) => /^- `[a-z0-9-]+`(?:,|:| →| on )/.test(line))
    .flatMap((line) => [...line.split(/:| →| on /)[0].matchAll(/`([a-z0-9-]+)`/g)].map(([, id]) => id));

  assert.ok(inCode.length > 60, `only found ${inCode.length} signals in the code`);
  assert.deepEqual([...new Set(listed)].sort(), [...new Set(inCode)].sort());
});

test("the manifests agree on the name", () => {
  const manifest = JSON.parse(read(join(ROOT, ".claude-plugin/plugin.json")));
  const marketplace = JSON.parse(read(join(ROOT, ".claude-plugin/marketplace.json")));
  assert.equal(manifest.name, "disai");
  assert.equal(marketplace.plugins[0].name, manifest.name);
  assert.equal(JSON.parse(read(join(ROOT, "package.json"))).name, manifest.name);
  assert.match(read(join(SKILL, "SKILL.md")), /^---\nname: disai\n/);
});
