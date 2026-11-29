"use client";

import { X } from "lucide-react";
import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { IconButton } from "./button";

/**
 * A modal `<dialog>` with a title and a close button. `onClose` runs on Escape, on the close
 * button, and whenever the dialog closes.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
  viewport = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  viewport?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    else if (!open && element.open) element.close();
    // Next.js keeps a page it leaves mounted but hidden: a modal left open there would block
    // every click on the next page.
    return () => {
      if (element.open) element.close();
    };
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={open ? onClose : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby={titleId}
      className={`m-auto rounded-lg border border-border bg-background text-foreground shadow-xl backdrop:bg-black/40 ${viewport ? "h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-6xl overflow-hidden sm:h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)]" : `w-[calc(100%-2rem)] ${wide ? "max-w-2xl" : "max-w-md"}`}`}
    >
      {open && (
        <div
          className={`flex flex-col ${viewport ? "h-full min-h-0" : "gap-4 p-5"}`}
        >
          <div
            className={`flex justify-between gap-4 ${viewport ? "shrink-0 items-center border-b border-border px-3 py-1.5" : "items-start"}`}
          >
            <div>
              <h2 id={titleId} className="text-base font-semibold">
                {title}
              </h2>
              {description && (
                <p className="mt-1 text-xs text-muted">{description}</p>
              )}
            </div>
            <IconButton label="Close" onClick={onClose}>
              <X className="size-4" />
            </IconButton>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A labelled text field, as the dialogs use it. */
export const FIELD =
  "rounded-md border border-border bg-background px-2.5 py-1.5 text-sm outline-none focus:border-accent";
