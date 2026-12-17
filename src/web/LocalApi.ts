/**
 * The API without a server. The same handlers the Worker ran (`ApiRoutes`)
 * answer in the page, over a read-only SQLite copy of the atlas
 * (`/data/atlas.db.gz`, built by `bun run assets`) opened in sqlite-wasm,
 * whose build includes FTS5. `localFetch` answers `/api` and `/api/v1` paths;
 * everything else goes to the network. The database loads on the first API
 * call.
 */
import { SqliteClient } from "@effect/sql-sqlite-do"
import sqlite3InitModule from "@sqlite.org/sqlite-wasm"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { Atlas, RoadGraph } from "../atlas/Atlas.ts"
import type { RoadGraphData } from "../atlas/Roads.ts"
import { ApiRoutes } from "../server/ApiRoutes.ts"

const bytes = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  const raw = new Uint8Array(await response.arrayBuffer())
  // A host may already have undone the gzip (Content-Encoding); only inflate real gzip.
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())
}

const openDb = async () => {
  const [sqlite3, data] = await Promise.all([sqlite3InitModule(), bytes(`${import.meta.env.BASE_URL}data/atlas.db.gz`)])
  const db = new sqlite3.oo1.DB()
  const { capi } = sqlite3
  db.checkRc(capi.sqlite3_deserialize(
    db.pointer!, "main", sqlite3.wasm.allocFromTypedArray(data), data.byteLength, data.byteLength,
    capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_READONLY
  ))
  // The Durable Object SQL storage shape, which @effect/sql-sqlite-do drives.
  return {
    exec(sql: string, ...bind: Array<unknown>) {
      const stmt = db.prepare(sql)
      try {
        if (bind.length) stmt.bind(bind as never)
        const rows: Array<Array<unknown>> = []
        while (stmt.step()) rows.push(stmt.get([]))
        return { columnNames: stmt.getColumnNames(), raw: () => rows[Symbol.iterator]() }
      } finally {
        stmt.finalize()
      }
    }
  } as unknown as NonNullable<SqliteClient.SqliteClientConfig["db"]>
}

const atlas = Atlas.layer.pipe(
  Layer.provide(Layer.unwrap(Effect.promise(openDb).pipe(Effect.map((db) => SqliteClient.layer({ db }))))),
  Layer.provide(RoadGraph.fromLoader(async () => (await (await fetch(`${import.meta.env.BASE_URL}data/roads.json`)).json()) as RoadGraphData))
)

// toWebHandler builds its layer (and so downloads the database) as soon as it is called: defer it to the first API call.
let handler: ((request: Request) => Promise<Response>) | undefined

export const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init)
  const url = new URL(request.url)
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return fetch(request)
  url.pathname = url.pathname.replace(/^\/api\/v1\//, "/api/")
  handler ??= HttpRouter.toWebHandler(ApiRoutes.pipe(Layer.provide(atlas), Layer.provide(HttpServer.layerServices))).handler
  return handler(new Request(url, request))
}) as typeof fetch
