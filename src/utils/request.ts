const REQUEST_TIMEOUT_MS = 20_000;

/** A stalled request must not hold up every alert of the check, so each gives up after a while. */
export function requestTimeout(): AbortSignal {
  return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
}
