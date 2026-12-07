import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/components/providers";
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
import ProfilePage from "./pages/ProfilePage";
import AuthCallbackPage from "./pages/AuthCallbackPage";
import NotFoundPage from "./pages/NotFoundPage";

function RequireAuth({
  children,
  allowGhostOp = false,
}: {
  children: React.ReactNode;
  allowGhostOp?: boolean;
}) {
  const { user, ghostOpAuthed, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-muted">
        Loading your workspace...
      </div>
    );
  }

  const isAllowed = Boolean(user) || (allowGhostOp && ghostOpAuthed);
  if (!isAllowed) {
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
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/trips/:tripId/view" element={<ReadOnlyViewPage />} />
        <Route path="/ghostop" element={<GhostOpPage />} />

        {/* Single persistent authenticated layout — never re-mounts auth between pages */}
        <Route
          element={
            <RequireAuth allowGhostOp>
              <AppShellLayout />
            </RequireAuth>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/new-trip" element={<NewTripPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/trip" element={<TripDetailPage />} />
          <Route path="/trips/:tripId" element={<TripDetailPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ErrorBoundary>
  );
}
