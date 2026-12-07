import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "@/components/providers";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { dismissMobileKeyboard } from "@/lib/utils";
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

function KeyboardDismissOnNavigation() {
  const { pathname, search, key } = useLocation();

  useEffect(() => {
    dismissMobileKeyboard();
    // Re-assert mobile viewport scale after external OAuth redirects (e.g. Google sign-in)
    if (typeof document !== "undefined") {
      const vp = document.querySelector('meta[name="viewport"]');
      vp?.setAttribute(
        "content",
        "width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, viewport-fit=cover"
      );
    }
  }, [pathname, search, key]);

  useEffect(() => {
    let touchStartX = 0;
    let touchStartY = 0;

    const handlePopState = () => {
      dismissMobileKeyboard();
    };

    const handleTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const target = e.target;
      if (!t || !(target instanceof Element)) return;
      const moved =
        Math.abs(t.clientX - touchStartX) > 12 ||
        Math.abs(t.clientY - touchStartY) > 12;
      if (moved) return;
      // Only dismiss immediately on non-interactive background taps so button taps never shift before click fires
      if (
        target.closest(
          "input, textarea, select, [contenteditable='true'], label, button, a, [role='button']"
        )
      ) {
        return;
      }
      dismissMobileKeyboard();
    };

    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, select, [contenteditable='true'], label")) {
        return;
      }
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active.matches("input, textarea, select, [contenteditable='true']")
      ) {
        active.blur();
      }
    };

    const handleFormSubmit = () => {
      dismissMobileKeyboard();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        dismissMobileKeyboard();
        return;
      }
      if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
        dismissMobileKeyboard();
      }
    };

    window.addEventListener("popstate", handlePopState);
    document.addEventListener("touchstart", handleTouchStart, { passive: true });
    document.addEventListener("touchend", handleTouchEnd, { passive: true });
    // Capture phase runs before React click handlers so intentional .focus() calls inside buttons are preserved
    document.addEventListener("click", handleDocumentClick, true);
    document.addEventListener("submit", handleFormSubmit, true);
    document.addEventListener("keyup", handleKeyUp, true);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      document.removeEventListener("touchstart", handleTouchStart);
      document.removeEventListener("touchend", handleTouchEnd);
      document.removeEventListener("click", handleDocumentClick, true);
      document.removeEventListener("submit", handleFormSubmit, true);
      document.removeEventListener("keyup", handleKeyUp, true);
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <KeyboardDismissOnNavigation />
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
