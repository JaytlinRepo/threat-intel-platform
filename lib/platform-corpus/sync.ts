import { downloadCorpusMembers } from "./download";
import {
  markCorpusSyncFailed,
  replaceCorpusSnapshot,
  type CorpusDb,
} from "./repository";
import {
  CORPUS_SOURCE_URL,
  PLATFORM_CORPUS_IDS,
  type PlatformCorpusId,
} from "./types";

export type CorpusSyncResult = {
  corpusId: PlatformCorpusId;
  ok: boolean;
  memberCount: number;
  error?: string;
};

export async function syncOneCorpus(
  corpusId: PlatformCorpusId,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  db?: CorpusDb
): Promise<CorpusSyncResult> {
  const sourceUrl = CORPUS_SOURCE_URL[corpusId];
  try {
    const members = await downloadCorpusMembers(corpusId, signal, fetchImpl);
    if (members.length === 0) {
      throw new Error(`${corpusId} download returned 0 members`);
    }
    const snapshottedAt = new Date();
    await replaceCorpusSnapshot(
      {
        corpusId,
        sourceUrl,
        snapshottedAt,
        members,
      },
      db
    );
    return { corpusId, ok: true, memberCount: members.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await markCorpusSyncFailed(corpusId, sourceUrl, message, db).catch(() => undefined);
    return { corpusId, ok: false, memberCount: 0, error: message };
  }
}

/** Ingest all Class A corpora. Failures are isolated per corpus. */
export async function syncAllClassACorpora(
  signal?: AbortSignal,
  fetchImpl?: typeof fetch,
  db?: CorpusDb
): Promise<CorpusSyncResult[]> {
  const results: CorpusSyncResult[] = [];
  for (const corpusId of PLATFORM_CORPUS_IDS) {
    if (signal?.aborted) break;
    results.push(await syncOneCorpus(corpusId, signal, fetchImpl ?? fetch, db));
  }
  return results;
}
