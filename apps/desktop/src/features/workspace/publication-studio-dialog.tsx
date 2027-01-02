import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Download, Loader2, XCircle } from "lucide-react";
import type {
  ExportResult,
  HealthStatus,
  PublicationSettings,
  SavePublicationSettingsInput,
  TrimSize,
} from "@coauthor/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pluralize } from "@/lib/format";
import {
  BODY_FONT_SIZES,
  characterCount,
  LINE_HEIGHTS,
  PUBLICATION_TEXT_LIMITS,
  TRIM_OPTIONS,
} from "@/lib/publication";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const FIELD_CLASS =
  "mt-1 h-9 w-full border border-rule bg-paper-raised px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion disabled:opacity-60";
const TEXTAREA_CLASS =
  "mt-1 w-full resize-y border border-rule bg-paper-raised px-2 py-1.5 text-sm leading-relaxed text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion disabled:opacity-60";

interface PublicationForm {
  title: string;
  author: string;
  language: string;
  publisher: string;
  rights: string;
  trimSize: TrimSize;
  bodyFontSize: number;
  lineHeight: number;
  dedication: string;
  acknowledgments: string;
  aboutAuthor: string;
  includeTableOfContents: boolean;
}

function formFromSettings(settings: PublicationSettings): PublicationForm {
  return {
    title: settings.title,
    author: settings.author,
    language: settings.language,
    publisher: settings.publisher,
    rights: settings.rights,
    trimSize: settings.trimSize,
    bodyFontSize: settings.bodyFontSize,
    lineHeight: settings.lineHeight,
    dedication: settings.dedication,
    acknowledgments: settings.acknowledgments,
    aboutAuthor: settings.aboutAuthor,
    includeTableOfContents: settings.includeTableOfContents,
  };
}

function PreflightIcon({ status }: { status: HealthStatus }) {
  if (status === "ok") {
    return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-moss" aria-hidden="true" />;
  }
  if (status === "warning") {
    return <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-brass" aria-hidden="true" />;
  }
  return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-vermilion" aria-hidden="true" />;
}

export function PublicationStudioDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PublicationForm | null>(null);
  const [syncedSettings, setSyncedSettings] = useState<PublicationSettings | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const settingsQuery = useQuery({
    queryKey: queryKeys.publicationSettings,
    queryFn: () => command("get_publication_settings"),
    enabled: open,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  const preflightQuery = useQuery({
    queryKey: queryKeys.publicationPreflight,
    queryFn: () => command("get_publication_preflight"),
    enabled: open,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });

  // Sync the editable form when saved settings load or change (for example
  // after Save or auto-save before export). This is the supported
  // "adjust state during render" pattern and avoids a cascading effect.
  if (settingsQuery.data && settingsQuery.data !== syncedSettings) {
    setSyncedSettings(settingsQuery.data);
    setForm(formFromSettings(settingsQuery.data));
  }

  const saveSettings = useMutation({
    mutationFn: (input: SavePublicationSettingsInput) =>
      command("save_publication_settings", { input }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.publicationSettings, saved);
      setError(null);
      setSavedNotice(true);
      await preflightQuery.refetch();
    },
    onError: (mutationError) => {
      setSavedNotice(false);
      setError(errorMessage(mutationError));
    },
  });

  const exportEdition = useMutation({
    mutationFn: async (format: "pdf" | "epub") => {
      if (!form) throw new Error("Publication settings are still loading.");
      // Save first so the export always matches the fields on screen.
      const saved = await command("save_publication_settings", {
        input: { ...form },
      });
      queryClient.setQueryData(queryKeys.publicationSettings, saved);
      return command("export_project", { input: { format } });
    },
    onSuccess: (result) => {
      setExportResult(result);
      setError(null);
      setSavedNotice(false);
      void preflightQuery.refetch();
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });

  const busy = saveSettings.isPending || exportEdition.isPending;

  const update = <Key extends keyof PublicationForm>(key: Key, value: PublicationForm[Key]) => {
    setSavedNotice(false);
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || busy) return;
    setError(null);
    saveSettings.mutate({ ...form });
  };

  const startExport = (format: "pdf" | "epub") => {
    if (!form || busy) return;
    setError(null);
    exportEdition.mutate(format);
  };

  const preflight = preflightQuery.data;

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    setExportResult(null);
    setError(null);
    setSavedNotice(false);
    if (!next && settingsQuery.data) {
      setForm(formFromSettings(settingsQuery.data));
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] max-w-4xl flex-col overflow-hidden sm:p-7"
        aria-describedby="publication-studio-description"
      >
        <DialogHeader className="shrink-0">
          <p className="eyebrow text-vermilion">Publication studio</p>
          <DialogTitle>Prepare a readable edition.</DialogTitle>
          <DialogDescription id="publication-studio-description">
            Set book metadata, page setup, and optional front and back matter, check the manuscript,
            then export a PDF or EPUB 3 file. Exports use committed revisions only and are written
            to the project&apos;s exports folder.
          </DialogDescription>
        </DialogHeader>

        <div className="scroll-thin mt-5 min-h-0 flex-1 overflow-y-auto pr-1">
          {settingsQuery.isPending ? (
            <p className="py-10 text-center text-sm text-ink-soft">Loading publication settings…</p>
          ) : settingsQuery.isError ? (
            <div className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
              <p role="alert">{errorMessage(settingsQuery.error)}</p>
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => void settingsQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : form ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
              <form
                id="publication-settings-form"
                className="space-y-3"
                onSubmit={submit}
                aria-label="Publication settings"
                noValidate
              >
                <p className="eyebrow text-ink-faint">Metadata and layout</p>
                <div>
                  <label htmlFor="publication-title" className="text-meta font-medium text-ink">
                    Book title
                  </label>
                  <input
                    id="publication-title"
                    value={form.title}
                    onChange={(event) => update("title", event.target.value)}
                    maxLength={PUBLICATION_TEXT_LIMITS.title}
                    disabled={busy}
                    required
                    className={FIELD_CLASS}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="publication-author" className="text-meta font-medium text-ink">
                      Author
                    </label>
                    <input
                      id="publication-author"
                      value={form.author}
                      onChange={(event) => update("author", event.target.value)}
                      maxLength={PUBLICATION_TEXT_LIMITS.author}
                      disabled={busy}
                      placeholder="Pen name or byline"
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="publication-language"
                      className="text-meta font-medium text-ink"
                    >
                      Language
                    </label>
                    <input
                      id="publication-language"
                      value={form.language}
                      onChange={(event) => update("language", event.target.value)}
                      maxLength={PUBLICATION_TEXT_LIMITS.language}
                      disabled={busy}
                      aria-describedby="publication-language-hint"
                      className={FIELD_CLASS}
                    />
                    <p id="publication-language-hint" className="mt-1 text-meta text-ink-faint">
                      Code such as en or en-GB.
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="publication-publisher"
                      className="text-meta font-medium text-ink"
                    >
                      Publisher
                    </label>
                    <input
                      id="publication-publisher"
                      value={form.publisher}
                      onChange={(event) => update("publisher", event.target.value)}
                      maxLength={PUBLICATION_TEXT_LIMITS.publisher}
                      disabled={busy}
                      className={FIELD_CLASS}
                    />
                  </div>
                  <div>
                    <label htmlFor="publication-rights" className="text-meta font-medium text-ink">
                      Rights notice
                    </label>
                    <input
                      id="publication-rights"
                      value={form.rights}
                      onChange={(event) => update("rights", event.target.value)}
                      maxLength={PUBLICATION_TEXT_LIMITS.rights}
                      disabled={busy}
                      placeholder="© 2027 Your Name"
                      className={FIELD_CLASS}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="publication-trim" className="text-meta font-medium text-ink">
                      Trim size
                    </label>
                    <select
                      id="publication-trim"
                      value={form.trimSize}
                      onChange={(event) => update("trimSize", event.target.value as TrimSize)}
                      disabled={busy}
                      className={FIELD_CLASS}
                    >
                      {TRIM_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="publication-font" className="text-meta font-medium text-ink">
                      Body text
                    </label>
                    <select
                      id="publication-font"
                      value={form.bodyFontSize}
                      onChange={(event) => update("bodyFontSize", Number(event.target.value))}
                      disabled={busy}
                      className={FIELD_CLASS}
                    >
                      {BODY_FONT_SIZES.map((size) => (
                        <option key={size} value={size}>
                          {size} pt
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="publication-leading" className="text-meta font-medium text-ink">
                      Line spacing
                    </label>
                    <select
                      id="publication-leading"
                      value={form.lineHeight}
                      onChange={(event) => update("lineHeight", Number(event.target.value))}
                      disabled={busy}
                      className={FIELD_CLASS}
                    >
                      {LINE_HEIGHTS.map((value) => (
                        <option key={value} value={value}>
                          {value}%
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-meta leading-relaxed text-ink-faint">
                  PDF uses built-in Times fonts, so it does not embed fonts and replaces characters
                  outside the built-in set with &apos;?&apos;. Trim size and spacing apply to PDF;
                  EPUB reflows to the reader&apos;s screen with the same text size and spacing.
                </p>

                <div className="space-y-3 border-t border-rule/70 pt-4">
                  <p className="eyebrow text-ink-faint">Front and back matter</p>
                  <label
                    htmlFor="publication-toc"
                    className="flex items-center gap-2.5 text-meta font-medium text-ink"
                  >
                    <input
                      id="publication-toc"
                      type="checkbox"
                      checked={form.includeTableOfContents}
                      onChange={(event) => update("includeTableOfContents", event.target.checked)}
                      disabled={busy}
                      aria-describedby="publication-toc-hint"
                      className="h-4 w-4 shrink-0 accent-vermilion"
                    />
                    Include table of contents
                  </label>
                  <p
                    id="publication-toc-hint"
                    className="pl-6 text-meta leading-relaxed text-ink-faint"
                  >
                    Generated from committed chapters in reading order. EPUB readers also keep their
                    navigation menu.
                  </p>
                  <div>
                    <label
                      htmlFor="publication-dedication"
                      className="text-meta font-medium text-ink"
                    >
                      Dedication
                    </label>
                    <textarea
                      id="publication-dedication"
                      value={form.dedication}
                      onChange={(event) => update("dedication", event.target.value)}
                      rows={2}
                      disabled={busy}
                      placeholder="For everyone who kept the light on."
                      aria-describedby="publication-dedication-count"
                      className={TEXTAREA_CLASS}
                    />
                    <p
                      id="publication-dedication-count"
                      className="mt-1 text-right font-mono text-[0.7rem] text-ink-faint"
                    >
                      {characterCount(form.dedication)}/{PUBLICATION_TEXT_LIMITS.dedication}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="publication-acknowledgments"
                      className="text-meta font-medium text-ink"
                    >
                      Acknowledgments
                    </label>
                    <textarea
                      id="publication-acknowledgments"
                      value={form.acknowledgments}
                      onChange={(event) => update("acknowledgments", event.target.value)}
                      rows={3}
                      disabled={busy}
                      placeholder="Thank the people who helped make this book."
                      aria-describedby="publication-acknowledgments-count"
                      className={TEXTAREA_CLASS}
                    />
                    <p
                      id="publication-acknowledgments-count"
                      className="mt-1 text-right font-mono text-[0.7rem] text-ink-faint"
                    >
                      {characterCount(form.acknowledgments)}/
                      {PUBLICATION_TEXT_LIMITS.acknowledgments}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="publication-about-author"
                      className="text-meta font-medium text-ink"
                    >
                      About the author
                    </label>
                    <textarea
                      id="publication-about-author"
                      value={form.aboutAuthor}
                      onChange={(event) => update("aboutAuthor", event.target.value)}
                      rows={3}
                      disabled={busy}
                      placeholder="A short author biography for the back of the book."
                      aria-describedby="publication-about-author-count"
                      className={TEXTAREA_CLASS}
                    />
                    <p
                      id="publication-about-author-count"
                      className="mt-1 text-right font-mono text-[0.7rem] text-ink-faint"
                    >
                      {characterCount(form.aboutAuthor)}/{PUBLICATION_TEXT_LIMITS.aboutAuthor}
                    </p>
                  </div>
                </div>
              </form>

              <div className="space-y-5">
                {error ? (
                  <p
                    className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
                    role="alert"
                  >
                    {error}
                  </p>
                ) : null}

                {exportResult ? (
                  <div className="border border-rule bg-paper/55 p-3.5">
                    <p className="eyebrow text-ink-faint">Export ready</p>
                    <p className="mt-1.5 break-all font-mono text-meta text-ink-soft">
                      {exportResult.path}
                    </p>
                    <p className="mt-2 text-meta text-ink-faint">
                      {pluralize(exportResult.documentCount, "chapter")} ·{" "}
                      {pluralize(exportResult.wordCount, "word")}
                    </p>
                    {exportResult.warnings.length > 0 ? (
                      <ul className="mt-2 space-y-1 text-meta leading-relaxed text-ink-soft">
                        {exportResult.warnings.map((warning) => (
                          <li key={warning}>• {warning}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}

                <section aria-labelledby="publication-preflight-heading">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 id="publication-preflight-heading" className="eyebrow text-ink-faint">
                      Preflight
                    </h3>
                    {preflight ? (
                      <span className="font-mono text-meta text-ink-faint">
                        {pluralize(preflight.chapterCount, "chapter")} ·{" "}
                        {pluralize(preflight.wordCount, "word")} · about{" "}
                        {pluralize(preflight.estimatedPages, "page")}
                      </span>
                    ) : null}
                  </div>
                  {preflightQuery.isPending ? (
                    <div className="mt-3 space-y-2">
                      {[0, 1, 2, 3].map((item) => (
                        <div key={item} className="h-9 animate-pulse bg-paper-deep/40" />
                      ))}
                    </div>
                  ) : preflightQuery.isError ? (
                    <div className="mt-3 border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep">
                      <p role="alert">{errorMessage(preflightQuery.error)}</p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2"
                        disabled={preflightQuery.isFetching}
                        onClick={() => void preflightQuery.refetch()}
                      >
                        {preflightQuery.isFetching ? "Trying…" : "Try again"}
                      </Button>
                    </div>
                  ) : preflight ? (
                    <>
                      <ul className="mt-2 divide-y divide-rule/60 border-y border-rule/60">
                        {preflight.checks.map((check) => (
                          <li key={check.id} className="flex items-start gap-2.5 py-2">
                            <PreflightIcon status={check.status} />
                            <div className="min-w-0 flex-1">
                              <p className="text-[0.8rem] text-ink">{check.label}</p>
                              <p className="mt-0.5 break-words text-meta leading-relaxed text-ink-faint">
                                {check.detail}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-meta text-ink-faint">
                        {preflight.errorCount > 0
                          ? "Fix the error above before exporting."
                          : preflight.warningCount > 0
                            ? `${preflight.warningCount} warning${
                                preflight.warningCount === 1 ? "" : "s"
                              }. Warnings do not block export.`
                            : "Ready to export. Warnings would not block export."}
                      </p>
                    </>
                  ) : null}
                </section>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="mt-3 shrink-0 items-center gap-3 border-t border-rule pt-3 sm:justify-between">
          {savedNotice ? (
            <p
              role="status"
              className="border-l-2 border-moss bg-moss/[0.06] px-3 py-2 text-meta text-ink"
            >
              Settings saved.
            </p>
          ) : (
            <p className="max-w-xs text-meta leading-relaxed text-ink-faint">
              Export saves these settings first and uses committed chapters only. Unsaved drafts
              stay local.
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={busy}>
              Close
            </Button>
            <Button
              type="submit"
              form="publication-settings-form"
              variant="outline"
              disabled={!form || busy}
            >
              {saveSettings.isPending ? "Saving…" : "Save settings"}
            </Button>
            <Button
              variant="outline"
              onClick={() => startExport("epub")}
              disabled={busy || !form || !preflight?.canExport}
            >
              {exportEdition.isPending && exportEdition.variables === "epub" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              Export EPUB
            </Button>
            <Button
              variant="accent"
              onClick={() => startExport("pdf")}
              disabled={busy || !form || !preflight?.canExport}
            >
              {exportEdition.isPending && exportEdition.variables === "pdf" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              Export PDF
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
