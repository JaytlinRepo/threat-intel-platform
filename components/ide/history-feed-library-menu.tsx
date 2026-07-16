"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, History, Loader2, Plus, Rss, Search, Trash2, BookMarked } from "lucide-react";
import {
  ideAddCustomFeedAction,
  ideDiscoverFeedsByPhraseAction,
  ideGetFeedLibraryAction,
  ideProbeFeedUrlAction,
  ideRemoveCustomFeedAction,
  ideToggleFeedLibraryFeedAction,
} from "@/lib/ide/feed-library-actions";
import { searchFeedLibraryCatalog } from "@/lib/ide/feed-library-catalog";
import type { ThreatIntelRssFeed } from "@/lib/feeds/threat-intel-rss-feeds";
import {
  useIdePanelLayout,
  type IdeSidebarView,
} from "@/components/ide/ide-panel-layout-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const VIEW_LABEL: Record<IdeSidebarView, string> = {
  history: "History",
  feed_library: "Feed library",
  skills: "Skills",
};

type DiscoverCandidate = ThreatIntelRssFeed & { source?: "catalog" | "web" };

function looksLikeFeedInputUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  // bare host / path that isn't a multi-word phrase
  if (/\s/.test(trimmed)) return false;
  return /^(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?$/i.test(trimmed);
}

/**
 * Sidebar header title + view switcher. Choosing a view replaces the left rail.
 * Feed library only appears after the connector is connected under Account → Connections.
 */
export function HistorySidebarHeader() {
  const { sidebarView, setSidebarView } = useIdePanelLayout();
  const [feedLibraryConnected, setFeedLibraryConnected] = useState(false);

  const refreshFeedLibraryConnected = useCallback(async () => {
    try {
      const state = await ideGetFeedLibraryAction();
      setFeedLibraryConnected(state.connected);
      if (!state.connected && sidebarView === "feed_library") {
        setSidebarView("history");
      }
    } catch {
      setFeedLibraryConnected(false);
      if (sidebarView === "feed_library") setSidebarView("history");
    }
  }, [sidebarView, setSidebarView]);

  useEffect(() => {
    void refreshFeedLibraryConnected();
  }, [refreshFeedLibraryConnected]);

  const menuTitle = feedLibraryConnected
    ? "History, Feed library, or Skills"
    : "History or Skills";

  return (
    <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
      <div className="min-w-0 text-[11px] uppercase tracking-[0.14em] text-foreground/50">
        {VIEW_LABEL[sidebarView]}
      </div>
      <DropdownMenu
        onOpenChange={(open) => {
          if (open) void refreshFeedLibraryConnected();
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Switch sidebar view"
            title={menuTitle}
            className="inline-flex h-5 w-5 items-center justify-center rounded text-foreground/65 transition-colors hover:bg-foreground/[0.06] hover:text-foreground/80 data-[state=open]:bg-foreground/[0.06] dark:bg-black/40"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="z-[100] min-w-[10.5rem] border-foreground/10 bg-popover p-1 text-foreground shadow-xl"
        >
          <DropdownMenuItem
            className="cursor-pointer gap-2 text-[12px] focus:bg-foreground/[0.06] dark:bg-black/40 focus:text-foreground"
            onSelect={() => setSidebarView("history")}
          >
            <History className="h-3.5 w-3.5 opacity-70" />
            History
            {sidebarView === "history" ? <Check className="ml-auto h-3.5 w-3.5" /> : null}
          </DropdownMenuItem>
          {feedLibraryConnected ? (
            <DropdownMenuItem
              className="cursor-pointer gap-2 text-[12px] focus:bg-foreground/[0.06] dark:bg-black/40 focus:text-foreground"
              onSelect={() => setSidebarView("feed_library")}
            >
              <Rss className="h-3.5 w-3.5 opacity-70" />
              Feed library
              {sidebarView === "feed_library" ? <Check className="ml-auto h-3.5 w-3.5" /> : null}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            className="cursor-pointer gap-2 text-[12px] focus:bg-foreground/[0.06] dark:bg-black/40 focus:text-foreground"
            onSelect={() => setSidebarView("skills")}
          >
            <BookMarked className="h-3.5 w-3.5 opacity-70" />
            Skills
            {sidebarView === "skills" ? <Check className="ml-auto h-3.5 w-3.5" /> : null}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Full-rail Feed library search + include list (replaces History when selected). */
export function HistoryFeedLibraryPanel() {
  const [query, setQuery] = useState("");
  const [connected, setConnected] = useState<boolean | null>(null);
  const [includedFeedIds, setIncludedFeedIds] = useState<string[]>([]);
  const [customFeeds, setCustomFeeds] = useState<ThreatIntelRssFeed[]>([]);
  const [candidates, setCandidates] = useState<DiscoverCandidate[]>([]);
  const [busyFeedId, setBusyFeedId] = useState<string | null>(null);
  const [findBusy, setFindBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const applyState = useCallback(
    (state: {
      connected: boolean;
      includedFeedIds: string[];
      customFeeds: ThreatIntelRssFeed[];
    }) => {
      setConnected(state.connected);
      setIncludedFeedIds(state.includedFeedIds);
      setCustomFeeds(state.customFeeds);
    },
    []
  );

  const refreshState = useCallback(async () => {
    try {
      const state = await ideGetFeedLibraryAction();
      applyState(state);
      setReady(true);
      return state.connected;
    } catch {
      setConnected(false);
      setIncludedFeedIds([]);
      setCustomFeeds([]);
      setReady(true);
      return false;
    }
  }, [applyState]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const { yourFeeds, libraryFeeds } = useMemo(() => {
    const included = new Set(includedFeedIds);
    const customIds = new Set(customFeeds.map((feed) => feed.id));
    const filterQuery = looksLikeFeedInputUrl(query) ? "" : query.trim();
    const annotate = (feed: ThreatIntelRssFeed) => ({
      ...feed,
      included: included.has(feed.id),
      isCustom: customIds.has(feed.id),
    });

    // Your feeds: always every included feed (ignore browse search so the set stays visible).
    const yours = searchFeedLibraryCatalog("", customFeeds)
      .filter((feed) => included.has(feed.id))
      .map(annotate);

    // Library: catalog + custom; search filters here. Included rows stay in Your feeds only.
    const library = searchFeedLibraryCatalog(filterQuery, customFeeds)
      .filter((feed) => !included.has(feed.id))
      .map(annotate);

    return { yourFeeds: yours, libraryFeeds: library };
  }, [query, includedFeedIds, customFeeds]);

  async function toggleFeed(feedId: string, include: boolean) {
    setBusyFeedId(feedId);
    setIncludedFeedIds((previous) =>
      include
        ? [...new Set([...previous, feedId])]
        : previous.filter((id) => id !== feedId)
    );
    try {
      const next = await ideToggleFeedLibraryFeedAction(feedId, include);
      applyState(next);
    } catch {
      await refreshState();
    } finally {
      setBusyFeedId(null);
    }
  }

  async function removeCustom(feedId: string) {
    setBusyFeedId(feedId);
    try {
      const next = await ideRemoveCustomFeedAction(feedId);
      applyState(next);
      setStatusMessage("Removed custom feed.");
    } catch {
      await refreshState();
    } finally {
      setBusyFeedId(null);
    }
  }

  async function addFeed(feed: ThreatIntelRssFeed) {
    setBusyFeedId(feed.id);
    setStatusMessage(null);
    try {
      const result = await ideAddCustomFeedAction(feed);
      if (!result.ok) {
        setStatusMessage(result.message);
        return;
      }
      applyState(result.state);
      setCandidates((previous) => previous.filter((row) => row.url !== feed.url));
      setQuery("");
      setStatusMessage(`Added ${feed.label}.`);
    } catch {
      setStatusMessage("Could not save that feed.");
    } finally {
      setBusyFeedId(null);
    }
  }

  async function acceptCandidate(feed: DiscoverCandidate) {
    if (feed.source === "catalog") {
      await toggleFeed(feed.id, true);
      setCandidates((previous) => previous.filter((row) => row.url !== feed.url));
      setStatusMessage(`Included ${feed.label}.`);
      return;
    }
    await addFeed(feed);
  }

  async function findFeeds() {
    const raw = query.trim();
    if (raw.length < 2) {
      setStatusMessage("Enter a phrase or paste a feed/site URL.");
      return;
    }
    setFindBusy(true);
    setStatusMessage(null);
    setCandidates([]);
    try {
      if (looksLikeFeedInputUrl(raw)) {
        const result = await ideProbeFeedUrlAction(raw);
        if (!result.ok) {
          setStatusMessage(result.message);
          return;
        }
        if (result.mode === "feed") {
          await addFeed(result.feed);
          return;
        }
        setCandidates(result.candidates.map((feed) => ({ ...feed, source: "web" as const })));
        setStatusMessage(
          result.candidates.length === 1
            ? "Found a feed — click to add."
            : `Found ${result.candidates.length} feeds — pick one.`
        );
        return;
      }

      const result = await ideDiscoverFeedsByPhraseAction(raw);
      if (!result.ok) {
        setStatusMessage(result.message);
        return;
      }
      setCandidates(result.candidates);
      setStatusMessage(result.message);
    } catch {
      setStatusMessage("Could not find feeds. Try another phrase or URL.");
    } finally {
      setFindBusy(false);
    }
  }

  if (ready && connected === false) {
    return (
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-1 py-1">
        <p className="text-[12px] leading-snug text-foreground/65">
          Connect Feed library under Account → Connections.
        </p>
        <Link
          href="/lookup/account/connections"
          className="inline-flex text-[12px] text-foreground/85 underline-offset-2 hover:underline"
        >
          Open Connections
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-2 shrink-0 space-y-1">
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            void findFeeds();
          }}
        >
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (statusMessage) setStatusMessage(null);
            }}
            placeholder="Search, phrase, or URL…"
            className="min-w-0 flex-1 rounded-md border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2 py-1.5 text-[12px] text-foreground outline-none placeholder:text-foreground/40 focus:border-foreground/20"
          />
          <button
            type="submit"
            disabled={findBusy || query.trim().length < 2}
            title="Find feeds"
            aria-label="Find feeds"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 text-foreground/80 hover:bg-foreground/[0.08] disabled:opacity-50"
          >
            {findBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
          </button>
        </form>
        {statusMessage ? (
          <p className="text-[11px] leading-snug text-foreground/50">{statusMessage}</p>
        ) : null}
        {candidates.length > 0 ? (
          <ul className="max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-sky-400/15 bg-sky-500/[0.05] p-1">
            {candidates.map((feed) => (
              <li key={`${feed.source ?? "web"}-${feed.url}`}>
                <button
                  type="button"
                  onClick={() => void acceptCandidate(feed)}
                  disabled={busyFeedId === feed.id}
                  className="flex w-full items-start gap-2 rounded px-1.5 py-1 text-left hover:bg-foreground/[0.05] disabled:opacity-50"
                >
                  <Plus className="mt-0.5 h-3 w-3 shrink-0 text-sky-300/80" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] text-foreground">{feed.label}</span>
                    <span className="mt-0.5 block truncate text-[10px] text-foreground/45">
                      {feed.source === "catalog" ? "catalog" : "new"} · {feed.url}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        {!ready ? (
          <div className="flex items-center gap-2 px-2 py-1.5 text-[12px] text-foreground/50">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading…
          </div>
        ) : (
          <>
            <section className="space-y-1">
              <div className="px-2 text-[11px] font-medium uppercase tracking-[0.14em] text-foreground/55">
                Your feeds
                {yourFeeds.length > 0 ? (
                  <span className="ml-1.5 font-normal text-foreground/40">{yourFeeds.length}</span>
                ) : null}
              </div>
              {yourFeeds.length === 0 ? (
                <p className="px-2 py-1 text-[12px] leading-snug text-foreground/50">
                  Nothing included yet. Check feeds in the library below — those power agent article
                  search.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {yourFeeds.map((feed) => (
                    <FeedLibraryRow
                      key={feed.id}
                      feed={feed}
                      busy={busyFeedId === feed.id}
                      onToggle={() => void toggleFeed(feed.id, false)}
                      onRemoveCustom={
                        feed.isCustom ? () => void removeCustom(feed.id) : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-1 border-t border-foreground/10 pt-3">
              <div className="px-2 text-[11px] font-medium uppercase tracking-[0.14em] text-foreground/55">
                Library
              </div>
              {libraryFeeds.length === 0 ? (
                <p className="px-2 py-1 text-[12px] text-foreground/50">
                  {query.trim() && !looksLikeFeedInputUrl(query)
                    ? "No feeds match."
                    : yourFeeds.length > 0
                      ? "All matching feeds are already in Your feeds."
                      : "No feeds match."}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {libraryFeeds.map((feed) => (
                    <FeedLibraryRow
                      key={feed.id}
                      feed={feed}
                      busy={busyFeedId === feed.id}
                      onToggle={() => void toggleFeed(feed.id, true)}
                      onRemoveCustom={
                        feed.isCustom ? () => void removeCustom(feed.id) : undefined
                      }
                    />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

type FeedLibraryRowFeed = ThreatIntelRssFeed & { included: boolean; isCustom: boolean };

function FeedLibraryRow({
  feed,
  busy,
  onToggle,
  onRemoveCustom,
}: {
  feed: FeedLibraryRowFeed;
  busy: boolean;
  onToggle: () => void;
  onRemoveCustom?: () => void;
}) {
  return (
    <li className="group flex items-start gap-0.5">
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-foreground/[0.05] disabled:opacity-50"
      >
        <span
          className={cn(
            "mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border",
            feed.included
              ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/40 dark:text-emerald-200"
              : "border-foreground/15 text-foreground/40"
          )}
        >
          {busy ? (
            <Loader2 className="h-2.5 w-2.5 animate-spin" />
          ) : feed.included ? (
            <Check className="h-2.5 w-2.5" />
          ) : (
            <Plus className="h-2.5 w-2.5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] text-foreground">{feed.label}</span>
          <span className="mt-0.5 block truncate text-[10px] text-foreground/45">
            {feed.isCustom
              ? "custom"
              : (feed.tags ?? []).slice(0, 3).join(" · ") || feed.id}
          </span>
        </span>
      </button>
      {onRemoveCustom ? (
        <button
          type="button"
          title="Remove custom feed"
          onClick={onRemoveCustom}
          disabled={busy}
          className="mt-1.5 mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-foreground/45 hover:bg-foreground/[0.06] hover:text-red-600 dark:hover:text-red-700 dark:text-red-300/80 disabled:opacity-50"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      ) : null}
    </li>
  );
}

/** @deprecated Alias for hot-reload safety — use HistorySidebarHeader. */
export const HistoryFeedLibraryMenu = HistorySidebarHeader;
