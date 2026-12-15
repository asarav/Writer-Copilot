import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentPropsWithoutRef,
  type ElementRef,
  type HTMLAttributes,
} from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DialogEscapeContextValue {
  isOpen: boolean;
  requestClose: () => void;
}

const DialogEscapeContext = createContext<DialogEscapeContextValue | null>(null);

interface DialogEscapeEntry {
  requestClose: () => void;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
}

// One module-level stack owns Escape dismissal. Radix registers the next layer's
// Escape listener while the top layer unmounts, inside the same keydown event, so
// its per-layer listeners can dismiss two nested dialogs from one keypress.
const dialogStack: DialogEscapeEntry[] = [];
let escapeListenerInstalled = false;

function handleDialogEscape(event: KeyboardEvent) {
  if (event.key !== "Escape" || event.isComposing || event.keyCode === 229) return;
  const top = dialogStack[dialogStack.length - 1];
  if (!top) return;
  event.stopImmediatePropagation();
  top.onEscapeKeyDown?.(event);
  if (event.defaultPrevented) return;
  event.preventDefault();
  top.requestClose();
}

function ensureDialogEscapeListener() {
  if (escapeListenerInstalled || typeof window === "undefined") return;
  escapeListenerInstalled = true;
  window.addEventListener("keydown", handleDialogEscape, { capture: true });
}

const noop = () => undefined;

export function Dialog({
  open,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Root>) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const requestClose = useCallback(() => {
    if (!isControlled) setUncontrolledOpen(false);
    onOpenChangeRef.current?.(false);
  }, [isControlled]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChangeRef.current?.(next);
    },
    [isControlled],
  );

  return (
    <DialogEscapeContext.Provider value={{ isOpen, requestClose }}>
      <DialogPrimitive.Root {...props} open={isOpen} onOpenChange={handleOpenChange}>
        {children}
      </DialogPrimitive.Root>
    </DialogEscapeContext.Provider>
  );
}

export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = forwardRef<
  ElementRef<typeof DialogPrimitive.Overlay>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_180ms_ease-out]",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = "DialogOverlay";

interface DialogContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  hideClose?: boolean;
}

export const DialogContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(
  (
    {
      className,
      children,
      hideClose = false,
      onOpenAutoFocus,
      onCloseAutoFocus,
      onEscapeKeyDown,
      ...props
    },
    ref,
  ) => {
    const openerRef = useRef<HTMLElement | null>(null);
    const escapeContext = useContext(DialogEscapeContext);
    const entryRef = useRef<DialogEscapeEntry | null>(null);
    const onEscapeKeyDownRef = useRef(onEscapeKeyDown);
    const isOpen = escapeContext?.isOpen ?? false;

    useEffect(() => {
      onEscapeKeyDownRef.current = onEscapeKeyDown;
    }, [onEscapeKeyDown]);

    useEffect(() => {
      if (!isOpen) return;
      const entry: DialogEscapeEntry = {
        requestClose: escapeContext?.requestClose ?? noop,
        onEscapeKeyDown: (event) => onEscapeKeyDownRef.current?.(event),
      };
      entryRef.current = entry;
      ensureDialogEscapeListener();
      dialogStack.push(entry);
      return () => {
        if (entryRef.current === entry) entryRef.current = null;
        const index = dialogStack.indexOf(entry);
        if (index >= 0) dialogStack.splice(index, 1);
      };
    }, [isOpen, escapeContext?.requestClose]);

    return (
      <DialogPrimitive.Portal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            "scroll-thin fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto border border-rule bg-paper-raised p-7 shadow-sheet focus:outline-none sm:p-9",
            "data-[state=open]:animate-[dialog-in_220ms_var(--ease-soft)]",
            className,
          )}
          onOpenAutoFocus={(event) => {
            if (document.activeElement instanceof HTMLElement) {
              openerRef.current = document.activeElement;
            }
            onOpenAutoFocus?.(event);
          }}
          onCloseAutoFocus={(event) => {
            if (openerRef.current?.isConnected) {
              event.preventDefault();
              openerRef.current.focus();
            }
            onCloseAutoFocus?.(event);
          }}
          onEscapeKeyDown={onEscapeKeyDown}
          {...props}
        >
          {children}
          {hideClose ? null : (
            <DialogPrimitive.Close
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center text-ink-faint transition-colors hover:text-ink focus-visible:outline-vermilion"
              aria-label="Close dialog"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  },
);
DialogContent.displayName = "DialogContent";

export function DialogHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("space-y-2.5 pr-8", className)} {...props} />;
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}

export const DialogTitle = forwardRef<
  ElementRef<typeof DialogPrimitive.Title>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("font-serif text-3xl leading-tight text-ink", className)}
    {...props}
  />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = forwardRef<
  ElementRef<typeof DialogPrimitive.Description>,
  ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm leading-relaxed text-ink-soft", className)}
    {...props}
  />
));
DialogDescription.displayName = "DialogDescription";

export type DialogContentElement = ComponentProps<typeof DialogContent>;
