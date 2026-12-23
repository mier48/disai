// Address helpers. Pages are untrusted, so nothing here throws on a malformed one.

import { isIP } from "node:net";

export const MAX_URL_LENGTH = 2048;

const LOOPBACK_HOST = /^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\]|.+\.localhost|.+\.test)$/;
const PRIVATE_IPV4 =
  /^(?:0|10|127)\.|^169\.254\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[01])\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./;
const PRIVATE_IPV6 = /^\[(?:::|f[cd]|fe[89ab])/;
const PRIVATE_NAME = /\.(?:local|internal|lan|home|corp)$/;
const UNRESERVED = /[A-Za-z0-9._~-]/;

export const isWebAddress = (text) => /^https?:\/\//i.test(text);

/** Resolves an address, or returns null when it is not a valid one. */
export function resolveUrl(href, base) {
  try {
    return new URL(href, base);
  } catch {
    return null;
  }
}

export function safeDecodeUri(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Writes equivalent paths the same way: "/café" and "/caf%c3%a9" match, while an encoded
 * slash stays different from a real one.
 */
export function normalizePath(path) {
  const encoded = path.replace(/[^\u0021-\u007e]+/g, (text) =>
    encodeURIComponent(text.replace(/\p{Surrogate}/gu, "\ufffd")),
  );
  return encoded.replace(/%[0-9a-f]{2}/gi, (triplet) => {
    const character = String.fromCharCode(parseInt(triplet.slice(1), 16));
    return UNRESERVED.test(character) ? character : triplet.toUpperCase();
  });
}

/** The host without the final dot of a fully qualified name, so "localhost." is "localhost". */
const hostOf = (url) => new URL(url).hostname.replace(/\.+$/, "");

/** Whether an address is this machine. */
export const isLoopback = (url) => LOOPBACK_HOST.test(hostOf(url));

/**
 * Whether an address belongs to this machine or a private network. It looks at the name and the
 * literal address: a public name that resolves to a private one is not detected.
 */
export function isPrivateAddress(url) {
  const host = hostOf(url);
  if (LOOPBACK_HOST.test(host)) return true;
  if (isIP(host)) return PRIVATE_IPV4.test(host); // "10.example.com" is a name, not an address
  return PRIVATE_IPV6.test(host) || PRIVATE_NAME.test(host) || !/[.:]/.test(host);
}

/** A public page must not lead the audit into the private network of whoever runs it. */
export const isUnsafeMove = (from, to) => isPrivateAddress(to) && !isPrivateAddress(from);
