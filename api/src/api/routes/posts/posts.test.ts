import type { Post } from "@/db/schema";

import { beforeEach, describe, expect, it } from "vitest";

import {
  api,
  as,
  clearRateLimit,
  resetDatabase,
  signedInAs,
} from "../../../../test/fixtures";

/**
 * The reference test for this template.
 *
 * It covers the four things every route needs proved and that a type checker cannot prove:
 * the guard rejects, validation rejects, the happy path works, and **someone else's data
 * is out of reach**. Copy the shape when you add a feature.
 */

let author: { id: number; token: string };
let stranger: { id: number; token: string };

beforeEach(async () => {
  await resetDatabase();
  author = await signedInAs({ name: "Ada", username: "ada" });
  stranger = await signedInAs({ name: "Bob", username: "bob" });
  // Two sign-ins have already been spent; without this a third in a test body 429s and the
  // failure reads as bad credentials.
  await clearRateLimit();
});

const createPost = async (token: string, overrides: Partial<Post> = {}) => {
  const res = await api(
    "/posts",
    as(token, "POST", { title: "Hello", body: "World", ...overrides }),
  );

  expect(res.status).toBe(201);
  return (await res.json()) as Post;
};

describe("POST /posts", () => {
  it("401s without a token", async () => {
    const res = await api(
      "/posts",
      as(null, "POST", { title: "x", body: "y" }),
    );

    expect(res.status).toBe(401);
  });

  it("422s on an empty title", async () => {
    const res = await api(
      "/posts",
      as(author.token, "POST", { title: "  ", body: "y" }),
    );

    expect(res.status).toBe(422);
  });

  it("creates a post owned by the caller", async () => {
    const post = await createPost(author.token);

    expect(post).toMatchObject({
      title: "Hello",
      body: "World",
      published: false,
    });
    expect(post.authorId).toBe(author.id);
  });

  it("ignores an authorId in the body", async () => {
    // The insert schema omits `authorId`, so this field is dropped rather than honoured.
    // Without that omission any signed-in caller could publish as anyone.
    const res = await api(
      "/posts",
      as(author.token, "POST", {
        title: "T",
        body: "B",
        authorId: stranger.id,
      }),
    );
    const post = (await res.json()) as Post;

    expect(post.authorId).toBe(author.id);
  });
});

describe("GET /posts", () => {
  it("401s without a token", async () => {
    expect((await api("/posts")).status).toBe(401);
  });

  it("paginates and reports the unpaginated total", async () => {
    await createPost(author.token, { title: "one" });
    await createPost(author.token, { title: "two" });
    await createPost(author.token, { title: "three" });

    const res = await api("/posts?limit=2", as(author.token, "GET"));
    const body = (await res.json()) as { items: Post[]; total: number };

    expect(res.status).toBe(200);
    expect(body.items).toHaveLength(2);
    expect(body.total).toBe(3);
  });

  it("filters to the caller's own posts with ?mine=true", async () => {
    await createPost(author.token, { title: "mine" });
    await createPost(stranger.token, { title: "theirs" });

    const res = await api("/posts?mine=true", as(author.token, "GET"));
    const body = (await res.json()) as { items: Post[] };

    expect(body.items.map(post => post.title)).toEqual(["mine"]);
  });

  it("422s on a limit above the maximum", async () => {
    const res = await api("/posts?limit=1000", as(author.token, "GET"));

    expect(res.status).toBe(422);
  });
});

describe("GET /posts/{id}", () => {
  it("404s for a post that does not exist", async () => {
    expect((await api("/posts/9999", as(author.token, "GET"))).status).toBe(
      404,
    );
  });

  it("422s on a non-numeric id", async () => {
    expect((await api("/posts/abc", as(author.token, "GET"))).status).toBe(422);
  });
});

describe("PATCH /posts/{id}", () => {
  it("updates only the fields sent", async () => {
    const post = await createPost(author.token);

    const res = await api(
      `/posts/${post.id}`,
      as(author.token, "PATCH", { published: true }),
    );
    const updated = (await res.json()) as Post;

    expect(res.status).toBe(200);
    expect(updated.published).toBe(true);
    expect(updated.title).toBe("Hello");
  });

  it("403s when the caller is not the author", async () => {
    const post = await createPost(author.token);

    const res = await api(
      `/posts/${post.id}`,
      as(stranger.token, "PATCH", { title: "hijacked" }),
    );

    expect(res.status).toBe(403);
  });

  it("404s, not 403, for a post that does not exist", async () => {
    // The distinction is the reason the handler reads before it writes.
    const res = await api(
      "/posts/9999",
      as(stranger.token, "PATCH", { title: "x" }),
    );

    expect(res.status).toBe(404);
  });
});

describe("DELETE /posts/{id}", () => {
  it("204s and the post is gone", async () => {
    const post = await createPost(author.token);

    expect(
      (await api(`/posts/${post.id}`, as(author.token, "DELETE"))).status,
    ).toBe(204);
    expect(
      (await api(`/posts/${post.id}`, as(author.token, "GET"))).status,
    ).toBe(404);
  });

  it("403s when the caller is not the author", async () => {
    const post = await createPost(author.token);

    expect(
      (await api(`/posts/${post.id}`, as(stranger.token, "DELETE"))).status,
    ).toBe(403);
  });

  it("takes a user's posts with them when the account is deleted", async () => {
    // `onDelete: "cascade"` on the foreign key. D1 always enforces foreign keys, so this
    // is real behaviour rather than a declaration nothing acts on.
    const post = await createPost(author.token);

    const { env } = await import("cloudflare:workers");
    await env.DB.prepare("DELETE FROM \"user\" WHERE id = ?")
      .bind(author.id)
      .run();

    const remaining = await env.DB.prepare("SELECT id FROM posts WHERE id = ?")
      .bind(post.id)
      .first();

    expect(remaining).toBeNull();
  });
});
