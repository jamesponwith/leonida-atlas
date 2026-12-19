# Leonida Atlas

The GTA VI map and dataset. Every known place in Leonida, plus vehicles, robberies, missions, chapters, properties and characters. Every fact is sourced; what no source records stays `unknown`.

**https://jamesponwith.github.io/leonida-atlas/**

A static fork of [phall1/leonida-atlas](https://github.com/phall1/leonida-atlas): no backend. The page runs the same API handlers in the browser over a SQLite copy of the data (sqlite-wasm), so it hosts free on GitHub Pages. The HTTP API and MCP server still run locally with `bun run serve`.

## Data

| Type | Records |
|---|---:|
| place | 30,093 |
| robbery | 763 |
| vehicle | 440 |
| mission | 95 |
| property | 30 |
| chapter | 5 |
| character, weapon, reward, collectible, business, species, region | 675 |

Each fact is `{key, value, status, source}`, with status `confirmed`, `community-reported`, `estimated`, `speculative` or `unknown`. List responses report `coverage`: how many records actually know the field you sorted or filtered on.

## Develop

```sh
bun install
bun run dev      # app on :5173 (queries the in-browser db; run `bun run build` once first for public/data)
bun run serve    # API + MCP on :8791
bun run check    # types, lint, tests
bun run build    # static site in dist/ (BASE_PATH=/leonida-atlas/ for a subpath)
```

Deploy: push to `main`; CI builds and publishes to GitHub Pages. Every Monday `.github/workflows/sync-upstream.yml` merges upstream into `main` (and so redeploys); a conflict or failing check opens an `upstream-sync` PR instead.

Data: `bun run data:fetch`, then `bun run data:build`. Sources are registered in `scripts/sources.ts`. Hand-curated places go in `data/curated/*.json` and building footprints in `data/buildings/*.json` (`bun run buildings:import`), both validated by CI. See [CONTRIBUTING.md](CONTRIBUTING.md).

Stack: Effect 4, Bun, a custom WebGL2 map engine, sqlite-wasm in the page, static hosting on GitHub Pages. `src/domain` is the single contract for the API, MCP and web client.

## Theming

Every colour, face, radius and map style comes from one theme file in `src/theme/themes/` (night, day, high contrast), validated at build time and held to WCAG AA. Categories carry a tone, not a colour, so a theme recolours every layer; the web reads CSS variables, the WebGL map switches live, and iOS gets generated Swift (`bun run theme:gen`).
Add a theme by adding a file; pick one with `?theme=` or the Theme row. See [DESIGN.md](DESIGN.md#themes).

## Licence

Code: MIT. Data: per source, see [DATA-LICENSE.md](DATA-LICENSE.md). No Rockstar imagery. Not affiliated with Rockstar Games or Take-Two.

Data from GTAVIMap, gtadb.org, gta6help, GTA Atlas, GTABase, PowerPyx, DurtyFree, Open GTA 6 Map (building footprints, CC BY 4.0), gtamaplib (measured landmark heights, public domain) and OpenStreetMap (heights of real-world counterparts, © OpenStreetMap contributors, ODbL).
