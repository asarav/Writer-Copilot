import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SHORTCUT_GROUPS, shortcutKeyLabel } from "@/lib/shortcuts";

export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" aria-describedby="keyboard-shortcuts-description">
        <DialogHeader>
          <p className="eyebrow text-vermilion">Reference</p>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription id="keyboard-shortcuts-description">
            Use Ctrl on Windows or Linux and Command on Mac. Shortcuts stay out of the way while you
            write in the editor.
          </DialogDescription>
        </DialogHeader>
        <div
          role="region"
          aria-label="Shortcut list"
          tabIndex={0}
          className="scroll-thin mt-6 max-h-[60vh] space-y-5 overflow-y-auto pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vermilion"
        >
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} aria-labelledby={`shortcut-group-${group.title}`}>
              <h3 id={`shortcut-group-${group.title}`} className="eyebrow text-ink-faint">
                {group.title}
              </h3>
              <ul className="mt-2 divide-y divide-rule/70 border-y border-rule/70">
                {group.items.map((item) => (
                  <li
                    key={`${item.keys.join("+")}-${item.description}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <span className="text-sm text-ink-soft">{item.description}</span>
                    <span className="flex flex-wrap items-center gap-1">
                      {item.keys.map((key) => (
                        <kbd
                          key={key}
                          className="border border-rule bg-paper-raised px-1.5 py-0.5 font-mono text-micro text-ink"
                        >
                          {shortcutKeyLabel(key)}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
