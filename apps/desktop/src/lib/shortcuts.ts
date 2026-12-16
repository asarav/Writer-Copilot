export interface ShortcutItem {
  keys: string[];
  description: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

/** Single source for the shortcut guide and its tests. */
export const SHORTCUT_GROUPS: ShortcutGroup[] = [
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
      { keys: ["Ctrl/Cmd", "K"], description: "Open the Go-to palette" },
      { keys: ["Ctrl/Cmd", "Shift", "F"], description: "Search the manuscript" },
      { keys: ["Ctrl/Cmd", "Shift", "E"], description: "Open Entities" },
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
      { keys: ["Ctrl/Cmd", "Enter"], description: "Save the open dialog" },
      { keys: ["Esc"], description: "Close the top dialog" },
      { keys: ["?"], description: "Show this shortcut guide" },
    ],
  },
];
