import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  FolderOpen,
  HardDrive,
  History,
  Plus,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { command, isDesktop, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatRelative, pluralize, truncateMiddle } from "@/lib/format";
import { chooseProjectFolder } from "@/lib/platform";
import { BrandMark } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { CreateProjectDialog } from "@/features/projects/create-project-dialog";

const facts = [
  {
    icon: WifiOff,
    title: "Offline by default",
    detail: "The writing desk never waits on a server.",
  },
  {
    icon: HardDrive,
    title: "Files you can hold",
    detail: "A project is a folder, not a subscription.",
  },
  {
    icon: History,
    title: "History that stays",
    detail: "Revisions are appended, never quietly replaced.",
  },
];

export function HomeScreen() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const newProjectRef = useRef<HTMLButtonElement | null>(null);

  const recentProjects = useQuery({
    queryKey: queryKeys.recentProjects,
    queryFn: () => command("list_recent_projects"),
  });

  const appInfo = useQuery({
    queryKey: queryKeys.appInfo,
    queryFn: () => command("app_info"),
  });

  const openProject = useMutation({
    mutationFn: (path: string) => command("open_project", { path }),
    onSuccess: async (project) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.currentProject }),
        queryClient.invalidateQueries({ queryKey: queryKeys.recentProjects }),
        queryClient.invalidateQueries({ queryKey: queryKeys.workspace }),
      ]);
      toast.success(`Opened “${project.name}”.`);
    },
    onError: (error) => {
      toast.error("Could not open that project.", { description: errorMessage(error) });
    },
  });

  const removeRecent = useMutation({
    mutationFn: (path: string) => command("remove_recent_project", { path }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.recentProjects });
    },
    onError: (error) => {
      toast.error("Could not update the recent list.", { description: errorMessage(error) });
    },
  });

  const recents = recentProjects.data ?? [];
  const hasRecents = recents.length > 0;

  const handleOpenFolder = async () => {
    setOpeningFolder(true);
    try {
      const path = await chooseProjectFolder();
      if (path) openProject.mutate(path);
    } catch (error) {
      toast.error("Could not open the folder picker.", { description: errorMessage(error) });
    } finally {
      setOpeningFolder(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden desk-texture paper-grain">
      <div className="relative z-10 mx-auto flex min-h-screen max-w-[86rem] flex-col px-6 py-8 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between gap-6">
          <BrandMark />
          <div className="hidden items-center gap-3 sm:flex">
            <span className="eyebrow text-[0.58rem] text-ink-faint">
              Local-first fiction studio
            </span>
            <span className="h-px w-10 bg-rule-strong" aria-hidden="true" />
            <span className="eyebrow text-[0.58rem] text-ink-faint">
              v{appInfo.data?.version ?? "0.1"}
            </span>
          </div>
        </header>

        <main className="flex flex-1 flex-col justify-center py-14 lg:py-20">
          <div className="grid items-start gap-14 lg:grid-cols-[1.08fr_0.92fr] lg:gap-20">
            <section className="max-w-2xl">
              <p
                className="eyebrow flex items-center gap-3 text-vermilion animate-rise"
                style={{ animationDelay: "40ms" }}
              >
                <span className="h-px w-8 bg-vermilion" aria-hidden="true" />A writing room that
                stays yours
              </p>
              <h1
                className="mt-6 font-serif text-[3.35rem] leading-[0.98] tracking-[-0.02em] text-ink animate-rise sm:text-6xl xl:text-[4.6rem]"
                style={{ animationDelay: "110ms" }}
              >
                Write the thing
                <br />
                <em className="font-normal text-vermilion">only you</em> can write.
              </h1>
              <p
                className="mt-7 max-w-lg text-[0.98rem] leading-relaxed text-ink-soft animate-rise"
                style={{ animationDelay: "180ms" }}
              >
                A local-first desk for long fiction. Your manuscript lives in a folder you own — no
                account, no sync, no audience until you choose one.
              </p>

              <div
                className="mt-9 flex flex-wrap items-center gap-3 animate-rise"
                style={{ animationDelay: "250ms" }}
              >
                <Button
                  ref={newProjectRef}
                  size="lg"
                  variant="accent"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New project
                </Button>
                {isDesktop ? (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={handleOpenFolder}
                    disabled={openingFolder || openProject.isPending}
                  >
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    {openingFolder ? "Choosing…" : "Open a folder"}
                  </Button>
                ) : hasRecents ? (
                  <Button
                    size="lg"
                    variant="outline"
                    onClick={() => {
                      const demo = recents[0];
                      if (demo) openProject.mutate(demo.path);
                    }}
                    disabled={openProject.isPending}
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    Open demo project
                  </Button>
                ) : null}
              </div>

              <dl
                className="mt-14 grid gap-6 border-t border-rule pt-7 sm:grid-cols-3 animate-rise"
                style={{ animationDelay: "320ms" }}
              >
                {facts.map((fact) => (
                  <div key={fact.title}>
                    <dt className="flex items-center gap-2 text-[0.8rem] font-medium text-ink">
                      <fact.icon className="h-3.5 w-3.5 text-vermilion" aria-hidden="true" />
                      {fact.title}
                    </dt>
                    <dd className="mt-1.5 text-[0.78rem] leading-relaxed text-ink-soft">
                      {fact.detail}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>

            <aside
              className="relative lg:border-l lg:border-rule lg:pl-10 animate-rise"
              style={{ animationDelay: "220ms" }}
              aria-labelledby="recent-heading"
            >
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="eyebrow text-ink-faint">The reading room</p>
                  <h2 id="recent-heading" className="mt-2 font-serif text-3xl text-ink">
                    On your desk
                  </h2>
                </div>
                <span className="font-mono text-[0.68rem] text-ink-faint">
                  {String(recents.length).padStart(2, "0")}
                </span>
              </div>

              {recentProjects.isPending ? (
                <div className="mt-8 space-y-4" aria-label="Loading recent projects">
                  {[0, 1, 2].map((item) => (
                    <div
                      key={item}
                      className="h-[5.6rem] animate-pulse border-b border-rule/70 bg-paper-deep/30"
                    />
                  ))}
                </div>
              ) : hasRecents ? (
                <ul className="mt-6 border-t border-rule-strong/70">
                  {recents.map((project, index) => (
                    <li
                      key={project.id}
                      className="ledger-row group flex items-stretch border-b border-rule"
                    >
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-start gap-4 py-5 pl-3 pr-4 text-left focus-visible:outline-vermilion"
                        onClick={() => openProject.mutate(project.path)}
                        disabled={openProject.isPending}
                        aria-label={`Open ${project.name}`}
                      >
                        <span className="mt-1 font-mono text-[0.62rem] tracking-wider text-ink-faint">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-serif text-[1.32rem] leading-snug text-ink transition-colors group-hover:text-vermilion">
                              {project.name}
                            </span>
                            {!project.available ? (
                              <span className="eyebrow shrink-0 text-[0.5rem] text-vermilion">
                                Missing
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1.5 block truncate font-mono text-[0.66rem] text-ink-faint">
                            {truncateMiddle(project.path, 52)}
                          </span>
                          <span className="mt-2 flex items-center gap-3 text-[0.72rem] text-ink-soft">
                            <span>{formatRelative(project.lastOpenedAt)}</span>
                            <span
                              className="h-0.5 w-0.5 rounded-full bg-ink-faint"
                              aria-hidden="true"
                            />
                            <span>{pluralize(1, "project")}</span>
                          </span>
                        </span>
                        <ArrowRight
                          className="mt-1 h-4 w-4 shrink-0 -translate-x-1 text-ink-faint opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        className="my-auto mr-1 flex h-8 w-8 items-center justify-center text-ink-faint opacity-0 transition-opacity hover:text-vermilion focus-visible:opacity-100 focus-visible:outline-vermilion group-hover:opacity-100"
                        onClick={() => removeRecent.mutate(project.path)}
                        aria-label={`Remove ${project.name} from recent projects`}
                        title="Remove from recent list"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-8 border border-dashed border-rule-strong/80 px-6 py-10 text-center">
                  <BookOpen className="mx-auto h-6 w-6 text-ink-faint" aria-hidden="true" />
                  <p className="mt-4 font-serif text-xl text-ink">Nothing on the desk yet.</p>
                  <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink-soft">
                    Start a project, or open a folder that already holds one.
                  </p>
                  <Button className="mt-6" variant="outline" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Start a project
                  </Button>
                </div>
              )}

              <p className="mt-6 flex items-start gap-2 text-[0.72rem] leading-relaxed text-ink-faint">
                <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Projects open from a local folder. Nothing is uploaded or inspected.
              </p>
            </aside>
          </div>
        </main>

        <footer className="mt-10 flex flex-col gap-3 border-t border-rule pt-5 text-[0.68rem] text-ink-faint sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono tracking-wide">
            WRITER COPILOT {appInfo.data?.version ?? "0.1.0"} · {appInfo.data?.platform ?? "local"}
          </p>
          <p className="eyebrow text-[0.55rem]">Made for the long work</p>
        </footer>
      </div>

      <CreateProjectDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        returnFocusRef={newProjectRef}
      />
    </div>
  );
}
