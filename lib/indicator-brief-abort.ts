/** Thrown when brief generation is cancelled (client navigated away or request aborted). */
export class BriefGenerationAbortedError extends Error {
  constructor() {
    super("Brief generation aborted");
    this.name = "BriefGenerationAbortedError";
  }
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new BriefGenerationAbortedError();
}

export function isBriefGenerationAborted(error: unknown): boolean {
  if (error instanceof BriefGenerationAbortedError) return true;
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  return false;
}
