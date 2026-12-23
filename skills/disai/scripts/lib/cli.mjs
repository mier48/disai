import { parseArgs } from "node:util";
import { UserError } from "./errors.mjs";

/**
 * Parses the arguments and turns Node's errors into ones the user can act on.
 * Defaults are applied here because `parseArgs` ignores them before Node 18.11.
 */
export function parseCommand(args, options, usage) {
  const defaults = Object.fromEntries(
    Object.entries(options).flatMap(([name, option]) =>
      "default" in option ? [[name, option.default]] : [],
    ),
  );
  const accepted = Object.fromEntries(Object.entries(options).map(([name, { type }]) => [name, { type }]));
  try {
    const { values, positionals } = parseArgs({
      args,
      options: { ...accepted, help: { type: "boolean", short: "h" } },
      allowPositionals: true,
    });
    return { values: { ...defaults, ...values }, positionals };
  } catch (error) {
    throw new UserError(`${error.message}\n\n${usage}`);
  }
}

/** Runs a command. User errors print their message; anything else keeps its stack trace. */
export async function runCommand(main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof UserError ? error.message : error);
    process.exitCode = 1;
  }
}
