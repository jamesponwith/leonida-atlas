/**
 * The HTTP API's handlers: `LeonidaApi` answered by the `Atlas` service. The
 * Bun server mounts it, and the static site runs it in the page (src/web/LocalApi.ts).
 */
import { Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { LeonidaApi } from "../api/Api.ts"
import { Atlas } from "../atlas/Atlas.ts"

const near = (q: { readonly x?: number | undefined; readonly y?: number | undefined }) =>
  q.x !== undefined && q.y !== undefined ? { near: { x: q.x, y: q.y } } : {}

/** Drops keys whose value is undefined, for exact optional properties. */
const defined = <T extends Record<string, unknown>>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> }

const AtlasHandlers = HttpApiBuilder.group(
  LeonidaApi,
  "atlas",
  Effect.fn(function*(handlers) {
    const atlas = yield* Atlas
    return handlers.handleAll({
      plan: ({ query }) => atlas.plan(defined({
        goal: query.goal, access: query.access, state: defined({ chapter: query.chapter }), target: query.target, limit: query.limit, offset: query.offset
      })),
      planState: ({ payload }) => atlas.plan(payload),
      tour: ({ query }) => atlas.tour(query.request),
      tourState: ({ payload }) => atlas.tour(payload),
      overview: () => atlas.overview,
      catalog: () => atlas.catalog,
      search: ({ query }) => atlas.search(defined({ q: query.q, layer: query.layer, category: query.category, limit: query.limit, ...near(query) })),
      nearby: ({ query }) => atlas.nearby(defined(query)),
      place: ({ params }) => atlas.place(params.id),
      suggest: ({ query }) => atlas.suggest(defined({ goal: query.goal, limit: query.limit, ...near(query) })),
      vehicles: ({ query }) =>
        atlas.vehicles(defined({
          q: query.q,
          vehicleClass: query.vehicleClass,
          minSwankness: query.minSwankness,
          onlySpawnable: query.onlySpawnable === undefined ? undefined : query.onlySpawnable === "true",
          limit: query.limit,
          ...near(query)
        })),
      weapons: ({ query }) => atlas.weapons(defined({ q: query.q, weaponClass: query.weaponClass, ...near(query) })),
      wildlife: ({ query }) => atlas.wildlife(defined({ q: query.q, limit: query.limit, ...near(query) })),
      area: ({ query }) => atlas.area(defined(query)),
      regions: ({ query }) => atlas.regions(query.q),
      route: ({ query }) => atlas.route({ from: { x: query.fromX, y: query.fromY }, to: { x: query.toX, y: query.toY } }),
      types: () => atlas.types,
      entities: ({ query }) =>
        atlas.entities(defined({
          ...query,
          strictChapter: query.strictChapter === undefined ? undefined : query.strictChapter === "true"
        })),
      entity: ({ params }) => atlas.entity(params.id),
      layerFeatures: ({ params }) =>
        atlas.layerFeatures(params.layer).pipe(Effect.map((features) => ({ type: "FeatureCollection" as const, features })))
    })
  })
)

/** The API routes alone. Needs `Atlas`. */
export const ApiRoutes = HttpApiBuilder.layer(LeonidaApi, { openapiPath: "/api/openapi.json" }).pipe(Layer.provide(AtlasHandlers))
