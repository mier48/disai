// Reads JSON-LD blocks into a flat list of nodes.

const MAX_NODES = 2000; // in the whole page
const SCHEMA_PREFIX = /^https?:\/\/schema\.org\//;

export const typesOf = (node) =>
  [node["@type"]]
    .flat()
    .filter((type) => typeof type === "string")
    .map((type) => type.replace(SCHEMA_PREFIX, ""));

/** Adds every typed node to the list, in reading order. A list and not recursion: depth is up to the page. */
function collectNodes(root, nodes) {
  const pending = [root];
  while (pending.length && nodes.length < MAX_NODES) {
    const value = pending.pop();
    if (!value || typeof value !== "object") continue;
    if (!Array.isArray(value) && value["@type"]) nodes.push(value);
    const children = Object.values(value);
    for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
  }
}

/** Drops trailing commas outside strings, the most common mistake in hand-written JSON-LD. */
function dropTrailingCommas(text) {
  const kept = [...text];
  let isInString = false;
  let lastComma = -1; // a comma with nothing after it yet
  for (let i = 0; i < kept.length; i++) {
    const character = kept[i];
    if (isInString) {
      if (character === "\\") i++;
      else if (character === '"') isInString = false;
    } else if (character === ",") lastComma = i;
    else if (/\S/.test(character)) {
      if (lastComma >= 0 && (character === "}" || character === "]")) kept[lastComma] = "";
      isInString = character === '"';
      lastComma = -1;
    }
  }
  return kept.join("");
}

function parse(text) {
  try {
    return { value: JSON.parse(text), error: null, isReadable: true };
  } catch (error) {
    try {
      return { value: JSON.parse(dropTrailingCommas(text)), error: error.message, isReadable: true };
    } catch {
      return { value: null, error: error.message, isReadable: false };
    }
  }
}

/**
 * Returns the nodes, their types and the blocks with syntax errors. A block that only has
 * trailing commas is still read, so its other problems show up in the first audit.
 */
export function parseStructuredData(blocks) {
  const nodes = [];
  const broken = [];
  for (const block of blocks) {
    const { value, error, isReadable } = parse(block.text);
    collectNodes(value, nodes);
    if (error) broken.push({ line: block.line, error, isReadable });
  }
  return { nodes, broken, types: [...new Set(nodes.flatMap(typesOf))] };
}
