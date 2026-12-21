import type { ReactNode } from "react";

import { Navigate, useLocation } from "react-router";

import { useSession } from "@/lib/use-session";

/**
 * Gates a route on being signed in.
 *
 * This is convenience, not security — the bundle is public and anyone can render any
 * component by editing localStorage. What actually protects data is `requireAuth()` on the
 * API. Treat this as routing, and never as a reason to skip a guard on the server.
 */
export default function RequireAuth({
  children,
  role,
}: {
  children: ReactNode;
  /** Optionally also require a role, matching a `requireRole()` guard on the API. */
  role?: string;
}) {
  const session = useSession();
  const location = useLocation();

  if (!session) {
    // Remember where they were headed so sign-in can send them back there.
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (role && session.role !== role) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
