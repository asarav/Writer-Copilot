import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

/** True when a key event came from a field that accepts typed text. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Focus the search or filter field of the visible view when `/` is pressed.
 * The shortcut stays inside the owning view: it ignores editable targets and
 * nested dialogs layered above the view's dialog.
 */
export function useSlashShortcut(enabled: boolean, getTarget: () => HTMLElement | null): void {
  const targetRef = useRef(getTarget);

  useEffect(() => {
    targetRef.current = getTarget;
  });

  useEffect(() => {
    if (!enabled) return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== "/" || isEditableTarget(event.target)) return;
      if (document.querySelectorAll('[role="dialog"]').length > 1) return;
      const target = targetRef.current();
      if (!target) return;
      event.preventDefault();
      target.focus();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [enabled]);
}

/**
 * Submit a dialog form from Ctrl+Enter or Cmd+Enter. The form's own submit
 * handler still owns validation and pending guards.
 */
export function submitOnModEnter(event: ReactKeyboardEvent<HTMLFormElement>): void {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    if (event.repeat) return;
    event.currentTarget.requestSubmit();
  }
}
