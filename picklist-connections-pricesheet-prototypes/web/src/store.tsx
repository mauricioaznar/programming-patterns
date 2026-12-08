// App-wide state: the graph (loaded once) and the draft pricesheet selection.
// The draft is shared, so you can build a selection in one prototype and look at it in another.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api.ts';
import { breaks, fit, indexGraph, prune, visibleLists, type GraphIndex } from '../../shared/compat.ts';
import type { Bucket } from '../../shared/types.ts';

export interface Draft {
  picks: Record<number, number>; // listId -> valueId
  buckets: Record<number, Bucket>; // listId -> bucket
}

interface Store {
  ix: GraphIndex;
  draft: Draft;
  selected: number[]; // value ids
  toggle: (valueId: number) => void; // pick, replace within its list, or unpick
  unpickList: (listId: number) => void;
  setBucket: (listId: number, bucket: Bucket) => void;
  setDraft: (d: Draft) => void;
  clear: () => void;
  fits: (valueId: number) => ReturnType<typeof fit>;
  brokenPairs: [number, number][];
  visible: Set<number>; // list ids shown right now (sublists appear once a parent list has a pick)
  reload: (resetDraft?: boolean) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);
const EMPTY: Draft = { picks: {}, buckets: {} };
const KEY = 'picklist-prototypes.draft';

// The draft survives reloads (per browser). Storage can be blocked, so never let it throw.
function loadDraft(): Draft {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '') as Draft;
  } catch {
    return EMPTY;
  }
}
function saveDraft(d: Draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch { /* ignore */ }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ix, setIx] = useState<GraphIndex | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(loadDraft);
  useEffect(() => saveDraft(draft), [draft]);

  const reload = useCallback(async (resetDraft = false) => {
    try {
      const graph = await api.graph();
      const next = indexGraph(graph);
      setIx(next);
      // Drop picks that point at values the (re)seeded graph doesn't have.
      const known = new Set(graph.values.map((v) => v.id));
      setDraft((d) => resetDraft || Object.values(d.picks).some((v) => !known.has(v))
        ? EMPTY : { ...d, picks: prune(next, d.picks) });
    } catch (e) {
      setError(String(e));
    }
  }, []);
  useEffect(() => void reload(), [reload]);

  const selected = useMemo(() => Object.values(draft.picks), [draft]);

  const store = useMemo<Store | null>(() => {
    if (!ix) return null;
    const listOf = (v: number) => ix.value.get(v)!.attributeDefinitionId;
    return {
      ix, draft, selected, reload,
      setDraft: (d) => setDraft({ ...d, picks: prune(ix, d.picks) }),
      toggle: (v) =>
        setDraft((d) => {
          const l = listOf(v);
          const picks = { ...d.picks };
          if (picks[l] === v) delete picks[l];
          else picks[l] = v;
          return { picks: prune(ix, picks), buckets: { ...d.buckets, [l]: d.buckets[l] ?? 'price' } };
        }),
      unpickList: (l) =>
        setDraft((d) => {
          const picks = { ...d.picks };
          delete picks[l];
          return { ...d, picks: prune(ix, picks) };
        }),
      setBucket: (l, b) => setDraft((d) => ({ ...d, buckets: { ...d.buckets, [l]: b } })),
      clear: () => setDraft(EMPTY),
      fits: (v) => fit(ix, selected, v),
      brokenPairs: breaks(ix, selected),
      visible: visibleLists(ix, draft.picks),
    };
  }, [ix, draft, selected, reload]);

  if (error) return <div className="boot">API not reachable: {error}. Is <code>npm run dev</code> running?</div>;
  if (!store) return <div className="boot">Loading graph…</div>;
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

/** Display helpers. */
export function useNames() {
  const { ix } = useStore();
  return useMemo(() => {
    const listName = new Map(ix.graph.lists.map((l) => [l.id, l.name]));
    return {
      label: (v: number) => ix.value.get(v)?.label ?? `#${v}`,
      listOfValue: (v: number) => listName.get(ix.value.get(v)!.attributeDefinitionId)!,
      list: (l: number) => listName.get(l)!,
    };
  }, [ix]);
}
