import { useEffect } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { TripWorkspace } from "@/components/trip/TripWorkspace";

export default function TripDetailPage() {
  const { tripId: paramTripId } = useParams<{ tripId: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const stateTripId = (location.state as { tripId?: string } | null)?.tripId;
  const storedTripId =
    typeof window !== "undefined"
      ? sessionStorage.getItem("tripsplit_active_trip_id")
      : null;

  const resolvedTripId = paramTripId || stateTripId || storedTripId || "";

  useEffect(() => {
    if (resolvedTripId && typeof window !== "undefined") {
      sessionStorage.setItem("tripsplit_active_trip_id", resolvedTripId);
    }
    // Strip UUID from browser address bar so URL stays clean at /trip
    if (paramTripId) {
      navigate("/trip", { replace: true, state: { tripId: paramTripId } });
    }
  }, [resolvedTripId, paramTripId, navigate]);

  if (!resolvedTripId) {
    return <Navigate to="/dashboard" replace />;
  }

  return <TripWorkspace tripId={resolvedTripId} />;
}
