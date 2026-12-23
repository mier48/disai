// Reads robots.txt the way Googlebot does: the most specific group for the agent, and in it
// the longest rule. Allow wins a tie.

import { normalizePath } from "./urls.mjs";

export const MAX_ROBOTS_BYTES = 500 * 1024; // Google ignores the rest

/** "Googlebot/1.2" and "Googlebot*" are Googlebot. */
const agentOf = (value) =>
  value.startsWith("*") ? "*" : (/^[a-z_-]*/i.exec(value)?.[0] ?? "").toLowerCase();

export function parseRobots(text) {
  const groups = [];
  let group = null;
  let isReadingAgents = false;
  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (field === "user-agent") {
      if (!isReadingAgents) groups.push((group = { agents: [], rules: [] }));
      group.agents.push(agentOf(value));
      isReadingAgents = true;
    } else if (field === "allow" || field === "disallow") {
      isReadingAgents = false;
      if (group && value) {
        group.rules.push({ allows: field === "allow", source: value, path: normalizePath(value) });
      }
    }
  }
  return groups;
}

/** Matches "*" and a final "$" by looking for each piece in turn, without regular expressions. */
function matchesPath(rule, path) {
  const isAnchored = rule.endsWith("$");
  const [first, ...rest] = (isAnchored ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(first)) return false;
  const last = isAnchored ? rest.pop() : undefined;
  let position = first.length;
  for (const piece of rest) {
    const found = path.indexOf(piece, position);
    if (found < 0) return false;
    position = found + piece.length;
  }
  if (!isAnchored) return true;
  if (last === undefined) return position === path.length;
  return path.length - last.length >= position && path.endsWith(last);
}

/** Returns the rule that keeps this agent out of the address, or null if it may enter. */
export function findBlockingRule(text, url, agent = "googlebot") {
  const { pathname, search } = new URL(url);
  const path = normalizePath(pathname + search);
  const groups = parseRobots(text);
  const ownGroups = groups.filter((group) => group.agents.includes(agent.toLowerCase()));
  const applicable = ownGroups.length ? ownGroups : groups.filter((group) => group.agents.includes("*"));
  const [winner] = applicable
    .flatMap((group) => group.rules)
    .filter((rule) => matchesPath(rule.path, path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allows) - Number(a.allows));
  return winner && !winner.allows ? winner.source : null;
}
