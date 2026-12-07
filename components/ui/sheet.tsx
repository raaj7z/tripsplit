"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn, dismissMobileKeyboard } from "@/lib/utils";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export function SheetContent({
  children,
  title,
  description,
  className,
}: {
  children: React.ReactNode;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[1px]" />
      <Dialog.Content
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          dismissMobileKeyboard();
        }}
        className={cn(
          "fixed bottom-0 right-0 z-50 flex max-h-[92vh] w-full flex-col rounded-t-2xl border-l border-t border-border bg-white p-6 shadow-2xl md:top-0 md:max-h-screen md:max-w-lg md:rounded-l-2xl md:rounded-tr-none",
          className
        )}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <Dialog.Title className="text-lg font-bold tracking-tight text-ink">
              {title}
            </Dialog.Title>
            {description && (
              <Dialog.Description className="mt-0.5 text-xs text-muted">
                {description}
              </Dialog.Description>
            )}
          </div>
          <Dialog.Close
            className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </Dialog.Close>
        </div>
        <div className="flex-1 overflow-y-auto pr-1">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
