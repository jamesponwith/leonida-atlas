import { Effect, Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { HttpApiError, HttpApiScalar } from "effect/http-api"
import { LeonidaApi } from "../api/Api.ts"
import { NAME, TAGLINE, VERSION } from "./Discovery.ts"
import { Site } from "./Site.ts"
import { ApiRoutes } from "./ApiRoutes.ts"
import { AtlasToolkit, AtlasToolkitLayer } from "./Tools.ts"

/**
 * MCP over Streamable HTTP. The 2026-07-28 revision is stateless; the 2025
 * revisions keep sessions in the isolate's memory. A client whose session
 * lands on another isolate gets 404 and, per the spec, initializes again;
 * every tool is read-only, so nothing is lost.
 */
const Mcp = McpServer.layerHttp({
  name: "leonida-atlas",
  version: VERSION,
  description: `${NAME}: ${TAGLINE}`,
  instructions:
    "Read-only GTA VI data. For facts about vehicles, robberies, missions, chapters, properties and characters: call `list_entity_types` to see what is known, then `find_entities` (filter/sort; read `coverage`) and `get_entity` (relations and citations). Every fact has a status and source; `unknown` means no source has it, so report it as unknown and never guess. Cite each record's `url`. For places: `suggest`, `search_places`, `get_place`, `nearby`, `plan_route`. Coordinates are game-world metres (x east, y north).",
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28, McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2025_03_26],
  allowSubscriptions: false,
  registrations: McpServer.toolkit(AtlasToolkit).pipe(Layer.provide(AtlasToolkitLayer))
})

/**
 * A request the API cannot decode (a bad query value, an out-of-range limit)
 * gets a JSON 400 that says which part was wrong, instead of an empty body.
 */
const BadRequestAsJson = HttpRouter.middleware(
  (app) =>
    app.pipe(
      Effect.catchDefect((defect) =>
        HttpApiError.HttpApiSchemaError.is(defect) && defect.kind !== "Body" && defect.kind !== "ResponseHeaders"
          ? Effect.succeed(HttpServerResponse.jsonUnsafe(
            { _tag: "BadRequest", part: defect.kind, message: defect.cause.message, hint: "See /openapi.json for every parameter and its allowed values." },
            { status: 400, headers: { "access-control-allow-origin": "*" } }
          ))
          : Effect.die(defect)
      )
    ),
  { global: true }
)

/** Every route: the HTTP API, its docs, the MCP server, and the pages and discovery documents. Needs `Atlas`. */
export const Routes = Layer.mergeAll(
  ApiRoutes,
  HttpApiScalar.layer(LeonidaApi, { path: "/api/docs" }),
  Mcp,
  Site
).pipe(Layer.provide(BadRequestAsJson))
