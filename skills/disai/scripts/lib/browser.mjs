// Optional rendering with Playwright, taken from the project being audited.

import { createRequire } from "node:module";
import { join } from "node:path";
import { assertSize } from "./encoding.mjs";
import { UserError } from "./errors.mjs";
import { REDIRECTS, joinHeaders } from "./network.mjs";
import { isUnsafeMove, isWebAddress } from "./urls.mjs";

const PACKAGES = ["playwright", "playwright-core"];
const LOAD_TIMEOUT_MS = 30_000;
const IDLE_TIMEOUT_MS = 5_000;
const NOT_INSTALLED = new Set(["ERR_MODULE_NOT_FOUND", "MODULE_NOT_FOUND"]);

async function loadPlaywright() {
  const requireFromProject = createRequire(join(process.cwd(), "package.json"));
  for (const name of PACKAGES) {
    for (const load of [() => import(name), () => requireFromProject(name)]) {
      try {
        const module = await load();
        return module.default ?? module;
      } catch (error) {
        if (!NOT_INSTALLED.has(error.code)) throw error;
      }
    }
  }
  throw new UserError(
    "--render needs Playwright. In your project: `npm install -D playwright` and then `npx playwright install chromium`",
  );
}

export async function openBrowser() {
  const { chromium } = await loadPlaywright();
  const executablePath = process.env.CHROME_PATH;
  try {
    return await chromium.launch(executablePath ? { executablePath } : {});
  } catch (error) {
    throw new UserError(`Chromium does not start: ${error.message.split("\n")[0]}`);
  }
}

/**
 * Renders a page and returns what the server said about the document shown, which is another one
 * when a script navigates.
 *
 * A public page is kept out of the private network, but not completely: the browser follows the
 * redirects of a request without asking again. That is why `--render` is only for trusted sites.
 */
export async function renderPage(browser, url) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  try {
    await context.route("**/*", (route) => {
      const target = route.request().url();
      const isUnsafe = isWebAddress(url) && isWebAddress(target) && isUnsafeMove(url, target);
      return isUnsafe ? route.abort() : route.continue();
    });
    const tab = await context.newPage();
    let shown = null;
    tab.on("response", (response) => {
      const isDocument = response.request().isNavigationRequest() && response.frame() === tab.mainFrame();
      if (isDocument && !REDIRECTS.has(response.status())) shown = response;
    });
    await tab.goto(url, { waitUntil: "load", timeout: LOAD_TIMEOUT_MS });
    // Some pages never go quiet. After a while, what is on screen is good enough.
    await tab.waitForLoadState("networkidle", { timeout: IDLE_TIMEOUT_MS }).catch(() => {});
    const html = await tab.content();
    assertSize(Buffer.byteLength(html), "the rendered page");
    const headers = shown
      ? joinHeaders((await shown.headersArray()).map(({ name, value }) => [name, value]))
      : {};
    return { url: tab.url(), status: shown?.status(), headers, html };
  } finally {
    await context.close();
  }
}
