import { Component, type ErrorInfo, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Last-resort recovery surface for an unexpected render error. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Writer Copilot render error", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center desk-texture px-6">
        <div className="w-full max-w-md border border-rule bg-paper-raised p-8 shadow-sheet">
          <BrandMark compact />
          <TriangleAlert className="mt-6 h-5 w-5 text-vermilion" aria-hidden="true" />
          <h1 className="mt-3 font-serif text-2xl text-ink">
            Something went wrong in the writing room.
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Your committed revisions stay on disk. Try the screen again, or reload the app.
          </p>
          <p className="mt-3 break-words font-mono text-meta text-ink-faint">
            {this.state.error.message}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={() => this.setState({ error: null })}>Try again</Button>
            <Button variant="outline" onClick={() => window.location.reload()}>
              Reload app
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
