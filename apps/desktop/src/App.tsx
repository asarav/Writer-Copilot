import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { BrandMark } from "@/components/brand-mark";
import { ErrorBoundary } from "@/components/error-boundary";
import { Button } from "@/components/ui/button";
import { HomeScreen } from "@/features/projects/home-screen";
import { WorkspaceScreen } from "@/features/workspace/workspace-screen";

export function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}

function AppContent() {
  const currentProject = useQuery({
    queryKey: queryKeys.currentProject,
    queryFn: () => command("current_project"),
    retry: false,
  });

  if (currentProject.isPending) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-6 desk-texture">
        <BrandMark />
        <div className="flex items-center gap-2 text-[0.7rem] uppercase tracking-[0.18em] text-ink-faint">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-vermilion" aria-hidden="true" />
          Opening the writing room
        </div>
      </div>
    );
  }

  if (currentProject.isError) {
    return (
      <div className="flex h-screen items-center justify-center desk-texture px-6">
        <div className="max-w-md border border-rule bg-paper-raised p-8 shadow-sheet">
          <BrandMark compact />
          <h1 className="mt-6 font-serif text-2xl">Writer Copilot could not start cleanly.</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {errorMessage(currentProject.error)}
          </p>
          <Button className="mt-6" onClick={() => void currentProject.refetch()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return currentProject.data ? <WorkspaceScreen key={currentProject.data.id} /> : <HomeScreen />;
}
