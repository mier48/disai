/** A problem the user can fix. The command line prints its message without a stack trace. */
export class UserError extends Error {
  name = "UserError";
}

/** The useful part of a failure. `fetch` hides it in the cause and only says "fetch failed". */
export const describeError = (error) =>
  error.message === "fetch failed"
    ? (error.cause?.code ?? error.cause?.message ?? error.message)
    : error.message;
