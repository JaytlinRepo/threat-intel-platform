/**
 * Client-side abort plumbing for an agent turn. A Next.js server action's POST
 * can't be transport-aborted from the client, so instead we (a) stop the client
 * from *waiting* on an in-flight step and (b) — crucially — never fire the next
 * step (the expensive LLM synthesis) once the user has cancelled. `raceAbort`
 * short-circuits on `signal.aborted` BEFORE invoking `run`, so a guarded call
 * skips its server action entirely when the turn is already aborted.
 */

export class AgentAbortError extends Error {
  constructor() {
    super("agent turn aborted");
    this.name = "AgentAbortError";
  }
}

export function isAgentAbort(err: unknown): boolean {
  return (
    err instanceof AgentAbortError ||
    (err instanceof Error && err.name === "AbortError")
  );
}

/**
 * Reject the moment `signal` aborts; otherwise settle with `run()`. If the
 * signal is already aborted, `run` is NOT invoked — that's what saves the
 * downstream call when the user has cancelled mid-turn.
 */
export function raceAbort<T>(run: () => Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new AgentAbortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new AgentAbortError());
    signal.addEventListener("abort", onAbort, { once: true });
    run().then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}
