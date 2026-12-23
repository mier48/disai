import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { MAX_BYTES } from "./encoding.mjs";
import { UserError } from "./errors.mjs";

export function readBytes(path) {
  const stats = statSync(path, { throwIfNoEntry: false });
  if (!stats?.isFile()) throw new UserError(`there is no file ${resolve(path)}`);
  if (stats.size > MAX_BYTES)
    throw new UserError(`${resolve(path)} is larger than ${MAX_BYTES / 1024 / 1024} MiB`);
  return readFileSync(path);
}

/** The real path of a file that may not exist yet, following the links of its folders. */
function realPathOf(path) {
  const target = resolve(path);
  try {
    return realpathSync(target);
  } catch {
    const folder = dirname(target);
    return folder === target ? target : join(realPathOf(folder), basename(target));
  }
}

/** Whether two paths are the same file, also through links. */
export function isSameFile(a, b) {
  if (realPathOf(a) === realPathOf(b)) return true;
  const [first, second] = [a, b].map((path) => statSync(path, { throwIfNoEntry: false }));
  return Boolean(first && second && first.ino === second.ino && first.dev === second.dev);
}

export function writeOutput(path, content, { overwrite = true } = {}) {
  const target = resolve(path);
  mkdirSync(dirname(target), { recursive: true });
  try {
    writeFileSync(target, content, { flag: overwrite ? "w" : "wx" });
  } catch (error) {
    if (error.code === "EEXIST") throw new UserError(`${target} already exists and will not be overwritten`);
    throw error;
  }
  return target;
}
