import { useId, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type { LocalAssistantSettings } from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { modShortcut } from "@/lib/shortcuts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface LocalAssistantSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  projectName: string;
}

function NumberField({
  id,
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  min: number;
  max: number;
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0 text-[0.72rem] text-ink-soft">
      <label htmlFor={id} className="block font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 h-9 w-full border border-rule bg-paper px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
      />
      <p id={`${id}-hint`} className="mt-1 text-[0.68rem] leading-relaxed text-ink-faint">
        {hint}
      </p>
    </div>
  );
}

function SettingsForm({
  initialSettings,
  initialAllowed,
  projectId,
  projectName,
  onCancel,
  onSaved,
}: {
  initialSettings: LocalAssistantSettings;
  initialAllowed: boolean;
  projectId: string;
  projectName: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [endpoint, setEndpoint] = useState(initialSettings.endpoint);
  const [model, setModel] = useState(initialSettings.model);
  const [contextLimitTokens, setContextLimitTokens] = useState(
    String(initialSettings.contextLimitTokens),
  );
  const [timeoutSeconds, setTimeoutSeconds] = useState(String(initialSettings.timeoutSeconds));
  const [maxOutputTokens, setMaxOutputTokens] = useState(String(initialSettings.maxOutputTokens));
  const [allowed, setAllowed] = useState(initialAllowed);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await command("save_local_assistant_settings", {
        settings: {
          enabled,
          endpoint,
          model,
          contextLimitTokens: Number(contextLimitTokens),
          timeoutSeconds: Number(timeoutSeconds),
          maxOutputTokens: Number(maxOutputTokens),
        },
      });
      await command("set_project_local_assistant_permission", { allowed });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.localAssistantSettings }),
        queryClient.invalidateQueries({ queryKey: queryKeys.localAssistantPermission(projectId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.localAssistantRuns(projectId) }),
      ]);
      onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  return (
    <form
      noValidate
      className="mt-5 space-y-4"
      onSubmit={handleSubmit}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
          event.preventDefault();
          void submit();
        }
      }}
    >
      <div
        role="note"
        className="border border-rule bg-paper/70 px-3 py-2.5 text-[0.74rem] leading-relaxed text-ink-soft"
      >
        <p className="font-medium text-ink">
          {enabled ? "Local assistant is on in the app." : "Local assistant is off."}
        </p>
        <p className="mt-1">
          {enabled
            ? "It runs only after you click Run local draft in Context preview, and only in projects you allow below. It uses a local HTTP address on this computer and never edits your manuscript or canon."
            : "No local model runs while this is off. You can still preview context in Review without changing anything here."}
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="border-l-2 border-vermilion bg-vermilion/[0.06] px-3 py-2 text-[0.76rem] leading-relaxed text-vermilion-deep"
        >
          {error}
        </p>
      ) : null}

      <div className="text-[0.78rem] leading-snug text-ink">
        <label htmlFor={`${fieldId}-enabled`} className="flex items-start gap-2">
          <input
            id={`${fieldId}-enabled`}
            type="checkbox"
            aria-describedby={`${fieldId}-enabled-hint`}
            className="mt-0.5 size-4 shrink-0 accent-vermilion"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          <span>Turn on the local assistant</span>
        </label>
        <p
          id={`${fieldId}-enabled-hint`}
          className="ml-6 text-[0.68rem] leading-relaxed text-ink-faint"
        >
          Applies to this computer only. Off by default.
        </p>
      </div>

      <div className="min-w-0 text-[0.72rem] text-ink-soft">
        <label htmlFor={`${fieldId}-endpoint`} className="block font-medium text-ink">
          Local endpoint
        </label>
        <input
          id={`${fieldId}-endpoint`}
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder="http://127.0.0.1:11434/v1/chat/completions"
          aria-describedby={`${fieldId}-endpoint-hint`}
          value={endpoint}
          onChange={(event) => setEndpoint(event.target.value)}
          aria-invalid={Boolean(error && /endpoint|http|loopback|port/i.test(error))}
          className="mt-1 h-9 w-full border border-rule bg-paper px-2 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
        />
        <p
          id={`${fieldId}-endpoint-hint`}
          className="mt-1 text-[0.68rem] leading-relaxed text-ink-faint"
        >
          Plain http:// to 127.0.0.1, localhost, or [::1] only. Include the full path. HTTPS, remote
          hosts, passwords, and redirects are rejected.
        </p>
      </div>

      <div className="min-w-0 text-[0.72rem] text-ink-soft">
        <label htmlFor={`${fieldId}-model`} className="block font-medium text-ink">
          Model name
        </label>
        <input
          id={`${fieldId}-model`}
          type="text"
          spellCheck={false}
          autoComplete="off"
          placeholder="qwen2.5:7b"
          value={model}
          onChange={(event) => setModel(event.target.value)}
          aria-invalid={Boolean(error && /model/i.test(error))}
          className="mt-1 h-9 w-full border border-rule bg-paper px-2 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vermilion"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField
          id={`${fieldId}-context`}
          label="Context limit (tokens)"
          hint="1,000–32,000. Scopes above the limit are rejected."
          value={contextLimitTokens}
          min={1000}
          max={32000}
          onChange={setContextLimitTokens}
        />
        <NumberField
          id={`${fieldId}-timeout`}
          label="Timeout (seconds)"
          hint="5–120 seconds per run."
          value={timeoutSeconds}
          min={5}
          max={120}
          onChange={setTimeoutSeconds}
        />
        <NumberField
          id={`${fieldId}-output`}
          label="Maximum output (tokens)"
          hint="64–2,000 tokens per draft."
          value={maxOutputTokens}
          min={64}
          max={2000}
          onChange={setMaxOutputTokens}
        />
      </div>

      <div className="border-t border-rule/60 pt-4 text-[0.78rem] leading-snug text-ink">
        <label htmlFor={`${fieldId}-allowed`} className="flex items-start gap-2">
          <input
            id={`${fieldId}-allowed`}
            type="checkbox"
            aria-describedby={`${fieldId}-allowed-hint`}
            className="mt-0.5 size-4 shrink-0 accent-vermilion"
            checked={allowed}
            onChange={(event) => setAllowed(event.target.checked)}
          />
          <span>Allow in this project</span>
        </label>
        <p
          id={`${fieldId}-allowed-hint`}
          className="ml-6 text-[0.68rem] leading-relaxed text-ink-faint"
        >
          Applies to {projectName}. Without this, local drafts stay disabled here even when the app
          setting is on.
        </p>
      </div>

      <p className="text-[0.68rem] leading-relaxed text-ink-faint">
        No API keys are stored. Endpoint settings live in app data, not in project folders or
        archives. No request or response content is written to logs.
      </p>

      <DialogFooter className="!mt-5">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </DialogFooter>
      <p className="text-right text-[0.66rem] text-ink-faint">
        Press {modShortcut("Enter")} to save. Escape closes this dialog.
      </p>
    </form>
  );
}

export function LocalAssistantSettingsDialog({
  open,
  onOpenChange,
  projectId,
  projectName,
}: LocalAssistantSettingsDialogProps) {
  const settings = useQuery({
    queryKey: queryKeys.localAssistantSettings,
    queryFn: () => command("get_local_assistant_settings"),
    enabled: open,
    staleTime: 0,
  });
  const permission = useQuery({
    queryKey: queryKeys.localAssistantPermission(projectId),
    queryFn: () => command("get_project_local_assistant_permission"),
    enabled: open && projectId !== "",
    staleTime: 0,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Local assistant</DialogTitle>
          <DialogDescription>
            Optional drafts from a model on this computer. Off by default, local network address
            only, and never applied to your manuscript or canon.
          </DialogDescription>
        </DialogHeader>
        {settings.isPending || permission.isPending ? (
          <p role="status" className="mt-5 text-sm text-ink-soft">
            Loading local assistant settings…
          </p>
        ) : settings.isError || permission.isError ? (
          <div className="mt-5 space-y-3">
            <p role="alert" className="text-sm text-vermilion-deep">
              {errorMessage(settings.error ?? permission.error)}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void settings.refetch();
                void permission.refetch();
              }}
            >
              Try again
            </Button>
          </div>
        ) : open ? (
          <SettingsForm
            key={`${settings.dataUpdatedAt}-${permission.dataUpdatedAt}`}
            initialSettings={settings.data}
            initialAllowed={permission.data.allowed}
            projectId={projectId}
            projectName={projectName}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
