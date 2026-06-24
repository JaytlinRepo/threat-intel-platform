import type { ApiPagination } from "./types";

export const API_DEFAULT_PAGE_LIMIT = 50;
export const API_MAX_PAGE_LIMIT = 100;

export function parseApiPagination(request: Request): {
  limit: number;
  cursor?: string;
} {
  const url = new URL(request.url);
  const limit = Math.min(
    API_MAX_PAGE_LIMIT,
    Math.max(
      1,
      Number(url.searchParams.get("limit") ?? API_DEFAULT_PAGE_LIMIT) || API_DEFAULT_PAGE_LIMIT
    )
  );
  const cursor = url.searchParams.get("cursor") ?? undefined;
  return { limit, cursor };
}

export function apiPaginatedJson<T>(
  data: T[],
  page: { nextCursor?: string; hasMore: boolean },
  input: { limit: number; cursor?: string }
) {
  const pagination: ApiPagination = {
    limit: input.limit,
    cursor: input.cursor,
    nextCursor: page.nextCursor,
    hasMore: page.hasMore,
  };
  return { data, pagination };
}
