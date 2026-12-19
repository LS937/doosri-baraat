import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Glyph, Icon } from "./glyphs";

// info / warn / stop / ok box with icon, title, lines and an optional link.
// Warn is a decline or a time warning: never an error colour.

export type NoticeTone = "info" | "warn" | "stop" | "ok";

const RING: Record<NoticeTone, string> = {
  info: "shadow-group",
  warn: "shadow-warn",
  stop: "shadow-stop",
  ok: "shadow-ok",
};

const TITLE: Record<NoticeTone, string> = {
  info: "text-text-100",
  warn: "text-marigold",
  stop: "text-red",
  ok: "text-green",
};

function NoticeIcon({ tone }: { tone: NoticeTone }) {
  if (tone === "ok") return <Glyph name="received" size={16} />;
  if (tone === "stop") return <Glyph name="stopped" size={16} />;
  if (tone === "warn") return <Icon name="alert" size={16} color="#E5A54B" />;
  return <Icon name="info" size={16} color="#A1A1A1" />;
}

export function Notice({
  tone = "info",
  title,
  children,
  link,
  action,
  className,
  role,
}: {
  tone?: NoticeTone;
  title: ReactNode;
  children?: ReactNode;
  link?: { href: string; label: string };
  /** A link-styled button that stays on the page. */
  action?: { label: string; onClick: () => void };
  className?: string;
  role?: "status" | "alert";
}) {
  return (
    <div
      role={role}
      className={cn("flex gap-3 rounded-md bg-bg-100 px-4 py-3.5", RING[tone], className)}
    >
      <span className="flex-none pt-px">
        <NoticeIcon tone={tone} />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className={cn("text-[14px] font-medium", TITLE[tone])}>{title}</div>
        {children && <div className="text-[13px] leading-[19px] text-text-200">{children}</div>}
        {link && (
          <a href={link.href} className="text-[13px] text-text-100" target="_blank" rel="noopener noreferrer">
            {link.label}
          </a>
        )}
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="cursor-pointer self-start text-left text-[13px] text-text-100 underline underline-offset-2"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}
