"use client";

import { useState, type ReactNode } from "react";
import { AppButton } from "@/components/ui/app-button";
import { ToastView, useToast } from "@/components/ui/app-toast";
import { Bone } from "@/components/ui/bone";
import { DemoBadge } from "@/components/ui/form-parts";
import { Glyph, Icon, type GlyphName } from "@/components/ui/glyphs";
import { Notice } from "@/components/ui/notice";
import { NetworkState, NotFoundState, TooManyState } from "@/components/ui/state-screen";
import { TopBar } from "@/components/ui/top-bar";
import { usePoll, useServerNow } from "@/hooks/use-poll";
import { MAX_SERVINGS } from "@/lib/domain/config";
import { checkNeed, checkReceived } from "@/lib/domain/shelter";
import type { AssignmentStatus, Vehicle } from "@/lib/domain/types";
import { hhmm, itemsLabel, minutesUntil } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

// UI-HANDOFF.md: /s/[token]. Desktop: centred 1120 px, meals needed on the
// left (400 px), food on the way on the right. Phone: one column, food on the
// way first.

type Trip = {
  assignmentId: string;
  status: AssignmentStatus;
  servings: number;
  etaDelivery: string;
  deliveredAt: string | null;
  receivedAt: string | null;
  servingsReceived: number | null;
  volunteer: { name: string; vehicle: Vehicle; isDemoData: boolean } | null;
  food: { items: string[]; isVeg: boolean; pickupName: string; isDemoData: boolean } | null;
};

type ShelterData = {
  now: string;
  shelter: {
    name: string;
    area: string;
    mealsNeeded: number;
    mealsReserved: number;
    acceptsUntil: string;
    vegOnly: boolean;
    isPinApproximate: boolean;
    isDemoData: boolean;
  };
  receivedTonight: number;
  onTheWay: number;
  trips: Trip[];
};

/** A received trip stays at the top this long, then moves to "Received earlier tonight". */
const KEEP_RECEIVED_MINUTES = 15;

const ORDER: AssignmentStatus[] = ["DELIVERED", "PICKED_UP", "ACCEPTED", "OFFERED", "RECEIVED"];

const CARD_STATUS: Partial<Record<AssignmentStatus, { glyph: GlyphName; label: string }>> = {
  OFFERED: { glyph: "waiting", label: "Waiting for a volunteer to reply" },
  ACCEPTED: { glyph: "accepted", label: "Accepted · heading to pickup" },
  PICKED_UP: { glyph: "progress", label: "Food picked up · on the way" },
  DELIVERED: { glyph: "done", label: "Delivered · please confirm" },
  RECEIVED: { glyph: "received", label: "Received by shelter" },
};

/** embed: panel C of the /demo control room (compact, no top bar). */
export function ShelterView({ token, embed = false }: { token: string; embed?: boolean }) {
  const url = `/api/shelters/${encodeURIComponent(token)}`;
  const { state, refresh, offset } = usePoll<ShelterData>(url);
  const now = useServerNow(offset);
  const { toast, show } = useToast();
  const [problem, setProblem] = useState<string | null>(null);

  /** Returns true when the server took it. */
  async function post(body: object): Promise<boolean> {
    setProblem(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (response.ok) {
        if (result.message) show(result.message);
        return true;
      }
      if (response.status === 429) show("Too many requests. Please try again in a while.", "stop");
      else setProblem(result.error ?? "That is not possible now.");
      return false;
    } catch {
      show("Could not save. Please try again.", "stop");
      return false;
    } finally {
      await refresh();
    }
  }

  const bar = (time?: string) => (embed ? null : <TopBar time={time} label="Shelter staff" />);

  if (state.kind === "notFound")
    return (
      <Page>
        {bar()}
        <NotFoundState />
      </Page>
    );
  if (state.kind === "tooMany")
    return (
      <Page>
        {bar()}
        <TooManyState onRetry={refresh} />
      </Page>
    );
  if (state.kind === "offline")
    return (
      <Page>
        {bar()}
        <NetworkState onRetry={refresh} />
      </Page>
    );

  if (state.kind === "loading")
    return (
      <Page>
        {bar()}
        <Loading />
      </Page>
    );

  const data = state.data;
  const { shelter } = data;
  const fresh = (t: Trip) =>
    t.status !== "RECEIVED" || !t.receivedAt || -minutesUntil(t.receivedAt, now) < KEEP_RECEIVED_MINUTES;
  const current = data.trips
    .filter(fresh)
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.etaDelivery.localeCompare(b.etaDelivery));
  const earlier = data.trips
    .filter((t) => !fresh(t))
    .sort((a, b) => (b.receivedAt ?? "").localeCompare(a.receivedAt ?? ""));

  const need = (
    <NeedCard
      key={`${shelter.mealsNeeded}-${shelter.mealsReserved}`}
      shelter={shelter}
      onSave={(mealsNeeded) => post({ action: "set_need", mealsNeeded })}
    />
  );
  const totals = <Totals received={data.receivedTonight} onTheWay={data.onTheWay} />;
  const tripList = (
    <>
      <SectionTitle title="Food on the way" note={embed ? undefined : "Updates by itself"} />
      {current.length === 0 ? (
        <EmptyCard embed={embed} />
      ) : (
        current.map((trip) => (
          <TripCard
            key={trip.assignmentId}
            trip={trip}
            now={now}
            onConfirm={(servings) => post({ action: "received", assignmentId: trip.assignmentId, servings })}
          />
        ))
      )}
      {earlier.length > 0 && (
        <>
          <SectionTitle title="Received earlier tonight" />
          {earlier.map((trip) => (
            <EarlierRow key={trip.assignmentId} trip={trip} />
          ))}
        </>
      )}
    </>
  );

  if (embed)
    return (
      <Page>
        <main className="flex flex-col gap-3 p-3.5">
          <div className="flex flex-wrap gap-1.5">
            {shelter.isDemoData && <Tag>Demo data</Tag>}
            {shelter.isPinApproximate && <Tag>Approximate location</Tag>}
          </div>
          <CompactStats shelter={shelter} />
          {problem && (
            <Notice tone="warn" title="Not saved">
              {problem}
            </Notice>
          )}
          {tripList}
        </main>
        <ToastView toast={toast} />
      </Page>
    );

  return (
    <Page>
      {bar(hhmm(now.toISOString()))}
      <main className="flex flex-col gap-4 px-5 pt-5 pb-8 lg:mx-auto lg:w-full lg:max-w-[1120px] lg:gap-8 lg:px-0 lg:pt-10">
        <Header shelter={shelter} />
        {problem && (
          <Notice tone="warn" title="Not saved">
            {problem}
          </Notice>
        )}
        {/* Phone: food on the way first. Desktop: meals needed on the left. */}
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-x-10">
          <div className="order-2 flex flex-col gap-4 lg:order-none lg:col-start-1 lg:row-start-1">
            {need}
            {totals}
          </div>
          <div className="order-1 flex min-w-0 flex-col gap-3 lg:order-none lg:col-start-2 lg:row-start-1">
            {tripList}
          </div>
        </div>
      </main>
      <ToastView toast={toast} />
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh flex-col">{children}</div>;
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center rounded-sm px-1.5 text-[11px] font-medium text-text-200 shadow-group">
      {children}
    </span>
  );
}

function Header({ shelter }: { shelter: ShelterData["shelter"] }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="text-[13px] text-text-300">Night shelter · {shelter.area}, Chandigarh</div>
      <h1 className="m-0 text-[24px] leading-[30px] font-medium tracking-[-0.03em] lg:text-[28px] lg:leading-[34px]">
        {shelter.name}
      </h1>
      <div className="flex flex-wrap gap-1.5">
        {shelter.isDemoData && <Tag>Demo data</Tag>}
        {shelter.isPinApproximate && <Tag>Approximate location</Tag>}
        {shelter.isDemoData && <Tag>Based on 2025 reported locations, not live data</Tag>}
      </div>
    </div>
  );
}

function SectionTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex items-center text-[13px] font-medium">
      <h2 className="m-0 text-[13px] font-medium">{title}</h2>
      <div className="flex-1" />
      {note && <span className="text-[12px] font-normal text-text-300">{note}</span>}
    </div>
  );
}

/** − / + stepper. It cannot go below the meals already promised. */
function NeedCard({
  shelter,
  onSave,
}: {
  shelter: ShelterData["shelter"];
  onSave: (mealsNeeded: number) => Promise<boolean>;
}) {
  // Remounted (by key) whenever the saved numbers change, so this starts fresh.
  const [text, setText] = useState(String(shelter.mealsNeeded));
  const [saving, setSaving] = useState(false);
  const value = Number(text);
  const valid = text !== "" && checkNeed(value, shelter.mealsReserved).ok;
  const dirty = text !== String(shelter.mealsNeeded);
  const step = (by: number) => {
    const base = Number.isFinite(value) ? value : shelter.mealsNeeded;
    setText(String(Math.min(MAX_SERVINGS, Math.max(shelter.mealsReserved, base + by))));
  };
  const save = async () => {
    if (!dirty || !valid || saving) return;
    setSaving(true);
    const ok = await onSave(value);
    // On success the card remounts with the new numbers.
    if (!ok) setSaving(false);
  };

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-bg-100 p-5 shadow-[0_0_0_1px_var(--line-200)]">
      <label htmlFor="meals-needed" className="text-[13px] font-medium">
        Meals needed tonight
      </label>
      <div className="flex items-center gap-3">
        <StepButton label="One less" onClick={() => step(-1)} disabled={value <= shelter.mealsReserved}>
          −
        </StepButton>
        <input
          id="meals-needed"
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 4))}
          onKeyDown={(e) => e.key === "Enter" && save()}
          aria-invalid={!valid || undefined}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-center font-mono text-[40px] leading-[44px] font-medium tracking-[-0.03em] outline-none",
            !valid && "text-red",
          )}
        />
        <StepButton label="One more" onClick={() => step(1)} disabled={value >= MAX_SERVINGS}>
          +
        </StepButton>
      </div>
      <div className="flex items-center gap-2 text-[13px] text-text-200">
        <Glyph name="accepted" />
        Already promised: <span className="font-mono text-[14px] text-text-100">{shelter.mealsReserved}</span>
        <span className="text-text-300">· can&apos;t go below this</span>
      </div>
      <AppButton full disabled={!valid && dirty} loading={saving && "Saving…"} onClick={save} aria-disabled={!dirty || undefined}>
        {dirty ? "Save" : "Saved"}
      </AppButton>
      <div className="h-px bg-line-100" />
      <div className="flex items-center gap-2 text-[14px]">
        <Icon name="clock" size={16} color="#A1A1A1" />
        Accepting food until <span className="font-mono">{hhmm(shelter.acceptsUntil)}</span>
        <div className="flex-1" />
        {shelter.vegOnly && <Tag>Veg only</Tag>}
      </div>
    </section>
  );
}

function StepButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-10 flex-none cursor-pointer place-items-center rounded-md bg-bg-100 text-[20px] text-text-100 shadow-ring hover:bg-bg-200 disabled:cursor-not-allowed disabled:text-text-300"
    >
      {children}
    </button>
  );
}

function CompactStats({ shelter }: { shelter: ShelterData["shelter"] }) {
  const cell = (value: ReactNode, label: string) => (
    <div className="flex-1 px-3 py-2.5">
      <div className="font-mono text-[20px] font-medium">{value}</div>
      <div className="mt-0.5 text-[11px] text-text-300">{label}</div>
    </div>
  );
  return (
    <div className="flex rounded-md bg-bg-000 shadow-group">
      {cell(shelter.mealsNeeded, "meals needed")}
      <div className="w-px bg-line-100" />
      {cell(shelter.mealsReserved, "promised")}
      <div className="w-px bg-line-100" />
      {cell(hhmm(shelter.acceptsUntil), "accepting until")}
    </div>
  );
}

function Totals({ received, onTheWay }: { received: number; onTheWay: number }) {
  const cell = (n: number, label: string) => (
    <div className="flex-1 px-3.5 py-3">
      <div className="font-mono text-[24px] leading-7 font-medium tracking-[-0.03em]">{n}</div>
      <div className="mt-1 text-[12px] text-text-300">{label}</div>
    </div>
  );
  return (
    <div className="flex rounded-md bg-bg-000 shadow-group">
      {cell(received, "meals received tonight")}
      <div className="w-px bg-line-100" />
      {cell(onTheWay, "meals on the way")}
    </div>
  );
}

function EmptyCard({ embed }: { embed?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg bg-bg-000 px-4 py-7 text-center shadow-group">
      <Icon name="house" size={20} color="#8F8F8F" />
      <div className="mt-1 text-[14px] font-medium">No food on the way right now.</div>
      <div className="max-w-[320px] text-[13px] text-text-200">
        When a volunteer is bringing food here, it shows up on this page.
        {!embed && " Keep your meals-needed number up to date."}
      </div>
    </div>
  );
}

function TripCard({
  trip,
  now,
  onConfirm,
}: {
  trip: Trip;
  now: Date;
  onConfirm: (servings: number) => Promise<boolean>;
}) {
  const status = CARD_STATUS[trip.status] ?? CARD_STATUS.OFFERED!;
  const name = trip.volunteer?.name ?? "A volunteer";
  const waitingForUs = trip.status === "DELIVERED";
  const minutes = Math.round(minutesUntil(trip.etaDelivery, now));

  return (
    <article
      className={cn(
        "flex flex-col gap-2.5 rounded-lg bg-bg-100 p-4",
        waitingForUs ? "shadow-[0_0_0_1px_var(--text-100)]" : "shadow-[0_0_0_1px_var(--line-200)]",
      )}
    >
      <div className="flex items-center gap-2 text-[13px]">
        <Glyph name={status.glyph} />
        <span>{status.label}</span>
        <div className="flex-1" />
        {trip.volunteer && (
          <span className="flex items-center gap-1.5 text-text-200">
            <Icon name={trip.volunteer.vehicle === "scooter" ? "scooter" : "car"} size={15} color="#A1A1A1" />
            {trip.volunteer.name}
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-2.5">
        <span className="font-mono text-[32px] leading-[34px] font-medium tracking-[-0.03em]">{trip.servings}</span>
        <span className="text-[14px] text-text-200">
          plates
          {trip.food && ` · ${itemsLabel(trip.food.items)} · ${trip.food.isVeg ? "Veg" : "Non-veg"}`}
        </span>
      </div>
      {trip.food && (
        <div className="text-[13px] text-text-200">
          From {trip.food.pickupName} {trip.food.isDemoData && <DemoBadge />}
        </div>
      )}

      {trip.status === "RECEIVED" ? (
        <div className="flex items-center gap-2 text-[14px] text-green">
          <Glyph name="received" />
          Received {trip.servingsReceived ?? trip.servings} plates at{" "}
          <span className="font-mono">{hhmm(trip.receivedAt)}</span>
        </div>
      ) : waitingForUs ? (
        <ConfirmReceived trip={trip} name={name} onConfirm={onConfirm} />
      ) : (
        <div className="flex items-center gap-2 text-[14px]">
          Estimated arrival <span className="font-mono">{hhmm(trip.etaDelivery)}</span>
          <div className="flex-1" />
          <span className="text-[12px] text-text-300">
            {minutes > 0 ? `about ${minutes} min` : "any minute now"}
          </span>
        </div>
      )}
    </article>
  );
}

function ConfirmReceived({
  trip,
  name,
  onConfirm,
}: {
  trip: Trip;
  name: string;
  onConfirm: (servings: number) => Promise<boolean>;
}) {
  const [text, setText] = useState(String(trip.servings));
  const [saving, setSaving] = useState(false);
  const value = Number(text);
  const check = text === "" ? { ok: false as const, reason: "Enter the number of plates" } : checkReceived(value, trip.servings);
  const id = `received-${trip.assignmentId}`;
  const confirm = async () => {
    if (!check.ok || saving) return;
    setSaving(true);
    const ok = await onConfirm(value);
    if (!ok) setSaving(false);
  };

  return (
    <>
      <div className="h-px bg-line-100" />
      <div className="text-[14px]">
        {name} marked this delivered at <span className="font-mono">{hhmm(trip.deliveredAt)}</span>. Count the
        plates, then confirm.
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-[13px] font-medium">
          Plates received
        </label>
        <div
          className={cn(
            "flex h-10 items-center gap-2 rounded-md bg-bg-100 px-3 focus-within:shadow-[inset_0_0_0_1px_var(--text-100)]",
            check.ok ? "shadow-[inset_0_0_0_1px_var(--line-control)]" : "shadow-[inset_0_0_0_1px_var(--red)]",
          )}
        >
          <input
            id={id}
            inputMode="numeric"
            value={text}
            onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 4))}
            onKeyDown={(e) => e.key === "Enter" && confirm()}
            aria-invalid={!check.ok || undefined}
            aria-describedby={`${id}-hint`}
            className="min-w-0 flex-1 bg-transparent font-mono text-[14px] outline-none"
          />
          <span className="text-[12px] text-text-300">of {trip.servings} sent</span>
        </div>
        <div id={`${id}-hint`} className={cn("text-[12px]", check.ok ? "text-text-300" : "text-red")}>
          {check.ok ? "Enter fewer if some were missing or spoiled." : check.reason}
        </div>
      </div>
      <AppButton kind="primary" size={48} full disabled={!check.ok} loading={saving && "Saving…"} onClick={confirm}>
        Confirm received
      </AppButton>
    </>
  );
}

function EarlierRow({ trip }: { trip: Trip }) {
  return (
    <div className="flex items-center gap-2.5 rounded-md bg-bg-000 px-3.5 py-3 text-[13px] text-text-200 shadow-group">
      <Glyph name="received" />
      <span>
        {trip.servingsReceived ?? trip.servings} plates from {trip.food?.pickupName ?? "a venue"}
      </span>
      <div className="flex-1" />
      <span>
        received <span className="font-mono text-[14px]">{hhmm(trip.receivedAt)}</span>
      </span>
    </div>
  );
}

/** StateLoadingShelterPhone. */
function Loading() {
  const row = (i: number) => (
    <div key={i} className="flex flex-col gap-2 p-3.5">
      <Bone w="30%" h={10} />
      <Bone w="70%" h={14} />
      <Bone w="45%" h={10} />
    </div>
  );
  return (
    <div className="flex flex-col gap-3.5 p-5 lg:mx-auto lg:w-full lg:max-w-[1120px] lg:px-0 lg:pt-10" aria-busy="true">
      <Bone w="50%" h={12} />
      <Bone w="80%" h={26} />
      <div className="flex gap-1.5">
        <Bone w={70} h={20} />
        <Bone w={120} h={20} />
      </div>
      <div className="h-2" />
      <Bone w="30%" h={12} />
      <div className="flex flex-col gap-2.5 rounded-lg bg-bg-000 p-4 shadow-group">
        <Bone w="50%" h={12} />
        <Bone w="40%" h={32} r={6} />
        <Bone w="70%" h={12} />
      </div>
      <div className="rounded-md bg-bg-000 shadow-group">
        {row(0)}
        <div className="h-px bg-line-100" />
        {row(1)}
      </div>
    </div>
  );
}
