import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";

import { ApiError, signIn } from "@/lib/api";
import { useSession } from "@/lib/use-session";

export default function Login() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<null | string>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in — don't show a sign-in form to someone who has a session.
  if (session)
    return <Navigate to="/" replace />;

  const destination = (location.state as { from?: string } | null)?.from ?? "/";

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await signIn(username.trim(), password);
      navigate(destination, { replace: true });
    }
    catch (cause) {
      // Shown inline rather than as a toast: the error belongs next to the fields it is
      // about, and it should stay on screen while they are corrected.
      setError(
        cause instanceof ApiError ? cause.message : "Something went wrong signing in.",
      );
    }
    finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <form className="card auth__card" onSubmit={handleSubmit}>
        <h1 className="auth__title">Sign in</h1>

        <label className="field">
          <span className="field__label">Username</span>
          <input
            className="input"
            value={username}
            onChange={event => setUsername(event.target.value)}
            autoComplete="username"
            autoFocus
            required
          />
        </label>

        <label className="field">
          <span className="field__label">Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>

        {error && (
          <p className="alert alert--error" role="alert">
            {error}
          </p>
        )}

        <button className="button button--primary" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <p className="auth__hint">
          Seeded development login:
          {" "}
          <code>admin</code>
          {" "}
          /
          {" "}
          <code>admin12345</code>
        </p>
      </form>
    </div>
  );
}
