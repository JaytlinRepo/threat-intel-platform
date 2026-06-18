// Generic workbench list column visibility, order, and persistence.

export const WORKBENCH_LIST_PAGE_SIZE = 25;

export interface WorkbenchColumnConfig<T extends string> {
  order: readonly T[];
  labels: Record<T, string>;
  defaultVisible: readonly T[];
  storageKey: string;
  requiredColumn: T;
}

export function createWorkbenchColumnStore<T extends string>(config: WorkbenchColumnConfig<T>) {
  const orderSet = new Set<string>(config.order);

  function isColumnId(v: string): v is T {
    return orderSet.has(v);
  }

  function normalize(raw: unknown): T[] {
    if (!Array.isArray(raw)) return [...config.defaultVisible];

    const seen = new Set<T>();
    const picked: T[] = [];
    for (const item of raw) {
      if (typeof item !== "string" || !isColumnId(item) || seen.has(item)) continue;
      seen.add(item);
      picked.push(item);
    }

    if (!picked.includes(config.requiredColumn)) {
      picked.unshift(config.requiredColumn);
    }
    if (picked.length === 0) return [...config.defaultVisible];
    return picked;
  }

  function load(): T[] {
    if (typeof window === "undefined") return [...config.defaultVisible];
    try {
      const raw = window.localStorage.getItem(config.storageKey);
      if (!raw) return [...config.defaultVisible];
      return normalize(JSON.parse(raw));
    } catch {
      return [...config.defaultVisible];
    }
  }

  function save(columns: T[]): void {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(config.storageKey, JSON.stringify(columns));
  }

  function toggle(visible: T[], id: T): T[] {
    if (id === config.requiredColumn) return visible;
    if (visible.includes(id)) {
      const next = visible.filter((c) => c !== id);
      return next.length > 0 ? next : [config.requiredColumn];
    }
    const set = new Set([...visible, id]);
    return config.order.filter((c) => set.has(c));
  }

  function move(visible: T[], id: T, direction: "up" | "down"): T[] {
    if (id === config.requiredColumn) return visible;
    const idx = visible.indexOf(id);
    if (idx < 0) return visible;
    const swap = direction === "up" ? idx - 1 : idx + 1;
    if (swap < 0 || swap >= visible.length) return visible;
    if (visible[swap] === config.requiredColumn) return visible;
    const next = [...visible];
    [next[idx], next[swap]] = [next[swap]!, next[idx]!];
    return next;
  }

  return {
    ...config,
    isColumnId,
    normalize,
    load,
    save,
    toggle,
    move,
  };
}

export type WorkbenchColumnStore<T extends string> = ReturnType<typeof createWorkbenchColumnStore<T>>;
