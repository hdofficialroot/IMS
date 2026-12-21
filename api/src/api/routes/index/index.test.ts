import { describe, expect, it } from "vitest";

import { api } from "../../../../test/fixtures";

describe("GET /", () => {
  it("returns metadata and doc links", async () => {
    const res = await api("/");
    const body = (await res.json()) as {
      docs: { openapi: string; ui: string };
    };

    expect(res.status).toBe(200);
    expect(body.docs).toEqual({ openapi: "/openapi.json", ui: "/docs" });
  });
});

describe("GET /health", () => {
  it("reports the database as reachable", async () => {
    const res = await api("/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "up" });
  });
});

describe("OpenAPI document", () => {
  it("is served and describes the posts routes", async () => {
    const res = await api("/openapi.json");
    const spec = (await res.json()) as { paths: Record<string, unknown> };

    expect(res.status).toBe(200);
    expect(Object.keys(spec.paths)).toContain("/posts");
  });
});
