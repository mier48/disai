// Asks every internal link whether it answers, following its redirects.

import { createSignal } from "./audit-page.mjs";
import { mapWithLimit } from "./concurrency.mjs";
import { describeError } from "./errors.mjs";
import { fetchPage } from "./network.mjs";
import { isWebAddress } from "./urls.mjs";

const MAX_LINKS = 100;
const MAX_LISTED = 20;
const CONCURRENCY = 5;
// Some servers refuse HEAD, so these answers are asked again with GET.
const RETRY_WITH_GET = new Set([403, 405, 501]);

async function statusOf(url) {
  try {
    const { status } = await fetchPage(url, "HEAD");
    return RETRY_WITH_GET.has(status) ? (await fetchPage(url)).status : status;
  } catch (error) {
    return describeError(error);
  }
}

const isBroken = (status) => typeof status !== "number" || status === 404 || status === 410 || status >= 500;

export async function checkInternalLinks(pages) {
  const firstSource = new Map();
  for (const { url, summary } of pages) {
    for (const link of summary.internalLinks) {
      if (isWebAddress(link) && isWebAddress(url) && !firstSource.has(link)) firstSource.set(link, url);
    }
  }
  const links = [...firstSource.keys()].slice(0, MAX_LINKS);
  const statuses = await mapWithLimit(links, CONCURRENCY, statusOf);
  const broken = links
    .map((url, i) => ({ url, status: statuses[i] }))
    .filter(({ status }) => isBroken(status));
  const signals = [];
  if (broken.length) {
    signals.push({
      ...createSignal("Links", "broken-link", "major", {
        title: "Broken internal links",
        fix: "Correct the address or remove the link",
        where: "several pages",
      }),
      count: broken.length,
      examples: broken
        .slice(0, MAX_LISTED)
        .map(({ url, status }) => `${status} ${url}, from ${firstSource.get(url)}`),
    });
  }
  return { signals, checked: links.length, total: firstSource.size };
}
