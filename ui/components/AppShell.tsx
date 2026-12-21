import type { ReactNode } from "react";

import { NavLink, useNavigate } from "react-router";

import { signOut } from "@/lib/api";
import { useSession } from "@/lib/use-session";

/** Header, navigation and page frame. Everything signed-in renders inside it. */
export default function AppShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const navigate = useNavigate();

  return (
    <div className="shell">
      <header className="shell__header">
        <div className="shell__brand">
          <span className="shell__logo" aria-hidden="true" />
          <span>App</span>
        </div>

        <nav className="shell__nav">
          <NavLink to="/" end>
            Posts
          </NavLink>
        </nav>

        <div className="shell__user">
          {session && (
            <>
              <span className="shell__name">{session.name}</span>
              <button
                type="button"
                className="button button--ghost"
                onClick={async () => {
                  await signOut();
                  navigate("/login", { replace: true });
                }}
              >
                Sign out
              </button>
            </>
          )}
        </div>
      </header>

      <main className="shell__main">{children}</main>
    </div>
  );
}
