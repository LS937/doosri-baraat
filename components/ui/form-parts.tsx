"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Icon } from "./glyphs";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

// Form parts from the confirm card (design-reference/DonateDesktopConfirm).
// Label above, 40 px control, hint below. "Missing" is a red border plus
// "Please fill this in".

const BOX =
  "flex h-10 items-center gap-2 rounded-md bg-bg-100 px-3 text-[14px] text-text-100 shadow-[inset_0_0_0_1px_var(--line-control)]";
const MISSING = "shadow-[inset_0_0_0_1px_var(--red)]";

export function DemoBadge() {
  return (
    <span className="rounded-[3px] bg-bg-300 px-[5px] py-px text-[11px] font-medium text-text-200">
      Demo data
    </span>
  );
}

export function Field({
  label,
  htmlFor,
  badge,
  hint,
  missing,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  badge?: ReactNode;
  hint?: ReactNode;
  missing?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="flex items-center gap-2 text-[13px] font-medium text-text-100">
        {label}
        {badge}
      </label>
      {children}
      {missing ? (
        <div className="text-[12px] text-red">Please fill this in</div>
      ) : (
        hint && <div className="text-[12px] text-text-300">{hint}</div>
      )}
    </div>
  );
}

export function NumberInput({
  id,
  value,
  onChange,
  min,
  max,
  placeholder,
  missing,
}: {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min: number;
  max: number;
  placeholder?: string;
  missing?: boolean;
}) {
  return (
    <div className={cn(BOX, "font-mono", missing && MISSING)}>
      <input
        id={id}
        inputMode="numeric"
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 5);
          onChange(digits ? Number(digits) : null);
        }}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-300"
        aria-invalid={missing || undefined}
      />
      <span className="font-sans text-[12px] text-text-300">
        {min}–{max}
      </span>
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/**
 * 24-hour "21:00" text box with a clock icon. A click opens a clock (hour and
 * minute columns); a second click closes it to type by hand. Typing closes it too.
 */
export function TimeInput({
  id,
  value,
  onChange,
  missing,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  missing?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [hour, minute] = /^\d{2}:\d{2}$/.test(value) ? value.split(":") : [null, null];
  const pick = (h: string, m: string, close: boolean) => {
    onChange(`${h}:${m}`);
    if (close) setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        nativeButton={false}
        render={<div className={cn(BOX, "cursor-text font-mono", missing && MISSING, open && "shadow-[inset_0_0_0_1px_var(--text-200)]")} />}
      >
        <input
          id={id}
          value={value}
          placeholder="--:--"
          inputMode="numeric"
          maxLength={5}
          autoComplete="off"
          onChange={(e) => {
            setOpen(false);
            const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
            onChange(digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits);
          }}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-300"
          aria-invalid={missing || undefined}
          aria-describedby={`${id}-format`}
        />
        <span id={`${id}-format`} className="sr-only">
          24-hour time, like 21:00. Click the box to pick from a clock, click again to type.
        </span>
        <Icon name="clock" size={16} color={open ? "#EDEDED" : "#8F8F8F"} />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        initialFocus={false}
        finalFocus={false}
        aria-label="Pick a time"
        className="w-[188px] gap-2 rounded-lg bg-bg-100 p-2 text-text-100 shadow-float! ring-0"
      >
        <div className="flex items-center px-1.5 pt-0.5 text-[12px] font-medium text-text-300">
          <span className="flex-1">Hour</span>
          <span className="flex-1">Min</span>
        </div>
        <div className="flex gap-1.5">
          <ClockColumn
            label="Hour"
            values={HOURS}
            selected={hour}
            near="21"
            onPick={(h) => pick(h, minute ?? "00", false)}
          />
          <ClockColumn
            label="Minute"
            values={MINUTES}
            selected={minute}
            near="00"
            onPick={(m) => pick(hour ?? "21", m, true)}
          />
        </div>
        <div className="px-1.5 pb-0.5 text-[11px] leading-4 text-text-300">Click the box again to type</div>
      </PopoverContent>
    </Popover>
  );
}

function ClockColumn({
  label,
  values,
  selected,
  near,
  onPick,
}: {
  label: string;
  values: string[];
  selected: string | null;
  /** Shown in the middle when nothing is chosen yet (night time for hours). */
  near: string;
  onPick: (value: string) => void;
}) {
  // Bring the chosen value into view when the clock opens.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = list.current;
    const target = box?.querySelector<HTMLElement>(`[data-value="${selected ?? near}"]`);
    if (box && target) box.scrollTop = target.offsetTop - box.clientHeight / 2 + target.clientHeight / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the clock opens
  }, []);
  return (
    <div
      ref={list}
      role="listbox"
      aria-label={label}
      className="relative flex h-[200px] flex-1 flex-col gap-0.5 overflow-y-auto rounded-md bg-bg-000 p-1 shadow-group"
    >
      {values.map((v) => {
        const on = v === selected;
        return (
          <button
            key={v}
            type="button"
            role="option"
            aria-selected={on}
            data-value={v}
            onClick={() => onPick(v)}
            className={cn(
              "h-8 flex-none cursor-pointer rounded-sm font-mono text-[14px]",
              on ? "bg-text-100 font-medium text-text-inverse" : "text-text-200 hover:bg-bg-300 hover:text-text-100",
            )}
          >
            {v}
          </button>
        );
      })}
    </div>
  );
}

export function SelectInput({
  id,
  value,
  onChange,
  options,
  placeholder,
  missing,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  missing?: boolean;
}) {
  return (
    <div className={cn(BOX, "relative", missing && MISSING)}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "absolute inset-0 cursor-pointer appearance-none bg-transparent px-3 pr-9 outline-none",
          !value && "text-text-300",
        )}
        aria-invalid={missing || undefined}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-bg-100 text-text-100">
            {o.label}
          </option>
        ))}
      </select>
      <span className="pointer-events-none ml-auto">
        <Icon name="chevronDown" size={16} color="#8F8F8F" />
      </span>
    </div>
  );
}

/** Two-way switch: Veg / Non-veg, No / Yes. `value` null means not chosen yet. */
export function Segmented<T extends string | boolean>({
  label,
  value,
  onChange,
  options,
  missing,
}: {
  label: string;
  value: T | null;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  missing?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "flex rounded-md bg-bg-100 p-1 shadow-[inset_0_0_0_1px_var(--line-control)]",
        missing && MISSING,
      )}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-8 flex-1 cursor-pointer rounded-sm text-[13px] font-medium",
              on ? "bg-bg-300 text-text-100" : "text-text-200 hover:text-text-100",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Food items as chips with ×, and "+ Add item" that turns into a text box. */
export function ItemChips({
  id,
  items,
  onChange,
  missing,
}: {
  id: string;
  items: string[];
  onChange: (items: string[]) => void;
  missing?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const add = () => {
    const item = text.trim().slice(0, 60);
    if (item && items.length < 20 && !items.some((i) => i.toLowerCase() === item.toLowerCase())) {
      onChange([...items, item]);
    }
    setText("");
  };
  return (
    <div
      className={cn(
        "flex min-h-10 flex-wrap items-center gap-1.5 rounded-md bg-bg-100 p-1.5 shadow-[inset_0_0_0_1px_var(--line-control)]",
        missing && MISSING,
      )}
    >
      {items.map((item) => (
        <span key={item} className="inline-flex h-[26px] items-center gap-1.5 rounded-sm bg-bg-300 pr-1.5 pl-2.5 text-[13px]">
          {item}
          <button
            type="button"
            aria-label={`Remove ${item}`}
            onClick={() => onChange(items.filter((i) => i !== item))}
            className="cursor-pointer text-text-300 hover:text-text-100"
          >
            ×
          </button>
        </span>
      ))}
      {adding ? (
        <input
          id={id}
          autoFocus
          value={text}
          maxLength={60}
          placeholder="Item, then Enter"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
            if (e.key === "Escape") setAdding(false);
          }}
          onBlur={() => {
            add();
            setAdding(false);
          }}
          className="h-[26px] min-w-[120px] flex-1 bg-transparent px-1.5 text-[13px] outline-none placeholder:text-text-300"
        />
      ) : (
        <button
          id={id}
          type="button"
          onClick={() => setAdding(true)}
          className="cursor-pointer px-1.5 text-[13px] text-text-300 hover:text-text-100"
        >
          + Add item
        </button>
      )}
    </div>
  );
}

/** Checkbox rows inside one group, with 1 px dividers. */
export function CheckGroup({
  items,
}: {
  items: { id: string; label: string; checked: boolean; onChange: (checked: boolean) => void }[];
}) {
  return (
    <div className="rounded-md bg-bg-000 shadow-group">
      {items.map((item, i) => (
        <div key={item.id}>
          {i > 0 && <div className="h-px bg-line-100" />}
          <label htmlFor={item.id} className="flex cursor-pointer gap-2.5 px-3.5 py-3 text-[14px]">
            <input
              id={item.id}
              type="checkbox"
              checked={item.checked}
              onChange={(e) => item.onChange(e.target.checked)}
              className="peer sr-only"
            />
            <span
              className={cn(
                "mt-px grid size-[18px] flex-none place-items-center rounded-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue",
                item.checked ? "bg-text-100" : "shadow-[inset_0_0_0_1px_var(--line-control)]",
              )}
            >
              {item.checked && (
                <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m6 12.5 4 4 8-9" fill="none" stroke="#0A0A0A" strokeWidth="2.6" strokeLinecap="round" />
                </svg>
              )}
            </span>
            {item.label}
          </label>
        </div>
      ))}
    </div>
  );
}
