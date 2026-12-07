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
import NotFoundPage from "./pages/NotFoundPage";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const location = useLocation();
  const [checking, setChecking] = useState(Boolean(supabase));
  const [authed, setAuthed] = useState(!supabase);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAuthed(Boolean(data.session));
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [supabase]);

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
        to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}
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
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/trips/:tripId/view" element={<ReadOnlyViewPage />} />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <AppShellLayout>
                <DashboardPage />
              </AppShellLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/new-trip"
          element={
            <RequireAuth>
              <AppShellLayout>
                <NewTripPage />
              </AppShellLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/trips/:tripId"
          element={
            <RequireAuth>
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
