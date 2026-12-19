import { cn } from "@/lib/utils";

// Describe → Confirm → Plan, at the top of /donate.

const STEPS = ["Describe", "Confirm", "Plan"] as const;

export function Stepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-3" aria-label="Steps">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <li key={label} className="flex items-center gap-3">
            {i > 0 && <span className="h-px w-8 bg-line-200" aria-hidden="true" />}
            <span
              aria-current={on ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 text-[13px] font-medium",
                on ? "text-text-100" : done ? "text-text-200" : "text-text-300",
              )}
            >
              <span
                className={cn(
                  "grid size-5 place-items-center rounded-full text-[11px]",
                  done && "bg-text-100",
                  on && "font-medium shadow-[inset_0_0_0_1.5px_var(--text-100)]",
                  !done && !on && "shadow-[inset_0_0_0_1px_var(--line-control)]",
                )}
              >
                {done ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m6 12.5 4 4 8-9" fill="none" stroke="#0A0A0A" strokeWidth="2.4" strokeLinecap="round" />
                  </svg>
                ) : (
                  n
                )}
              </span>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
