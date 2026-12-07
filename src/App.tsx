import { Navigate, Route, Routes } from "react-router-dom";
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

export default function App() {
  return (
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
          <AppShellLayout>
            <DashboardPage />
          </AppShellLayout>
        }
      />
      <Route
        path="/new-trip"
        element={
          <AppShellLayout>
            <NewTripPage />
          </AppShellLayout>
        }
      />
      <Route
        path="/trips/:tripId"
        element={
          <AppShellLayout>
            <TripDetailPage />
          </AppShellLayout>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
