import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "./glyphs";

// 56 px on desktop, 52 px on phone. The demo clock shows simulated time.

export type NavItem = { href: string; label: string };

export const PUBLIC_NAV: NavItem[] = [
  { href: "/", label: "Live map" },
  { href: "/donate", label: "Report food" },
  { href: "/demo", label: "Try the demo" },
];

export function DemoClock({ time }: { time?: string }) {
  return (
    <div
      className="flex h-7 items-center gap-1.5 rounded-sm bg-bg-100 pr-2 pl-[5px] text-[12px] shadow-ring"
      aria-label={time ? `Demo time ${time}` : "Demo time"}
    >
      <span className="rounded-[3px] bg-bg-300 px-[5px] py-px text-[11px] font-medium">Demo</span>
      <span className="font-mono">{time ?? "--:--"}</span>
    </div>
  );
}

export function TopBar({
  time,
  nav,
  current,
  label,
  children,
  className,
}: {
  /** Demo time, "22:51". */
  time?: string;
  /** Desktop links. Hidden on phone. */
  nav?: NavItem[];
  current?: string;
  /** Small grey text, e.g. "Shelter staff". Desktop only. */
  label?: string;
  /** Extra controls on the right, before the clock (language switch). */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "relative z-20 flex h-[52px] flex-none items-center gap-2.5 border-b border-line-100 bg-bg-000 px-4 lg:h-14 lg:px-6",
        className,
      )}
    >
      <Link
        href="/"
        className="flex items-center gap-2 text-[15px] font-medium tracking-[-0.01em] no-underline"
      >
        <Logo />
        Doosri Baraat
      </Link>
      {label && <span className="ml-4 hidden text-[13px] text-text-300 lg:inline">{label}</span>}
      {nav && (
        <nav className="ml-6 hidden gap-1 text-[14px] lg:flex" aria-label="Main">
          {nav.map((item) => {
            const active = item.href === current;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1.5 no-underline",
                  active ? "bg-bg-300 text-text-100" : "text-text-200 hover:text-text-100",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
      <div className="flex-1" />
      {children}
      <DemoClock time={time} />
    </header>
  );
}

/** EN / हिंदी switch on the volunteer page. */
export function LanguageSwitch({
  lang,
  onChange,
}: {
  lang: "en" | "hi";
  onChange: (lang: "en" | "hi") => void;
}) {
  const option = (value: "en" | "hi", text: string) => (
    <button
      type="button"
      lang={value}
      aria-pressed={lang === value}
      onClick={() => onChange(value)}
      className={cn(
        "h-6 cursor-pointer rounded-sm px-[9px] text-[12px]",
        lang === value ? "bg-bg-300 text-text-100" : "bg-transparent text-text-200 hover:text-text-100",
      )}
    >
      {text}
    </button>
  );
  return (
    <div className="flex rounded-md bg-bg-100 p-0.5 shadow-ring" role="group" aria-label="Language">
      {option("en", "EN")}
      {option("hi", "हिंदी")}
    </div>
  );
}
