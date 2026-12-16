import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; description: string }>;
}> = [
  {
    title: "Writing",
    items: [
      { keys: ["Ctrl/Cmd", "S"], description: "Commit a revision of the open chapter" },
      { keys: ["Ctrl/Cmd", "F"], description: "Find in the open chapter" },
    ],
  },
  {
    title: "Navigation",
    items: [
      { keys: ["Ctrl/Cmd", "Shift", "F"], description: "Search the manuscript" },
      { keys: ["Ctrl/Cmd", "Shift", "E"], description: "Open story entities" },
      {
        keys: ["/"],
        description: "Filter the entity, scene, event, visual, or story map list",
      },
      {
        keys: ["Arrow keys", "Home", "End"],
        description: "Move through lists, story graph nodes, and Project tabs",
      },
    ],
  },
  {
    title: "Dialogs",
    items: [
      { keys: ["Ctrl/Cmd", "Enter"], description: "Save the open dialog" },
      { keys: ["Esc"], description: "Close the top dialog" },
      { keys: ["?"], description: "Show this shortcut guide" },
    ],
  },
];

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
        <div className="scroll-thin mt-6 max-h-[60vh] space-y-5 overflow-y-auto pr-1">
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
                          {key}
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
