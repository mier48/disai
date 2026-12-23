// Turns bytes into text, honouring the declared charset. Older sites still use Latin-1.

import { gunzipSync } from "node:zlib";

export const MAX_BYTES = 10 * 1024 * 1024;
const CHARSET_SCAN_BYTES = 1024;
const UTF8_MARK = Buffer.from([0xef, 0xbb, 0xbf]);

const isGzip = (bytes) => bytes[0] === 0x1f && bytes[1] === 0x8b;
const hasUtf8Mark = (bytes) => UTF8_MARK.equals(bytes.subarray(0, UTF8_MARK.length));

export function assertSize(bytes, name = "the page") {
  if (bytes > MAX_BYTES) throw new Error(`${name} is larger than ${MAX_BYTES / 1024 / 1024} MiB`);
}

function declaredCharset(bytes, contentType = "") {
  if (hasUtf8Mark(bytes)) return "utf-8";
  const fromHeader = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1];
  if (fromHeader) return fromHeader;
  const start = bytes.subarray(0, CHARSET_SCAN_BYTES).toString("latin1");
  return /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(start)?.[1];
}

export function decodeText(bytes, contentType = "") {
  const content = isGzip(bytes) ? gunzipSync(bytes, { maxOutputLength: MAX_BYTES }) : bytes;
  assertSize(content.length);
  try {
    return new TextDecoder(declaredCharset(content, contentType) ?? "utf-8").decode(content);
  } catch {
    return new TextDecoder().decode(content); // unknown charset label
  }
}

/** Writes text as UTF-8, marked as such unless the page already says so. */
export function encodeText(text) {
  const bytes = Buffer.from(text, "utf8");
  return /^utf-?8$/i.test(declaredCharset(bytes) ?? "") ? bytes : Buffer.concat([UTF8_MARK, bytes]);
}
