import type { KeyboardEvent } from "react";

/** True when a key event came from a field that accepts typed text. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Submit a dialog form from Ctrl+Enter or Cmd+Enter. The form's own submit
 * handler still owns validation and pending guards.
 */
export function submitOnModEnter(event: KeyboardEvent<HTMLFormElement>): void {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    if (event.repeat) return;
    event.currentTarget.requestSubmit();
  }
}
