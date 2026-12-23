import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { auditPage } from "../skills/disai/scripts/lib/audit-page.mjs";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SKILL = join(ROOT, "skills/disai");
const COMMAND_TIMEOUT_MS = 30_000;

/** A Spanish page with nothing wrong in its head, to isolate one problem at a time. */
export const buildPage = ({
  head = "",
  body = "",
  lang = "es",
  title = "Taller de bicicletas en Vigo | Pedal",
  description = "Reparamos bicicletas de montaña y ciudad en Vigo. Trae la tuya sin cita y llévatela el mismo día.",
} = {}) =>
  `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><meta name="description" content="${description}">${head}</head><body>${body}</body></html>`;

export const jsonLd = (data) =>
  `<script type="application/ld+json">${typeof data === "string" ? data : JSON.stringify(data)}</script>`;

export const signalIds = (html, response) => auditPage(html, response).signals.map(({ id }) => id);
export const findSignal = (html, id, response) =>
  auditPage(html, response).signals.find((signal) => signal.id === id);

/** Writes files into a new temporary folder and returns its path. */
export function createFolder(files) {
  const folder = mkdtempSync(join(tmpdir(), "disai-"));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
  return folder;
}

/** Runs a script without blocking, so a server in the same test can answer it. */
export const runScript = (script, args, { cwd = ROOT } = {}) =>
  new Promise((resolve) => {
    const child = spawn(process.execPath, [join(SKILL, "scripts", script), ...args], {
      cwd,
      timeout: COMMAND_TIMEOUT_MS,
    });
    let [stdout, stderr] = ["", ""];
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
