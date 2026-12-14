import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type {
  NarrativeDistance,
  NarrativeTense,
  PointOfView,
  ProjectStyleProfile,
  UpdateProjectStyleProfileInput,
} from "@writer-copilot/contracts";
import { command, queryKeys } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";

const POINT_OF_VIEW_OPTIONS: { value: PointOfView; label: string }[] = [
  { value: "first", label: "First person" },
  { value: "second", label: "Second person" },
  { value: "third_limited", label: "Third person, limited" },
  { value: "third_omniscient", label: "Third person, omniscient" },
  { value: "multiple", label: "Multiple viewpoints" },
  { value: "other", label: "Other or mixed" },
];

const TENSE_OPTIONS: { value: NarrativeTense; label: string }[] = [
  { value: "past", label: "Past" },
  { value: "present", label: "Present" },
  { value: "future", label: "Future" },
  { value: "mixed", label: "Mixed" },
];

const DISTANCE_OPTIONS: { value: NarrativeDistance; label: string }[] = [
  { value: "intimate", label: "Intimate" },
  { value: "close", label: "Close" },
  { value: "balanced", label: "Balanced" },
  { value: "distant", label: "Distant" },
  { value: "varied", label: "Varied" },
];

const STYLE_PANEL_PROPS = {
  role: "tabpanel" as const,
  id: "project-panel-style",
  "aria-labelledby": "project-tab-style",
};

interface StyleForm {
  audience: string;
  genresText: string;
  pointOfView: PointOfView;
  tense: NarrativeTense;
  narrativeDistance: NarrativeDistance;
  voiceNotes: string;
  stylePreferences: string;
  avoidList: string;
  contentBoundaries: string;
}

function blankForm(): StyleForm {
  return {
    audience: "",
    genresText: "",
    pointOfView: "third_limited",
    tense: "past",
    narrativeDistance: "close",
    voiceNotes: "",
    stylePreferences: "",
    avoidList: "",
    contentBoundaries: "",
  };
}

function toForm(profile: ProjectStyleProfile): StyleForm {
  return {
    audience: profile.audience,
    genresText: profile.genres.join(", "),
    pointOfView: profile.pointOfView,
    tense: profile.tense,
    narrativeDistance: profile.narrativeDistance,
    voiceNotes: profile.voiceNotes,
    stylePreferences: profile.stylePreferences,
    avoidList: profile.avoidList,
    contentBoundaries: profile.contentBoundaries,
  };
}

function sameForm(left: StyleForm, right: StyleForm): boolean {
  return (
    left.audience === right.audience &&
    left.genresText === right.genresText &&
    left.pointOfView === right.pointOfView &&
    left.tense === right.tense &&
    left.narrativeDistance === right.narrativeDistance &&
    left.voiceNotes === right.voiceNotes &&
    left.stylePreferences === right.stylePreferences &&
    left.avoidList === right.avoidList &&
    left.contentBoundaries === right.contentBoundaries
  );
}

function toInput(form: StyleForm): UpdateProjectStyleProfileInput {
  return {
    audience: form.audience,
    genres: form.genresText
      .split(",")
      .map((genre) => genre.trim())
      .filter(Boolean),
    pointOfView: form.pointOfView,
    tense: form.tense,
    narrativeDistance: form.narrativeDistance,
    voiceNotes: form.voiceNotes,
    stylePreferences: form.stylePreferences,
    avoidList: form.avoidList,
    contentBoundaries: form.contentBoundaries,
  };
}

export function StyleProfileView() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<StyleForm | null>(null);

  const profile = useQuery({
    queryKey: queryKeys.projectStyleProfile,
    queryFn: () => command("get_project_style_profile"),
    staleTime: 0,
  });

  const form = draft ?? (profile.data ? toForm(profile.data) : null);

  const save = useMutation({
    mutationFn: (input: UpdateProjectStyleProfileInput) =>
      command("update_project_style_profile", { input }),
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.projectStyleProfile, saved);
      setDraft(toForm(saved));
      toast.success("Style profile saved.", {
        description: "It stays in this project and does not change your manuscript.",
      });
    },
    onError: (error) => {
      toast.error("Could not save the style profile.", { description: errorMessage(error) });
    },
  });

  const update = <K extends keyof StyleForm>(key: K, value: StyleForm[K]) => {
    setDraft((current) => ({
      ...(current ?? (profile.data ? toForm(profile.data) : blankForm())),
      [key]: value,
    }));
  };

  const baseline = profile.data ? toForm(profile.data) : null;
  const saved = Boolean(form && baseline && sameForm(form, baseline));
  const dirty = Boolean(form && !saved);

  if (profile.isPending) {
    return (
      <div
        {...STYLE_PANEL_PROPS}
        className="mt-5 flex items-center gap-2 py-10 text-sm text-ink-soft"
      >
        <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
        Reading the style profile…
      </div>
    );
  }

  if (profile.isError) {
    return (
      <div {...STYLE_PANEL_PROPS} className="mt-5">
        <p
          role="alert"
          className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
        >
          {errorMessage(profile.error)}
        </p>
        <Button className="mt-3" size="sm" variant="outline" onClick={() => profile.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!profile.data && !form) {
    return (
      <div {...STYLE_PANEL_PROPS} className="mt-5">
        <div className="border border-dashed border-rule px-5 py-8 text-center">
          <h3 className="font-serif text-xl text-ink">No style profile yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
            Record the audience, viewpoint, and voice you intend for this project. This is author
            intent, not an AI verdict.
          </p>
          <Button
            className="mt-4"
            size="sm"
            variant="outline"
            onClick={() => setDraft(blankForm())}
          >
            Create style profile
          </Button>
        </div>
      </div>
    );
  }

  if (!form) return null;

  return (
    <div {...STYLE_PANEL_PROPS} className="mt-5 flex max-h-[48vh] flex-col">
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="border border-rule bg-paper/55 p-4">
          <h3 className="font-serif text-xl text-ink">Intended style</h3>
          <p className="mt-1 max-w-2xl text-[0.72rem] leading-relaxed text-ink-soft">
            This profile is local author intent, not an AI verdict. It does not analyze prose,
            produce a score, or call a model.
          </p>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="style-audience">Audience</Label>
            <Input
              id="style-audience"
              className="mt-1"
              value={form.audience}
              onChange={(event) => update("audience", event.target.value)}
              placeholder="Adult, young adult, general readers…"
              maxLength={120}
            />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="style-genres">Genres</Label>
            <Input
              id="style-genres"
              className="mt-1"
              value={form.genresText}
              onChange={(event) => update("genresText", event.target.value)}
              placeholder="Fantasy, mystery, literary"
              maxLength={1_000}
            />
            <p className="mt-1 text-[0.65rem] text-ink-faint">
              Separate genres with commas. Up to 12.
            </p>
          </div>

          <div>
            <Label htmlFor="style-point-of-view">Point of view</Label>
            <select
              id="style-point-of-view"
              value={form.pointOfView}
              onChange={(event) => update("pointOfView", event.target.value as PointOfView)}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              {POINT_OF_VIEW_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="style-tense">Tense</Label>
            <select
              id="style-tense"
              value={form.tense}
              onChange={(event) => update("tense", event.target.value as NarrativeTense)}
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              {TENSE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="style-distance">Narrative distance</Label>
            <select
              id="style-distance"
              value={form.narrativeDistance}
              onChange={(event) =>
                update("narrativeDistance", event.target.value as NarrativeDistance)
              }
              className="mt-2 h-10 w-full border border-rule bg-paper-raised px-2 text-sm text-ink"
            >
              {DISTANCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="style-voice">Voice notes</Label>
            <textarea
              id="style-voice"
              value={form.voiceNotes}
              onChange={(event) => update("voiceNotes", event.target.value)}
              rows={3}
              maxLength={4_000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
              placeholder="How the narration should sound."
            />
          </div>

          <div className="sm:col-span-2">
            <Label htmlFor="style-preferences">Style preferences</Label>
            <textarea
              id="style-preferences"
              value={form.stylePreferences}
              onChange={(event) => update("stylePreferences", event.target.value)}
              rows={3}
              maxLength={4_000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
              placeholder="Sentence rhythm, description, dialogue, and structure you want."
            />
          </div>

          <div>
            <Label htmlFor="style-avoid">Avoid list</Label>
            <textarea
              id="style-avoid"
              value={form.avoidList}
              onChange={(event) => update("avoidList", event.target.value)}
              rows={3}
              maxLength={4_000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
              placeholder="Patterns and habits to avoid."
            />
          </div>

          <div>
            <Label htmlFor="style-boundaries">Content boundaries</Label>
            <textarea
              id="style-boundaries"
              value={form.contentBoundaries}
              onChange={(event) => update("contentBoundaries", event.target.value)}
              rows={3}
              maxLength={4_000}
              className="mt-2 w-full resize-y border border-rule bg-paper-raised px-3 py-2 text-sm leading-relaxed text-ink outline-none focus:border-vermilion"
              placeholder="Material this project will not depict."
            />
          </div>
        </div>
      </div>

      <div className="mt-3 border-t border-rule/70 pt-3">
        <FieldError>{save.isError ? errorMessage(save.error) : null}</FieldError>

        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[0.68rem] text-ink-faint" aria-live="polite">
            {save.isPending ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                Saving…
              </>
            ) : saved ? (
              <>
                <Check className="h-3 w-3 text-moss" aria-hidden="true" />
                Saved
              </>
            ) : dirty ? (
              "Unsaved changes"
            ) : (
              "Not saved yet"
            )}
          </p>
          <Button
            size="sm"
            onClick={() => save.mutate(toInput(form))}
            disabled={save.isPending || saved}
          >
            {save.isPending ? "Saving…" : "Save profile"}
          </Button>
        </div>
      </div>
    </div>
  );
}
