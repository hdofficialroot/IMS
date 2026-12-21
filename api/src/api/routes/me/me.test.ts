import { beforeEach, describe, expect, it } from "vitest";

import { api, as, resetDatabase, signedInAs } from "../../../../test/fixtures";

beforeEach(resetDatabase);

describe("GET /me", () => {
  it("401s with no Authorization header", async () => {
    expect((await api("/me")).status).toBe(401);
  });

  it("401s with a token that is not a session", async () => {
    expect((await api("/me", as("not-a-real-token", "GET"))).status).toBe(401);
  });

  it("returns the signed-in account", async () => {
    const { token } = await signedInAs({
      name: "Ada Lovelace",
      role: "admin",
      username: "ada",
    });

    const res = await api("/me", as(token, "GET"));

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      name: "Ada Lovelace",
      role: "admin",
      username: "ada",
    });
  });

  it("401s once the account behind a live session is deleted", async () => {
    // This is the test that justifies `requireAuth` reading the user row on every request
    // instead of trusting the token. Delete it and the read looks like dead weight.
    const { id, token } = await signedInAs({ name: "Temp", username: "temp" });

    expect((await api("/me", as(token, "GET"))).status).toBe(200);

    const { env } = await import("cloudflare:workers");
    await env.DB.prepare("DELETE FROM \"user\" WHERE id = ?").bind(id).run();

    expect((await api("/me", as(token, "GET"))).status).toBe(401);
  });
});
