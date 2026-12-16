/**
 * Writes the static site's data from `data/atlas.json`: the SQLite database
 * the page queries (`public/data/atlas.db.gz`, see src/web/LocalApi.ts), its
 * version (`public/data/atlas-version.json`), and the four precomputed intent
 * bundles, rendered by the same API over the same database. Offline.
 */
import { Database } from "bun:sqlite"
import { Layer } from "effect"
import { HttpMiddleware, HttpRouter, HttpServer } from "effect/http"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { gzipSync } from "node:zlib"
import type { AtlasData } from "../src/domain/Atlas.ts"
import { LocalAtlas } from "../src/local.ts"
import { ApiRoutes } from "../src/server/ApiRoutes.ts"
import { INTENT_BUNDLE_DIR, renderIntentBundles } from "../src/web/IntentData.ts"
import { atlasToSql } from "./build/sql.ts"
import { loadSql } from "./build/sqlite.ts"

const root = new URL("../", import.meta.url).pathname
const atlas = (await Bun.file(`${root}data/atlas.json`).json()) as AtlasData
const schema = await Bun.file(`${root}src/atlas/schema.sql`).text()
const version = new Bun.CryptoHasher("sha256").update(atlasToSql(atlas, schema, "")).digest("hex").slice(0, 16)

await mkdir(`${root}public/data`, { recursive: true })
const staging = await mkdtemp(`${root}public/data/.atlas-build-`)
try {
  const filename = `${staging}/atlas.db`
  {
    using db = new Database(filename)
    loadSql(db, atlasToSql(atlas, schema, version))
    db.run("VACUUM")
  }
  const quiet = HttpRouter.middleware(HttpMiddleware.withLoggerDisabled, { global: true })
  const { handler, dispose } = HttpRouter.toWebHandler(
    ApiRoutes.pipe(Layer.provide(quiet), Layer.provide(LocalAtlas(filename)), Layer.provide(HttpServer.layerServices))
  )
  try {
    const bundles = await renderIntentBundles(async (path) => {
      const response = await handler(new Request(`http://local${path}`))
      if (response.status !== 200) throw new Error(`Unexpected intent response for ${path}: ${response.status}`)
      return response.json()
    })
    for (const [intent, bundle] of Object.entries(bundles)) await Bun.write(`${root}public${INTENT_BUNDLE_DIR}/${intent}.json`, JSON.stringify(bundle))
  } finally {
    await dispose()
  }
  const gz = gzipSync(await Bun.file(filename).bytes(), { level: 9 })
  await Bun.write(`${root}public/data/atlas.db.gz`, gz)
  await Bun.write(`${root}public/data/atlas-version.json`, JSON.stringify({ version, builtAt: atlas.builtAt, places: atlas.places.length }))
  console.log(`atlas ${version}: ${(gz.length / 1e6).toFixed(1)} MB gzipped db, ${atlas.places.length} places`)
} finally {
  await rm(staging, { recursive: true, force: true })
}
