import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./glyphs";
import { Logo } from "./Logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

// 56 px on desktop, 52 px on phone. The story clock shows simulated time.

export type NavItem = { href: string; label: string };

export const PUBLIC_NAV: NavItem[] = [
  { href: "/", label: "Live map" },
  { href: "/donate", label: "Report food" },
  { href: "/demo", label: "See how it works" },
];

/** The story's clock. The tooltip says it is simulated, so the badge can stay quiet. */
export function DemoClock({ time }: { time?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            tabIndex={0}
            className="flex h-7 cursor-default items-center gap-1.5 rounded-sm bg-bg-100 px-2 text-[12px] shadow-ring"
            aria-label={time ? `Story time ${time}, simulated` : "Story time, simulated"}
          />
        }
      >
        <Icon name="clock" size={13} color="#8F8F8F" />
        <span className="font-mono">{time ?? "--:--"}</span>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="max-w-[240px] text-[12px] leading-[17px]">
        Simulated clock: the story starts at 22:45 and runs at normal speed. Restart the story to set it back.
      </TooltipContent>
    </Tooltip>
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
  /** Extra controls on the right, before the clock. */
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
        <Logo size={28} className="size-6 lg:size-7" />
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
