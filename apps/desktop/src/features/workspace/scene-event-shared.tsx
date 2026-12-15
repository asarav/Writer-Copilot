import type { ReactNode } from "react";
import { Check, Clock3, Loader2, Sparkles, Users, XCircle } from "lucide-react";
import type { FactReviewStatus } from "@writer-copilot/contracts";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { REVIEW_LABELS, type OrderState } from "@/features/workspace/scene-event-model";
export function OrderFields({
  value,
  onChange,
  prefix,
}: {
  value: OrderState;
  onChange: (value: OrderState) => void;
  prefix: string;
}) {
  return (
    <fieldset>
      <legend className="eyebrow text-ink">Order</legend>
      <div className="mt-2 grid gap-3 sm:grid-cols-3">
        {(
          [
            ["storyOrder", "Story"],
            ["revealOrder", "Reveal"],
            ["manuscriptOrder", "Manuscript"],
          ] as const
        ).map(([field, label]) => (
          <div key={field}>
            <label htmlFor={`${prefix}-${field}`} className="block text-meta text-ink">
              {label}
            </label>
            <Input
              id={`${prefix}-${field}`}
              type="number"
              min="0"
              max="1000000"
              value={value[field]}
              onChange={(input) => onChange({ ...value, [field]: input.target.value })}
              className="mt-1"
            />
          </div>
        ))}
      </div>
      <p className="mt-1 text-meta leading-relaxed text-ink">
        Order is unique per timeline and axis. A scene and an event may share a position.
      </p>
    </fieldset>
  );
}

export function ReviewButtons({
  status,
  busy,
  onReview,
  onSupersede,
}: {
  status: FactReviewStatus;
  busy: boolean;
  onReview: (status: FactReviewStatus) => void;
  onSupersede: () => void;
}) {
  if (status === "superseded") return null;
  return (
    <>
      {status !== "confirmed" ? (
        <Button size="sm" variant="quiet" onClick={() => onReview("confirmed")} disabled={busy}>
          <Check className="h-3 w-3" aria-hidden="true" />
          Confirm
        </Button>
      ) : null}
      {status !== "rejected" ? (
        <Button size="sm" variant="quiet" onClick={() => onReview("rejected")} disabled={busy}>
          <XCircle className="h-3 w-3" aria-hidden="true" />
          Reject
        </Button>
      ) : null}
      {status !== "deferred" ? (
        <Button size="sm" variant="quiet" onClick={() => onReview("deferred")} disabled={busy}>
          <Clock3 className="h-3 w-3" aria-hidden="true" />
          Defer
        </Button>
      ) : null}
      <Button size="sm" variant="quiet" onClick={onSupersede} disabled={busy}>
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        Supersede
      </Button>
    </>
  );
}

export function StatusBadge({ status }: { status: FactReviewStatus }) {
  return (
    <span
      className={cn(
        "shrink-0 border px-2 py-1 font-mono text-micro uppercase tracking-[0.1em]",
        status === "confirmed" && "border-moss/40 bg-moss/[0.06] text-moss",
        status === "rejected" && "border-vermilion/40 bg-vermilion/[0.05] text-vermilion-deep",
        status === "superseded" && "border-rule text-ink",
        status === "deferred" && "border-brass/50 bg-brass/[0.06] text-brass-deep",
        status === "unreviewed" && "border-rule text-ink",
      )}
    >
      {REVIEW_LABELS[status]}
    </span>
  );
}

export function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-micro uppercase tracking-[0.11em] text-ink">{label}</dt>
      <dd className="mt-0.5 leading-snug text-ink">{value}</dd>
    </div>
  );
}

export function SectionHeading({ label, action }: { label: string; action?: ReactNode }) {
  return (
    <div className="mt-5 flex items-center justify-between gap-2">
      <p className="eyebrow text-ink">{label}</p>
      {action}
    </div>
  );
}

export function EmptyList({
  icon,
  title,
  detail,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
}) {
  return (
    <div className="px-4 py-8">
      <span className="text-ink">{icon}</span>
      <p className="mt-3 font-serif text-lg text-ink">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-ink">{detail}</p>
    </div>
  );
}

export function EmptyDetail({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex h-full min-h-[18rem] items-center justify-center px-8 text-center">
      <div className="max-w-xs">
        <Users className="mx-auto h-6 w-6 text-ink" aria-hidden="true" />
        <p className="mt-4 font-serif text-xl text-ink">{title}</p>
        <p className="mt-2 text-sm leading-relaxed text-ink">{detail}</p>
      </div>
    </div>
  );
}

export function LoadingLine({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-8 text-sm text-ink">
      <Loader2 className="h-4 w-4 animate-spin text-vermilion" aria-hidden="true" />
      {label}
    </div>
  );
}

export function DialogError({ children }: { children: ReactNode }) {
  return (
    <p
      className="border-l-2 border-vermilion bg-vermilion/[0.05] px-3 py-2 text-sm text-vermilion-deep"
      role="alert"
    >
      {children}
    </p>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  actionLabel: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby="confirm-scene-event-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Confirmation</p>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription id="confirm-scene-event-description">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-6">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={onConfirm} disabled={busy}>
            {busy ? "Working…" : actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
