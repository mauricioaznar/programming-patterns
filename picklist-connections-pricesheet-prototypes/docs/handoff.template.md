# Picklist connections → pricesheet: portable logic handoff

One self-contained file. It describes the data model, the compatibility rules, and
the logic behind five UI prototypes, with all the reusable source code inline. It was
built against **made-up seed data** in a sandbox. Nothing here comes from a real
company schema.

## How to use this file in another session

Attach or paste this file and say what you want, for example:

> Read HANDOFF.md. Port `compat.ts` and `views.ts` into our project at `<path>`, mapped
> to our tables (`<real table names>`). Keep the behaviour tests passing. Then build
> the Explorer prototype as a `<framework>` component.

The code is plain TypeScript with no dependencies. `compat.ts` and `views.ts` don't
touch React, the DOM, the network or a database: they work on an in-memory graph.
Move them as files into a frontend, a backend, or a shared package.

---

## 1. Domain in one paragraph

**Attribute definitions** are named lists (kind `good` or `service`, data type
`dropdown` for now; `boolean`, `date` and `number` are planned). A dropdown list has
**picklist values**. Values in different lists are joined by directed
**connections**, always from an earlier list to a later one (by `sort_order`), and a
connection may skip lists. A **pricesheet** (price, currency, validity dates) picks
**at most one value per list**. Each pick goes into one of two **buckets**: it either
*constrains the price* or it *doesn't*. Both buckets must respect the connections.
Some lists are **sublists**: they only appear once *any* value is picked in a parent
list (list → list links). Sublists can nest.

Example (list names A–D, values only show the shape):

```
lists:        A ──▶ (D is a sublist of A) ──▶ B ──▶ C
connections:  val 1 → val xys → val 34          (val muy in C: nothing reaches it)
valid sheet:  val 1 → val xys → val 34
invalid:      val 1 → val xys → val muy         (no val xys → val muy connection)
```

## 2. The rules (decided, with open questions in §9)

1. **Chain rule.** Sort the picked values by list order. **Every neighbouring pair must
   have a direct connection** (earlier → later). Lists may be left empty. Skipping a
   list only works when a connection skips it.
2. **One value per list.** Picking a value in a list that already has a pick replaces
   the old one.
3. **Compatibility of a candidate** (`fit`): put the candidate into the chain and check
   only its two new neighbours, the nearest pick before it and the nearest pick after
   it. Breaks elsewhere in the chain don't count against the candidate. `blockedBy`
   says which neighbour(s) clash, which the UIs use to explain a lock.
4. **Buckets don't change the rule.** They are a per-pick flag, default `price`.
5. **Sublists.** A list with parents is shown only when at least one parent has a pick.
   Unpicking a parent **prunes** the picks of its hidden sublists, cascading down
   nested sublists. A sublist sorts right after its parent, so in the chain it sits
   between its parent and the next list.
6. **List links are inherited.** A list → list link connects every value of the first
   list to every value of the second. With `unlocks` the second is also a sublist
   (rule 5); without it, nothing is hidden. Specific value links add to inherited ones.
7. **Suggestions come from the last pick only** (`suggestNext`): the values the last
   pick in the chain connects to. Links from earlier picks are not shown.
8. **Server is the authority.** On save, reject (422) any sublist pick whose parent
   list has no pick (`orphans`), and any broken chain (`breaks`). The client runs the
   same functions for instant feedback.

## 3. Schema (PostgreSQL)

{{include server/schema.sql sql}}

## 4. Types

{{include shared/types.ts ts}}

## 5. Compatibility core — `compat.ts`

Index the graph once (adjacency sets both ways, list order, parent and child lists),
then every check is a set lookup. About 110 values and 740 connections index in
milliseconds, so loading the whole graph into the client is fine at this size.

{{include shared/compat.ts ts}}

## 6. Prototype logic — `views.ts`

Everything a screen derives, as pure functions: the draft reducer (pick, replace,
unpick, prune), buckets, grouping, Explorer neighbours, Loadout rarity and slot
counters, Wizard steps and look-ahead, Matrix counts.

{{include shared/views.ts ts}}

## 7. Behaviour tests

These pin down the rules on a 4-list, 5-value graph built from the example above.
Run them with `node --test` (via `tsx`) or port them to Jest or Vitest unchanged.

{{include shared/logic.test.ts ts}}

## 8. The five prototypes (UX spec + which functions each uses)

All five share **one draft** (`{ picks: listId → valueId, buckets: listId → bucket }`),
so a selection built in one screen can be inspected in another. Every change goes
through `togglePick`, `unpickList` or `setBucket`. Every save sends
`selectionsOf(draft)` plus name, price, currency and dates.

A **shared chain strip** shows the picks in list order, joined by `→`, or a red `✕`
where `breaks()` finds a missing connection. Price-bucket chips are filled and
non-price chips are dashed. The **save panel** has two bucket boxes (click a chip to
move it to the other box) and the sheet fields. Save is disabled while the chain is
empty or broken.

### 8.1 Explorer — traversal (the "show me what connects" view)
- **Layout:** one column per *visible* list (`visibleLists`), values stacked, the
  columns scroll sideways. A sublist column has a tinted background and a
  "↳ unlocked by <parent>" note. A parent's header says "🔒 pick to unlock <child>"
  (`lockedChildren`).
- **Focus:** hover a value to focus it, click to pick it and pin the focus. Values
  that connect *to* the focus get a blue left bar, values the focus connects *to* get
  a green right bar, everything else fades. SVG curves are drawn from the focus to
  its direct neighbours (measured from the DOM after render).
- **"Whole path" toggle:** `neighbours(ix, focus, deep=true)` uses `reach()` to
  highlight everything reachable upstream and downstream, not just direct neighbours.
- **Multi-select compatibility:** with picks present, values where
  `fit(...).ok === false` are dimmed and struck through, and their tooltip lists
  `blockedBy`. "Hide incompatible" removes them.
- **Side panel:** the focused value's "Connected from" and "Connects to" lists
  grouped by list (`groupByList`). Click focuses, double-click picks. The save panel
  sits below.
- Each value shows its in·out degree (`inc.size·out.size`) as a small badge.

### 8.2 Loadout — RPG equipment screen
- Lists are **equipment slots** and values are **items**. A pricesheet is a "build",
  price is "gold", and the buckets are "core stats (set the price)" vs. "traits".
- **Character panel:** every slot, sublists indented by `depth()`. An empty slot
  shows how many items still fit (`openCount`), red at 0. A sublist slot whose parent
  is empty is **sealed** (🔒, dashed): "sealed — equip <parent>". A level/XP bar
  shows picks ÷ visible lists.
- **Inventory grid:** the items of the selected slot. Rarity colours come from
  `rarityByList`: the least-connected items of each list are rarer. Items that fail
  `fit` (or sit in a sealed slot) are greyed out with a lock. Clicking a usable item
  equips or unequips it.
- **Item card** (on hover): rarity, "Clashes with your X (list)" from `blockedBy`,
  "Pairs after" (incoming connections) and "Unlocks" (outgoing connections).
- Flavour text is a name → `{title, glyph}` map; unknown lists fall back to the
  plain list name.

### 8.3 Wizard — step by step
- **Steps** = `wizardSteps(ix, picks)`, the visible lists plus a final
  "Review & save" step. The current step is tracked **by list id, not by index**, so
  steps can appear and disappear (sublists) without the cursor jumping.
  `resolveStep` moves on when the current step's sublist was hidden.
- Each step offers only the values that fit. Each option shows "keeps N later
  options open" (`lookAhead`, which counts the sublists the pick would unlock). Values
  that don't fit sit behind "Show N values that don't fit", with the reason.
- If the list has sublists, the step says "Picking any value here unlocks <child>".
- **Back / Skip / Next.** Skip unpicks the list (which prunes its sublists) and jumps
  to `nextStep`. Next needs a pick.

### 8.4 Matrix — data audit
- **Heat map** of `listPairCounts`, list × list, filled above the diagonal only
  (connections go forward). Cells far from the diagonal are list-skipping
  connections. Sublists are marked ↳. Clicking a cell opens that pair.
- **Value grid** for the chosen pair: rows are values of the "from" list, columns
  values of the "to" list, with ● where a connection exists, a crosshair on hover,
  and row totals from `outDegreeInto`. Clicking a header picks that value.
  Struck-through headers no longer fit the current picks.
- Below the map: a list of the list → list links.

### 8.5 3D graph — follow the chain
- Uses `3d-force-graph` (d3-force-3d + three.js), loaded on demand because it is large.
- **Layout:** one ball per value, **grouped by list**: each visible list is a cluster
  inside a labelled see-through bubble, and the clusters wind through rows of five in list order.
  The force simulation packs each cluster once, then positions are **fixed**, so
  picking never moves the graph. Bubbles with a suggestion in them are brighter.
- **Links drawn:** the chain (gold, red where broken) and the last pick's onward links
  from `suggestNext`: green = specific, blue = inherited (`isInherited`). Nothing else.
- **Clicks:** a suggestion extends the chain, an earlier pick rewinds to it
  (`truncateTo`), the last pick undoes itself, anything else explains why it isn't
  linked. The camera flies to the last pick and its suggestions.
- A side panel lists the same suggestions as buttons, so it works without the 3D view.

## 9. Open questions (confirm against the real system)

- **Direct vs. reachable.** Must neighbouring picks share a *direct* connection
  (current rule), or is a path through values in un-picked lists enough? The direct
  rule drops many lists to 0 options after 2–3 picks when skip connections are
  sparse.
- **Direction.** Are connections directed by list order (current), or undirected?
- **Specific vs. inherited links.** When two lists are linked and one value also has
  specific links, they add up (current rule). Should specific links narrow the
  inherited ones instead?
- **Sublists.** Does *any* parent unlock a child (current rule) or must *all* of them?
  Does a sublist sit right after its parent in the chain, or does it have its own
  position?
- **Non-dropdown attributes** (boolean, date, number). How do they take part in
  connections, if at all?

## 10. Integration checklist (corporate project)

1. Map the names: `attribute_definitions`, `picklist_values`,
   `picklist_value_connections`, `attribute_definition_connections`, `pricesheets`
   and `pricesheet_selections` to the real tables and columns. Only the loader that
   builds `Graph` needs to know the real names.
2. Drop `compat.ts`, `views.ts` and `types.ts` into a shared package. Port the tests
   first and keep them green.
3. **Server:** on create/update of a pricesheet, build the index and reject with
   `orphans()` then `breaks()`, exactly as in §2 rule 8. Also enforce one value per
   list in the database (primary key `(pricesheet_id, attribute_definition_id)`).
4. **Client:** load the graph once (or per relevant product line), cache it, and
   rebuild the index only when the graph changes. All interaction is then in memory.
5. **Scale check.** `fit` costs O(k log k) for k picks. `lookAhead` and `openCount`
   loop over the values of later lists, which is fine for hundreds of values. For
   thousands, memoise per draft or compute the per-list counts once per change.
6. Indexes worth having: `picklist_value_connections(from_value_id)` and
   `(to_value_id)`, plus `picklist_values(attribute_definition_id)`.
