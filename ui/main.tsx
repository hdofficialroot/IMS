import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import AppShell from "@/components/AppShell";
import RequireAuth from "@/components/RequireAuth";
import Toaster from "@/components/Toaster";
import Login from "@/routes/Login";
import Posts from "@/routes/Posts";

import "./globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route
          path="/"
          element={(
            <RequireAuth>
              <AppShell>
                <Posts />
              </AppShell>
            </RequireAuth>
          )}
        />

        {/* A static host rewrites every unknown path to index.html (see wrangler.jsonc),
            so unknown routes land here rather than 404ing. */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    <Toaster />
  </StrictMode>,
);
