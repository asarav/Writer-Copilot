import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { LocationMapLocation } from "@writer-copilot/contracts";
import { command } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function LocationMapRegionDialog({
  open,
  onOpenChange,
  location,
  existingRegions,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  location: LocationMapLocation;
  existingRegions: string[];
  onSaved: () => Promise<void>;
}) {
  const [region, setRegion] = useState(location.explicitRegion ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (regionLabel: string) =>
      command("save_location_map_placement", {
        input: { entityId: location.entity.id, regionLabel },
      }),
    onSuccess: async () => {
      await onSaved();
      onOpenChange(false);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  const clear = useMutation({
    mutationFn: () => command("clear_location_map_placement", { entityId: location.entity.id }),
    onSuccess: async () => {
      await onSaved();
      onOpenChange(false);
    },
    onError: (mutationError) => setError(errorMessage(mutationError)),
  });
  const busy = save.isPending || clear.isPending;

  const submit = () => {
    if (busy) return;
    setError(null);
    const label = region.trim();
    if (!label) {
      if (location.explicitRegion) {
        clear.mutate();
      } else {
        setError("Enter a region name before saving.");
      }
      return;
    }
    save.mutate(label);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent aria-describedby="location-region-dialog-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Location map</p>
          <DialogTitle>Edit region for {location.entity.name}.</DialogTitle>
          <DialogDescription id="location-region-dialog-description">
            A saved region overrides the derived region for this location and its descendants. Leave
            the field empty to derive the region from the parent location or this location&apos;s
            name.
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-6 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div>
            <label htmlFor="location-region-label" className="eyebrow block text-ink-soft">
              Region
            </label>
            <Input
              id="location-region-label"
              autoFocus
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              maxLength={80}
              list="location-region-suggestions"
              aria-describedby="location-region-help"
              className="mt-1"
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <datalist id="location-region-suggestions">
              {existingRegions.map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
            <p id="location-region-help" className="mt-1 text-meta leading-relaxed text-ink-soft">
              Empty means derived. Existing regions are suggested as you type.
            </p>
          </div>
          {error ? (
            <p
              className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          <DialogFooter>
            {location.explicitRegion ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setError(null);
                  clear.mutate();
                }}
                disabled={busy}
              >
                Clear saved region
              </Button>
            ) : null}
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {save.isPending ? "Saving…" : clear.isPending ? "Clearing…" : "Save region"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
