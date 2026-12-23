import assert from "node:assert/strict";
import { test } from "node:test";
import { auditPage } from "../skills/disai/scripts/lib/audit-page.mjs";
import { diffBlocks, highlightChanges } from "../skills/disai/scripts/lib/diff.mjs";

const blocks = (...pairs) => pairs.map(([tag, text]) => ({ tag, text }));
const texts = ({ changes }) => changes.map(([before, after]) => [before?.text ?? null, after?.text ?? null]);

test("leaves out what did not change", () => {
  const before = blocks(["h1", "Taller"], ["p", "Igual"], ["p", "Viejo"]);
  const after = blocks(["h1", "Taller"], ["p", "Igual"], ["p", "Nuevo"]);
  assert.deepEqual(texts(diffBlocks(before, after)), [["Viejo", "Nuevo"]]);
});

test("does not pair a button with a paragraph or a list with a button", () => {
  const before = blocks(["p", "Origen: Pitalito"], ["button", "Enviar"]);
  const after = blocks(["button", "Comprar café Huila"], ["li", "Tueste medio"]);
  assert.deepEqual(texts(diffBlocks(before, after)), [
    ["Origen: Pitalito", null],
    ["Enviar", "Comprar café Huila"],
    [null, "Tueste medio"],
  ]);
});

test("pairs a list item rewritten as a paragraph", () => {
  const changes = diffBlocks(
    blocks(["li", "Nos apasiona encontrar fugas"]),
    blocks(["p", "Buscamos la fuga sin picar"]),
  );
  assert.deepEqual(texts(changes), [["Nos apasiona encontrar fugas", "Buscamos la fuga sin picar"]]);
});

test("shows that a text changed its role", () => {
  const {
    changes: [[before, after]],
  } = diffBlocks(blocks(["h1", "12,90 €"]), blocks(["p", "12,90 €"]));
  assert.deepEqual([before.tag, after.tag], ["h1", "p"]);
});

test("pairs each rewritten text with the closest one", () => {
  const before = blocks(["p", "Revisamos frenos y ruedas"]);
  const after = blocks(["p", "Abrimos los lunes"], ["p", "Revisamos frenos y ruedas en el día"]);
  assert.deepEqual(texts(diffBlocks(before, after)), [
    [null, "Abrimos los lunes"],
    ["Revisamos frenos y ruedas", "Revisamos frenos y ruedas en el día"],
  ]);
});

test("a repeated button stays with its product", () => {
  const before = blocks(["p", "Bici roja"], ["button", "Comprar"]);
  const after = blocks(["p", "Casco"], ["button", "Comprar"], ["p", "Bici roja XL"], ["button", "Comprar"]);
  assert.deepEqual(texts(diffBlocks(before, after)), [
    [null, "Casco"],
    [null, "Comprar"],
    ["Bici roja", "Bici roja XL"],
  ]);
});

test("a change in the footer is a change", () => {
  const audit = (days) =>
    auditPage(`<h1>Taller</h1><footer>Devoluciones en ${days} días</footer>`).summary.blocks;
  assert.deepEqual(texts(diffBlocks(audit(30), audit(14))), [
    ["Devoluciones en 30 días", "Devoluciones en 14 días"],
  ]);
});

test("the score of a pair does not depend on rounding", () => {
  const before = blocks(["p", "red"], ["p", "blue bike"]);
  const after = blocks(["p", "red XL"], ["p", "blue scooter"]);
  assert.deepEqual(texts(diffBlocks(before, after)), [
    ["red", "red XL"],
    ["blue bike", "blue scooter"],
  ]);
});

test("very long pages still show a text that is repeated fewer times", () => {
  const middle = Array.from({ length: 1200 }, (_, i) => ["p", `text ${i}`]);
  const before = blocks(["p", "first"], ...middle, ["p", "twice"], ["p", "twice"], ["p", "last"]);
  const after = blocks(["p", "start"], ...middle.reverse(), ["p", "twice"], ["p", "end"]);
  const { changes, isAligned } = diffBlocks(before, after);
  assert.equal(isAligned, false);
  assert.deepEqual(texts({ changes }), [
    ["first", null],
    ["twice", null],
    ["last", null],
    [null, "start"],
    [null, "end"],
  ]);
});

test("the text of form controls is compared too", () => {
  const audit = (days) =>
    auditPage(`<input type="submit" value="Pedir en ${days} días"><textarea>Plazo: ${days}</textarea>`)
      .summary.blocks;
  assert.deepEqual(texts(diffBlocks(audit(30), audit(14))), [
    ["Pedir en 30 días", "Pedir en 14 días"],
    ["Plazo: 30", "Plazo: 14"],
  ]);
});

test("very long pages lose detail, not memory", () => {
  const long = (word) => blocks(...Array.from({ length: 5000 }, (_, i) => ["p", `${word} ${i}`]));
  const { changes, isAligned } = diffBlocks(
    [...long("a"), ...blocks(["p", "igual"])],
    [...long("b"), ...blocks(["p", "igual"])],
  );
  assert.equal(changes.length, 10_000);
  assert.equal(isAligned, false);
  const text = (word) => `${word} `.repeat(20_000).trim();
  assert.deepEqual(highlightChanges(text("a"), text("b")), [text("a"), text("b")]);
});

test("marks changed words, escapes the rest and leaves full rewrites clean", () => {
  assert.deepEqual(highlightChanges("bici <b> hoy", "bici <b> mañana"), [
    "bici &lt;b&gt; <del>hoy</del>",
    "bici &lt;b&gt; <ins>mañana</ins>",
  ]);
  assert.deepEqual(highlightChanges("uno dos tres", "cuatro cinco seis"), [
    "uno dos tres",
    "cuatro cinco seis",
  ]);
});
