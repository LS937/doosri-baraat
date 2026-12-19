import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

// UI-HANDOFF.md rules 7 and 8. One primary button per screen.
// Sizes: 32 small, 40 desktop, 48 phone. Loading shows a spinner and blocks taps.

export type ButtonKind = "primary" | "secondary";
export type ButtonSize = 32 | 40 | 48;

const SIZE: Record<ButtonSize, string> = {
  32: "h-8 px-3 text-[14px]",
  40: "h-10 px-4 text-[14px]",
  48: "h-12 px-4 text-[15px]",
};

export function buttonClass({
  kind = "secondary",
  size = 40,
  disabled,
  full,
  className,
}: {
  kind?: ButtonKind;
  size?: ButtonSize;
  disabled?: boolean;
  full?: boolean;
  className?: string;
}) {
  return cn(
    "inline-flex select-none items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap no-underline transition-colors",
    SIZE[size],
    full && "w-full",
    disabled
      ? "cursor-not-allowed bg-bg-300 text-text-300"
      : kind === "primary"
        ? "cursor-pointer bg-[var(--button-primary)] text-text-inverse hover:bg-[var(--button-primary-hover)] hover:text-text-inverse"
        : "cursor-pointer bg-bg-100 text-text-100 shadow-ring hover:bg-bg-200 hover:text-text-100",
    className,
  );
}

export function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("spin inline-block flex-none rounded-full border-2 border-text-200 border-t-text-100", className)}
      style={{ width: size, height: size }}
    />
  );
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  kind?: ButtonKind;
  size?: ButtonSize;
  full?: boolean;
  /** Shows the spinner and this text, e.g. "Accepting…". */
  loading?: string | false;
  children: ReactNode;
};

export function AppButton({
  kind = "secondary",
  size = 40,
  full,
  loading,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: Props) {
  const busy = Boolean(loading);
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        buttonClass({ kind, size, full, disabled: disabled && !busy, className }),
        busy && "cursor-progress bg-bg-300 text-text-100 shadow-none hover:bg-bg-300",
      )}
      {...rest}
    >
      {busy ? (
        <>
          <Spinner size={size === 48 ? 16 : 14} />
          {loading}
        </>
      ) : (
        children
      )}
    </button>
  );
}

export function LinkButton({
  href,
  kind = "secondary",
  size = 40,
  full,
  className,
  children,
  external,
}: {
  href: string;
  kind?: ButtonKind;
  size?: ButtonSize;
  full?: boolean;
  className?: string;
  children: ReactNode;
  external?: boolean;
}) {
  const cls = buttonClass({ kind, size, full, className });
  return external ? (
    <a href={href} className={cls} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}
