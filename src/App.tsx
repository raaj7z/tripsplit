import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { createClient } from "@/lib/supabase/client";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import AppShellLayout from "./pages/AppShellLayout";
import DashboardPage from "./pages/DashboardPage";
import NewTripPage from "./pages/NewTripPage";
import TripDetailPage from "./pages/TripDetailPage";
import DemoPage from "./pages/DemoPage";
import ReadOnlyViewPage from "./pages/ReadOnlyViewPage";
import JoinPage from "./pages/JoinPage";
import GhostOpPage from "./pages/GhostOpPage";
import NotFoundPage from "./pages/NotFoundPage";

function RequireAuth({
  children,
  allowGhostOp = false,
}: {
  children: React.ReactNode;
  allowGhostOp?: boolean;
}) {
  const supabase = createClient();
  const location = useLocation();
  const [checking, setChecking] = useState(true);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    let active = true;
    async function check() {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (active && data.session) {
          setAuthed(true);
          setChecking(false);
          return;
        }
      }
      if (allowGhostOp) {
        const ghostToken = sessionStorage.getItem("tripsplit_ghostop_session");
        if (ghostToken) {
          const res = await fetch("/api/ghostop-auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "verify", sessionToken: ghostToken }),
          });
          if (active && res.ok) {
            setAuthed(true);
            setChecking(false);
            return;
          }
        }
      }
      if (active) {
        setAuthed(false);
        setChecking(false);
      }
    }
    check();
    return () => {
      active = false;
    };
  }, [supabase, allowGhostOp]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-muted">
        Verifying session...
      </div>
    );
  }

  if (!authed) {
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname }}
        replace
      />
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/trips/:tripId/view" element={<ReadOnlyViewPage />} />
        <Route path="/ghostop" element={<GhostOpPage />} />
        <Route
          path="/dashboard"
          element={
            <RequireAuth allowGhostOp>
              <AppShellLayout>
                <DashboardPage />
              </AppShellLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/new-trip"
          element={
            <RequireAuth allowGhostOp>
              <AppShellLayout>
                <NewTripPage />
              </AppShellLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId"
          element={
            <RequireAuth allowGhostOp>
              <AppShellLayout>
                <TripDetailPage />
              </AppShellLayout>
            </RequireAuth>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ErrorBoundary>
  );
}
