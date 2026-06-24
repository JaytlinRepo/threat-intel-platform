import { apiBadRequest } from "./errors";

export async function parseApiJsonBody<T>(request: Request): Promise<T | Response> {
  try {
    return (await request.json()) as T;
  } catch {
    return apiBadRequest("Request body must be valid JSON.");
  }
}
