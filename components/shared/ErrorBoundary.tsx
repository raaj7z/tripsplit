import React from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md rounded-2xl border border-border bg-white p-8 shadow-sm">
            <AlertTriangle className="mx-auto h-10 w-10 text-accent" />
            <h2 className="mt-3 text-lg font-bold text-ink">
              Something went wrong
            </h2>
            <p className="mt-1.5 text-sm text-muted">{this.state.message}</p>
            <div className="mt-5 flex justify-center gap-2">
              <Button
                onClick={() => {
                  this.setState({ hasError: false, message: "" });
                  window.location.reload();
                }}
              >
                Reload App
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
