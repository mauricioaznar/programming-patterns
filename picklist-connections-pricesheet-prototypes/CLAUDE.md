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
npm test           # behaviour tests for shared/compat.ts + shared/views.ts
npm run handoff    # rebuild HANDOFF.md (portable single-file export)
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
- `attribute_definition_connections` holds list → list links. The child list (a
  **sublist**) only appears once any value of a parent list is picked. With
  several parents, any one of them is enough. Sublists can nest.
  Values **inherit** the link: every parent value connects to every child value.
  With `unlocks = false` it is a plain list link: inherited, but nothing is hidden.
- `app_meta` holds `seed_version`. When `SEED_VERSION` in `server/seedData.ts`
  changes, the server wipes the database and reseeds it on startup.

The seed has 9 main lists plus 4 sublists (Finish → Foil Colour, Prepress →
Proof Rounds, Fulfillment → Pallet Configuration → Pallet Label Format), 111
values, ~740 connections and 28 sample sheets, about half of which use
sublists. It uses a seeded PRNG, so every reseed produces the same data. Each
sublist is placed right after its parent in sort order. Connection odds are
measured along the main lists only, so a sublist counts as sitting next to its
parent.

## The compatibility rule (`shared/compat.ts`, the only place it lives)

Sort the picked values by list order. **Every neighbouring pair must have a
direct connection.** Lists can be left empty, and a skip is allowed when an edge
skips that list. Buckets don't change the rule. `fit()` checks a candidate value
against only its two would-be neighbours. Picking a value from a list that
already has a pick replaces the old one. The API runs the same `breaks()` check
on save and answers 422 when the chain is broken.

Sublists: `visibleLists()` returns the lists currently shown. `prune()` runs on
every pick change, so unpicking a parent also drops the picks in its sublists,
all the way down. The API rejects with 422 any pick in a sublist whose parent
list has no pick (`orphans()`). Sublist values still follow the connection rule.

How each screen shows sublists: Explorer adds the column once its parent has a
pick. Loadout shows indented slots marked "sealed" until then. Wizard adds the
step right after its parent. Matrix always shows every list, marked ↳, plus the
list of dependencies.

Suggestions (`suggestNext`) depend only on the **last pick** in the chain. Only the
3D graph uses this; the other screens still check both neighbours with `fit()`.

### Open questions (assumptions to confirm with Mau)
- Does "connected" mean a **direct edge** between neighbouring picks (current
  rule), or only **reachable** through values in lists you didn't pick?
- Do edges have a direction (earlier → later list), or are they undirected?
- **Specific vs. inherited links.** When two lists are linked and one value also has
  specific links, they add up (current rule). Should specific links narrow the
  inherited ones instead?
- Sublists: does any parent unlock the child (current rule), or must all of them?
  Is a sublist placed right after its parent in the chain, or does it have its own
  position?

## Portable export

`HANDOFF.md` is one file to attach to another session or take into the corporate
project. It holds the domain, rules, schema, UX spec per prototype, integration
checklist and open questions, with the source of `schema.sql`, `types.ts`,
`compat.ts`, `views.ts` and the tests pasted in. It is **generated**: edit
`docs/handoff.template.md` and rerun `npm run handoff`. All logic that should
port lives in `shared/` as pure functions (no React, DOM or fetch); the React
components only render what `views.ts` derives.

## Prototypes (all share one draft selection, kept in localStorage)

| # | Route | Idea | Status |
| --- | --- | --- | --- |
| 1 | `/explorer` | Lists as columns. Hover to trace in- and out-edges (SVG curves), toggle the whole transitive path, incompatible values crossed out | ✅ done |
| 2 | `/loadout` | RPG: lists are equipment slots, values are items, incompatible items are locked. Rarity = few connections; buckets = core stats vs. traits | ✅ done |
| 3 | `/wizard` | One list per step, only fitting values shown, look-ahead ("keeps N later options open"), review step with buckets | ✅ done |
| 4 | `/matrix` | Heat map of list-to-list edge counts, plus a value × value grid for one pair; for auditing data gaps | ✅ done |
| 5 | `/graph3d` | 3D force graph (d3-force-3d + three.js): values grouped in one labelled bubble per list; draws your chain plus only the last pick's onward links; click to extend, click back to rewind | ✅ done |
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
