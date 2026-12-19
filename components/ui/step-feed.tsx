import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { hhmm } from "@/lib/ui/format";
import { Glyph, Icon } from "./glyphs";

// The agent feed ("What the agent is doing"): one card per saved event, on a
// thin timeline, newest at the bottom. 15 types, icons from the parts sheet.

export type StepType =
  | "planning"
  | "safety"
  | "shelters"
  | "volunteers"
  | "assigned"
  | "refused"
  | "backup"
  | "planned"
  | "accepted"
  | "declined"
  | "picked_up"
  | "pickup_blocked"
  | "delivered"
  | "received"
  | "escalated"
  | "error";

export type Step = { key: string; type: StepType; title: string; detail?: string; time: string };

/** Types whose title is 500 weight. */
const STRONG = new Set<StepType>(["assigned", "planned", "accepted", "declined", "pickup_blocked", "delivered", "received"]);

function StepIcon({ step }: { step: Step }) {
  switch (step.type) {
    case "planning":
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="none" stroke="#A1A1A1" strokeWidth="1.8" strokeDasharray="2.6 2.6" />
        </svg>
      );
    case "safety":
      // The same type also says "Outside the safety window".
      return step.title.startsWith("Outside") ? (
        <Glyph name="stopped" />
      ) : (
        <Icon name="shield" size={14} color="#E5A54B" />
      );
    case "shelters":
      return <Icon name="house" size={14} color="#A1A1A1" />;
    case "volunteers":
      return <Icon name="car" size={14} color="#A1A1A1" />;
    case "assigned":
      return <Glyph name="accepted" />;
    case "refused":
      return <Glyph name="declined" />;
    case "backup":
      return <Icon name="info" size={14} color="#A1A1A1" />;
    case "planned":
    case "accepted":
    case "delivered":
    case "received":
      return <Glyph name="received" />;
    case "declined":
      return <Icon name="alert" size={14} color="#E5A54B" />;
    case "picked_up":
      return <Glyph name="progress" />;
    case "pickup_blocked":
    case "escalated":
    case "error":
      return <Glyph name="stopped" />;
  }
}

export function WaitingRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1" role="status">
      <div className="flex size-6 flex-none items-center justify-center gap-[3px]" aria-hidden="true">
        <span className="size-1 rounded-full bg-text-200 [animation:dot-pulse_1.2s_infinite]" />
        <span className="size-1 rounded-full bg-text-200 opacity-60 [animation:dot-pulse_1.2s_0.2s_infinite]" />
        <span className="size-1 rounded-full bg-text-200 opacity-30 [animation:dot-pulse_1.2s_0.4s_infinite]" />
      </div>
      <span className="text-[13px] text-text-200">{children}</span>
    </div>
  );
}

export function StepCard({ step, line }: { step: Step; line: boolean }) {
  const key = step.type === "declined";
  return (
    <li
      className={cn(
        "enter-up relative flex gap-3",
        key ? "mx-[-10px] my-0.5 rounded-md bg-bg-200 p-2.5 shadow-warn" : "pt-1.5 pb-2.5",
      )}
    >
      <div className="relative z-[1] grid size-6 flex-none place-items-center rounded-full bg-bg-100 shadow-[0_0_0_1px_var(--line-200)]">
        <StepIcon step={step} />
      </div>
      {line && !key && <div className="absolute top-[26px] -bottom-1.5 left-[11px] w-px bg-line-100" aria-hidden="true" />}
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex gap-2">
          <div
            className={cn(
              "flex-1 text-[14px]",
              STRONG.has(step.type) && "font-medium",
              step.type === "refused" ? "text-text-200" : "text-text-100",
            )}
          >
            {step.title}
          </div>
          <span className="font-mono text-[12px] text-text-300">{hhmm(step.time)}</span>
        </div>
        {step.detail && <div className="mt-0.5 text-[13px] leading-[19px] text-text-200">{step.detail}</div>}
      </div>
    </li>
  );
}

export function StepFeed({ steps, waiting }: { steps: Step[]; waiting?: string | null }) {
  return (
    <div className="rounded-lg bg-bg-100 px-4 py-3.5 shadow-[0_0_0_1px_var(--line-200)] lg:px-5">
      <ol aria-live="polite" aria-label="Agent steps">
        {steps.map((step, i) => (
          <StepCard key={step.key} step={step} line={i < steps.length - 1 || Boolean(waiting)} />
        ))}
      </ol>
      {waiting && <WaitingRow>{waiting}</WaitingRow>}
    </div>
  );
}
