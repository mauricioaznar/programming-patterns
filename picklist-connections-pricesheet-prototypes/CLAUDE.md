# picklist-connections-pricesheet-prototypes

**This one is a prototyping tool, not a learning exercise.** Claude builds it
outright; the repo's "scaffold, don't implement" rule does not apply here. The goal
is to compare UI ideas for a schema that mirrors a corporate one, which can't be
copied in.

## Run

```
npm install
npm run dev        # API :5181 (Express + PGlite) and web :5180 (Vite + React)
npm run reseed     # wipe ./data/pg and seed again (stop dev first)
```

No Postgres install is needed. **PGlite** is Postgres compiled to WebAssembly and
runs inside the Node process. The data lives in `./data/pg`; delete that folder to
start over. The top bar has **Export JSON** (all tables) and **Reseed**.

## Schema (`server/schema.sql`)

- `attribute_definitions` holds the lists: name, kind (`good`/`service`),
  data_type (`dropdown` only for now; `boolean`/`date`/`number` planned), and
  sort_order.
- `picklist_values` holds the values of dropdown lists.
- `picklist_value_connections` holds directed edges, value → value, always from
  an earlier list to a later one. An edge may skip lists.
- `pricesheets` holds name, price, currency, valid_from and valid_to.
- `pricesheet_selections` holds at most one value per list per sheet, plus a
  bucket (`price` or `non_price`).

The seed has 9 lists (packaging goods and services), 92 values, ~410
connections and 28 sample sheets. It uses a seeded PRNG, so every reseed
produces the same data.

## The compatibility rule (`shared/compat.ts`, the only place it lives)

Sort the picked values by list order. **Every neighbouring pair must have a
direct connection.** Lists can be left empty, and a skip is allowed when an edge
skips that list. Buckets don't change the rule. `fit()` checks a candidate value
against only its two would-be neighbours. Picking a value from a list that
already has a pick replaces the old one. The API runs the same `breaks()` check
on save and answers 422 when the chain is broken.

### Open questions (assumptions to confirm with Mau)
- Does "connected" mean a **direct edge** between neighbouring picks (current
  rule), or only **reachable** through values in lists you didn't pick?
- Do edges have a direction (earlier → later list), or are they undirected?

## Prototypes (all share one draft selection, kept in localStorage)

| # | Route | Idea | Status |
| --- | --- | --- | --- |
| 1 | `/explorer` | Lists as columns. Hover to trace in- and out-edges (SVG curves), toggle the whole transitive path, incompatible values crossed out | ✅ done |
| 2 | `/loadout` | RPG: lists are equipment slots, values are items, incompatible items are locked. Rarity = few connections; buckets = core stats vs. traits | ✅ done |
| 3 | `/wizard` | One list per step, only fitting values shown, look-ahead ("keeps N later options open"), review step with buckets | ✅ done |
| 4 | `/matrix` | Heat map of list-to-list edge counts, plus a value × value grid for one pair; for auditing data gaps | ✅ done |
| – | `/sheets` | Saved pricesheets; open one into any prototype | ✅ done |

## Failures

- **Vite 8 dev server died: "Cannot find native binding … An Application
  Control policy has blocked this file."** Cause: Vite 8 bundles with rolldown,
  a native `.node` binary, and Windows Smart App Control blocks unsigned native
  modules. esbuild's binary was allowed (tsx ran fine). Fix: pin `vite@^6` and
  `@vitejs/plugin-react@^4`, which use esbuild. Check for this before upgrading
  Vite.
- **PGlite: `ENOENT mkdir …\data\pg`.** PGlite creates its data dir
  non-recursively. Fix: `mkdirSync(dirname(DATA_DIR), { recursive: true })`
  first.
- **The preview launcher ran the wrong project.** It reads the repo-root
  `.claude/launch.json`, not one inside the project folder. Fix: add an entry
  there that runs `npm run dev --prefix <project>`.

## Learnings

- With the direct-edge rule and sparse skip edges, many slots drop to 0 options
  after 2–3 picks (visible in the Loadout slot counters). That's either realistic
  or a sign the rule should be "reachable". The data shape decides which.
- Load the whole graph to the client once (~100 values, ~400 edges) and compute
  compatibility there. The server only re-checks on save. Both call the same
  module, so they can't drift apart.
