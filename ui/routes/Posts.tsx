import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { useSession } from "@/lib/use-session";

/**
 * The reference screen: list, create, toggle, delete — against the API's `/posts` routes.
 *
 * The types are hand-written to match `docs/API.md`. There is no code generation in this
 * template, so a field renamed on the API is a compile error here only if you change this
 * type too. That is the cost of the two-package split, and it is why the API contract is
 * documented rather than assumed.
 */
type Post = {
  authorId: number;
  body: string;
  /** ISO 8601. D1 stores epoch ms; Drizzle hands back a Date, which serialises to this. */
  createdAt: string;
  id: number;
  published: boolean;
  title: string;
};

type PostPage = {
  items: Post[];
  limit: number;
  offset: number;
  total: number;
};

export default function Posts() {
  const session = useSession();

  const [page, setPage] = useState<null | PostPage>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);

    try {
      setPage(await api<PostPage>("/posts?limit=50"));
    }
    catch {
      // `api` already raised a toast for anything worth telling the user about.
    }
    finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);

    try {
      await api<Post>("/posts", {
        method: "POST",
        body: JSON.stringify({ title, body }),
      });

      setTitle("");
      setBody("");
      toast("Post created", "success");
      await load();
    }
    catch {
      /* toasted by `api` */
    }
    finally {
      setSaving(false);
    }
  }

  async function togglePublished(post: Post) {
    try {
      await api<Post>(`/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({ published: !post.published }),
      });
      await load();
    }
    catch {
      /* toasted by `api` */
    }
  }

  async function remove(post: Post) {
    // The simplest possible guard on a destructive action. Swap in a modal when this app
    // grows one — until then a native confirm is honest about what it is.
    // eslint-disable-next-line no-alert
    if (!confirm(`Delete "${post.title}"?`))
      return;

    try {
      await api(`/posts/${post.id}`, { method: "DELETE" });
      toast("Post deleted", "success");
      await load();
    }
    catch {
      /* toasted by `api` */
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <h2 className="card__title">New post</h2>

        <form className="stack" onSubmit={create}>
          <label className="field">
            <span className="field__label">Title</span>
            <input
              className="input"
              value={title}
              onChange={event => setTitle(event.target.value)}
              maxLength={200}
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Body</span>
            <textarea
              className="input"
              rows={3}
              value={body}
              onChange={event => setBody(event.target.value)}
              required
            />
          </label>

          <button className="button button--primary" type="submit" disabled={saving}>
            {saving ? "Saving…" : "Create post"}
          </button>
        </form>
      </section>

      <section className="card">
        <h2 className="card__title">
          Posts
          {" "}
          {page
            ? (
                <span className="muted">
                  (
                  {page.total}
                  )
                </span>
              )
            : null}
        </h2>

        {loading && <p className="muted">Loading…</p>}

        {!loading && page?.items.length === 0 && (
          <p className="muted">Nothing here yet. Create the first one above.</p>
        )}

        <ul className="list">
          {page?.items.map((post) => {
            const mine = post.authorId === session?.userId;

            return (
              <li key={post.id} className="list__item">
                <div className="list__main">
                  <div className="list__title">
                    {post.title}
                    {post.published
                      ? (
                          <span className="badge badge--live">Published</span>
                        )
                      : (
                          <span className="badge">Draft</span>
                        )}
                  </div>
                  <p className="list__body">{post.body}</p>
                  <p className="muted small">
                    {new Date(post.createdAt).toLocaleString()}
                  </p>
                </div>

                {/* The API returns 403 for someone else's post either way — hiding the
                    buttons is courtesy, not enforcement. */}
                {mine && (
                  <div className="list__actions">
                    <button
                      type="button"
                      className="button button--ghost"
                      onClick={() => togglePublished(post)}
                    >
                      {post.published ? "Unpublish" : "Publish"}
                    </button>
                    <button
                      type="button"
                      className="button button--danger"
                      onClick={() => remove(post)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
