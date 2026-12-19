import { expect, test } from "bun:test"
import { serviceWorkerSource, swRoute } from "../src/web/serviceWorker.ts"

test("the worker never answers what agents and crawlers read", () => {
  const agentPaths = [
    "/mcp",
    "/.well-known/mcp.json",
    "/.well-known/api-catalog",
    "/llms.txt",
    "/llms-full.txt",
    "/openapi.json",
    "/sitemap.xml",
    "/robots.txt",
    "/api/docs",
    "/api/openapi.json",
    "/about",
    "/vehicles/thrax",
    "/places/some-place",
    "/3d/",
    "/lab/drift/"
  ]
  for (const path of agentPaths) {
    expect(swRoute(path, false)).toBeNull()
    expect(swRoute(path, true)).toBeNull()
  }
})

test("only the home page's navigation is served from the shell", () => {
  expect(swRoute("/", true)).toBe("page")
  expect(swRoute("/index.html", true)).toBeNull()
  expect(swRoute("/", false)).toBeNull()
})

test("hashed files are immutable, icons and the manifest are network-first", () => {
  expect(swRoute("/assets/boot-abc.js", false)).toBe("immutable")
  expect(swRoute("/world/lo.abc.bin", false)).toBe("immutable")
  expect(swRoute("/manifest.webmanifest", false)).toBe("static")
  expect(swRoute("/icons/icon-192.png", false)).toBe("static")
  expect(swRoute("/data/atlas.db.gz", false)).toBe("static")
  // The API answers in the page; a request that does reach the network is not the worker's.
  expect(swRoute("/api/catalog", false)).toBeNull()
})

test("the generated worker is self-contained JavaScript", () => {
  const source = serviceWorkerSource({ version: "test", shell: ["/"], world: [], warm: [] })
  expect(source).toContain("atlas-shell-")
  // Parses as a script.
  expect(() => new Bun.Transpiler({ loader: "js" }).transformSync(source)).not.toThrow()
})
