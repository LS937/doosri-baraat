"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AppButton } from "./app-button";

// A bottom sheet on phone, a centred 420 px dialog on desktop, over the scrim.
// Built on <dialog>, which traps focus and closes on Escape. Never window.confirm.

export function ConfirmSheet({
  open,
  title,
  text,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  lang,
}: {
  open: boolean;
  title: ReactNode;
  text: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  lang?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      lang={lang}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === ref.current && onCancel()}
      aria-labelledby="confirm-title"
      className="fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none overflow-hidden rounded-t-xl bg-bg-100 p-0 text-text-100 shadow-float backdrop:bg-scrim lg:inset-0 lg:m-auto lg:h-fit lg:w-[420px] lg:rounded-lg"
    >
      {/* Phone: sheet with a handle and stacked 48 px buttons. */}
      <div className="flex flex-col gap-3 px-5 pt-2 pb-6 lg:hidden">
        <div className="mx-auto mb-2.5 h-1 w-9 rounded-[2px] bg-bg-300" />
        <h2 id="confirm-title" className="m-0 text-[20px] leading-7 font-medium tracking-[-0.01em]">
          {title}
        </h2>
        <p className="m-0 text-[15px] leading-[22px] text-text-200">{text}</p>
        <div className="mt-2 flex flex-col gap-2">
          <AppButton kind="primary" size={48} full onClick={onConfirm}>
            {confirmLabel}
          </AppButton>
          <AppButton size={48} full onClick={onCancel}>
            {cancelLabel}
          </AppButton>
        </div>
      </div>
      {/* Desktop: dialog with a footer bar, primary on the right. */}
      <div className="hidden lg:block">
        <div className="flex flex-col gap-2 px-6 py-5">
          <h2 className="m-0 text-[16px] leading-6 font-medium tracking-[-0.01em]">{title}</h2>
          <p className="m-0 text-[14px] leading-5 text-text-200">{text}</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-line-100 bg-bg-000 px-4 py-3">
          <AppButton size={32} onClick={onCancel}>
            {cancelLabel}
          </AppButton>
          <AppButton kind="primary" size={32} onClick={onConfirm}>
            {confirmLabel}
          </AppButton>
        </div>
      </div>
    </dialog>
  );
}
