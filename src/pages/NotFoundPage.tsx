import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 text-center">
      <div className="max-w-md rounded-2xl border border-border bg-white p-8 shadow-sm">
        <Compass className="mx-auto h-10 w-10 text-brand" />
        <h1 className="mt-3 text-2xl font-black text-ink">Page Not Found</h1>
        <p className="mt-1.5 text-sm text-muted">
          The trip or route you requested does not exist.
        </p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Link to="/">
            <Button variant="outline">Home</Button>
          </Link>
          <Link to="/demo">
            <Button>Open Rajasthan Demo</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
