export interface ShortcutItem {
  keys: string[];
  description: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

/** True on macOS so shortcut hints match the keyboard in front of the author. */
export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform = navigator.platform ?? "";
  const userAgent = navigator.userAgent ?? "";
  return /Mac|iPhone|iPad|iPod/i.test(platform) || /Mac OS X/i.test(userAgent);
}

/** Show the right primary modifier for a key token. */
export function shortcutKeyLabel(key: string): string {
  if (key === "Mod" || key === "Ctrl/Cmd") return isMacPlatform() ? "Cmd" : "Ctrl";
  return key;
}

/** Format keys such as ["Mod", "Shift", "F"] for inline copy and titles. */
export function shortcutCombo(keys: string[]): string {
  return keys.map(shortcutKeyLabel).join("+");
}

/** Format a single primary-modifier combo such as "Shift+F". */
export function modShortcut(key: string): string {
  return shortcutCombo(["Mod", key]);
}

/** Single source for the shortcut guide and its tests. */
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Writing",
    items: [
      { keys: ["Mod", "S"], description: "Commit a revision of the open chapter" },
      { keys: ["Mod", "F"], description: "Find in the open chapter" },
    ],
  },
  {
    title: "Navigation",
    items: [
      { keys: ["Mod", "K"], description: "Open the Go-to palette" },
      { keys: ["Mod", "Shift", "F"], description: "Search the manuscript" },
      { keys: ["Mod", "Shift", "E"], description: "Open Entities" },
      {
        keys: ["/"],
        description: "Focus search or filters in the open list or board view",
      },
      {
        keys: ["Arrow keys", "Home", "End"],
        description: "Move through lists, story graph nodes, map locations, and Project tabs",
      },
    ],
  },
  {
    title: "Dialogs",
    items: [
      { keys: ["Mod", "Enter"], description: "Save the open dialog" },
      { keys: ["Esc"], description: "Close the top dialog" },
      { keys: ["?"], description: "Show this shortcut guide" },
    ],
  },
];
