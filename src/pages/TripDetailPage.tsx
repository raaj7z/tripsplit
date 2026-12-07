import { useParams } from "react-router-dom";
import { TripWorkspace } from "@/components/trip/TripWorkspace";

export default function TripDetailPage() {
  const { tripId = "" } = useParams<{ tripId: string }>();
  return <TripWorkspace tripId={tripId} />;
}
