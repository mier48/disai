import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { MAX_BYTES, assertSize, decodeText } from "./encoding.mjs";
import { isLoopback, isUnsafeMove, isWebAddress, resolveUrl } from "./urls.mjs";

const USER_AGENT = "Mozilla/5.0 (compatible; seo-audit/1.0)";
const TIMEOUT_SECONDS = 15;
const MAX_REDIRECTS = 10;
const MAX_HEADER_BYTES = 256 * 1024;
// The ones curl reads. It ignores HTTP_PROXY in capitals, because a web server can set it from a request.
const PROXY_VARIABLES = {
  "https:": ["https_proxy", "HTTPS_PROXY", "all_proxy", "ALL_PROXY"],
  "http:": ["http_proxy", "all_proxy", "ALL_PROXY"],
};
export const REDIRECTS = new Set([301, 302, 303, 307, 308]);

const run = promisify(execFile);

const hasProxy = (url) => PROXY_VARIABLES[new URL(url).protocol].some((name) => process.env[name]);

/**
 * Requests an address without following redirects or stating a language, like Googlebot.
 * Node's fetch ignores the system proxy, so behind one (a company network, the Claude Code
 * sandbox) the request goes through curl, which honours it.
 */
export async function request(url, method = "GET") {
  if (!isWebAddress(url)) throw new Error(`not a web address: ${url}`);
  return hasProxy(url) && !isLoopback(url) ? requestWithCurl(url, method) : requestWithFetch(url, method);
}

function createResponse(url, status, headers, bytes) {
  return { url, status, headers, bytes, text: decodeText(bytes, headers["content-type"]) };
}

async function requestWithFetch(url, method) {
  const response = await fetch(url, {
    method,
    redirect: "manual",
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_SECONDS * 1000),
  });
  const headers = Object.fromEntries(response.headers);
  const bytes = method === "HEAD" ? Buffer.alloc(0) : await readBody(response);
  return createResponse(url, response.status, headers, bytes);
}

async function readBody(response) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.length;
    assertSize(size, "the response");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function requestWithCurl(url, method) {
  const args = [
    "--disable", // ignores the user's .curlrc, and only works in first place
    "--globoff", // brackets in an address are not a pattern
    "--silent",
    "--show-error",
    method === "HEAD" ? "--head" : "--include",
    "--suppress-connect-headers",
    "--compressed",
    ...["--proto", "=http,https"],
    ...["--max-time", String(TIMEOUT_SECONDS)],
    ...["--max-filesize", String(MAX_BYTES)],
    ...["--user-agent", USER_AGENT],
    ...["--url", url],
  ];
  try {
    const { stdout } = await run("curl", args, { maxBuffer: MAX_BYTES * 2, encoding: "buffer" });
    const { status, headers, body } = splitResponse(stdout);
    return createResponse(url, status, headers, body);
  } catch (error) {
    if (error.code === "ENOENT")
      throw new Error("a proxy is configured but curl is not installed", { cause: error });
    throw new Error(error.stderr?.toString().trim().split("\n")[0] || error.message, { cause: error });
  }
}

/**
 * Turns `[name, value]` pairs into an object. Repeated headers are joined with a comma, except
 * X-Robots-Tag: each line can name a different robot.
 */
export function joinHeaders(pairs) {
  const headers = {};
  for (const [rawName, rawValue] of pairs) {
    const name = rawName.trim().toLowerCase();
    const joiner = name === "x-robots-tag" ? "\n" : ", ";
    headers[name] = Object.hasOwn(headers, name) ? headers[name] + joiner + rawValue.trim() : rawValue.trim();
  }
  return headers;
}

/** Splits a raw HTTP response into status, headers and body, skipping 1xx responses. */
export function splitResponse(bytes) {
  let rest = bytes;
  for (;;) {
    const separator = /\r?\n\r?\n/.exec(rest.subarray(0, MAX_HEADER_BYTES).toString("latin1"));
    const headerEnd = separator ? separator.index : rest.length;
    const [statusLine, ...lines] = rest.subarray(0, headerEnd).toString("utf8").split(/\r?\n/);
    const body = separator ? rest.subarray(headerEnd + separator[0].length) : Buffer.alloc(0);
    const status = Number(/^HTTP\/\S+\s+(\d{3})/.exec(statusLine)?.[1] ?? 0);
    if (!status) throw new Error("the response has no headers");
    if (status < 200 && body.length) {
      rest = body;
      continue;
    }
    const pairs = lines
      .map((line) => [line, line.indexOf(":")])
      .filter(([, colon]) => colon > 0)
      .map(([line, colon]) => [line.slice(0, colon), line.slice(colon + 1)]);
    return { status, headers: joinHeaders(pairs), body };
  }
}

/** Follows redirects by hand, to report the chain and keep a public page out of private networks. */
export async function fetchPage(url, method = "GET") {
  const redirects = [];
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await request(current, method);
    const { location } = response.headers;
    if (!REDIRECTS.has(response.status) || !location) return { ...response, redirects };
    const next = resolveUrl(location, current);
    if (!next || !isWebAddress(next.href))
      throw new Error(`redirects to an address that is not valid: ${location}`);
    if (isUnsafeMove(current, next.href)) throw new Error(`redirects to a private network: ${next.host}`);
    redirects.push({ status: response.status, url: current });
    current = next.href;
  }
  throw new Error(`more than ${MAX_REDIRECTS} redirects`);
}
