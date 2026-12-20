"use client";

import { useState } from "react";
import { LiveMap, type MapPin, type MapRoute } from "@/components/map/live-map";
import { AppButton } from "@/components/ui/app-button";
import { Bone } from "@/components/ui/bone";
import { Glyph, Icon } from "@/components/ui/glyphs";
import { Notice } from "@/components/ui/notice";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Time } from "@/components/ui/rows";
import { NetworkState, NotFoundState, TooManyState } from "@/components/ui/state-screen";
import { DONATION_STATUS } from "@/components/ui/status-chip";
import { StepFeed, type Step } from "@/components/ui/step-feed";
import { Stepper } from "@/components/ui/stepper";
import { TripCard, type TripCardData } from "@/components/ui/trip-card";
import { useDesktop } from "@/hooks/use-desktop";
import { usePoll, useServerNow } from "@/hooks/use-poll";
import type { AppEvent } from "@/lib/db/events";
import { deliverBy } from "@/lib/domain/safety";
import type { Assignment, AssignmentStatus, Donation, Vehicle } from "@/lib/domain/types";
import { hhmm, hoursMinutesLong, itemsLabel } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

type PlanData = {
  now: string;
  isDemoTime: boolean;
  donation: Donation;
  assignments: (Omit<Assignment, "token"> & { token?: string })[];
  shelters: { shelterId: string; name: string; area: string; lat: number; lng: number; isPinApproximate: boolean }[];
  volunteers: { volunteerId: string; name: string; vehicle: Vehicle; lat: number; lng: number }[];
  events: AppEvent[];
};

const ON_BOARD: AssignmentStatus[] = ["ACCEPTED", "PICKED_UP", "DELIVERED", "RECEIVED"];
const ORDER: AssignmentStatus[] = ["OFFERED", "ACCEPTED", "PICKED_UP", "DELIVERED", "RECEIVED", "TIMED_OUT", "DECLINED"];
const PHONE_STEPS = 4;

/** "Sector 17, Chandigarh" → "Sector 17". */
const areaOf = (address: string) => address.split(",")[0].trim();

const names = (list: string[]) =>
  list.length <= 1 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;

export function PlanView({
  id,
  styleUrl,
  demo,
  runError,
  onRetry,
  onReportMore,
}: {
  id: string;
  styleUrl: string | null;
  demo: boolean;
  runError: string | null;
  onRetry: () => void;
  onReportMore: () => void;
}) {
  const { state, refresh, offset } = usePoll<PlanData>(`/api/donations/${encodeURIComponent(id)}`);
  const now = useServerNow(offset);
  const desktop = useDesktop();
  const [allSteps, setAllSteps] = useState(false);

  if (state.kind === "notFound") return <NotFoundState />;
  if (state.kind === "tooMany") return <TooManyState onRetry={refresh} />;
  if (state.kind === "offline") return <NetworkState onRetry={refresh} />;

  const header = (
    <div className="flex items-center gap-4">
      <Stepper current={3} />
      <div className="flex-1" />
      <AppButton size={32} className="hidden lg:inline-flex" onClick={onReportMore}>
        Report more food
      </AppButton>
    </div>
  );

  if (state.kind === "loading") {
    return (
      <main className="mx-auto flex w-full max-w-[1168px] flex-col gap-5 px-5 pt-6 pb-10 lg:px-6 lg:pt-10" aria-busy="true">
        {header}
        <Bone h={64} r={8} />
        <Bone h={24} />
        <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
          <Bone h={420} r={8} className="lg:w-[452px]" />
          <Bone h={420} r={8} className="flex-1" />
        </div>
      </main>
    );
  }

  const { donation, assignments, shelters, volunteers, events } = state.data;
  const shelterOf = (shelterId: string) => shelters.find((s) => s.shelterId === shelterId);
  const volunteerOf = (volunteerId: string) => volunteers.find((v) => v.volunteerId === volunteerId);
  const from = areaOf(donation.pickupAddress);

  const trips = [...assignments].sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.etaPickup.localeCompare(a.etaPickup),
  );
  const accepted = assignments.filter((a) => ON_BOARD.includes(a.status));
  const acceptedPlates = accepted.reduce((sum, a) => sum + a.servings, 0);
  const offered = assignments.filter((a) => a.status === "OFFERED");
  const offeredNames = offered.map((a) => volunteerOf(a.volunteerId)?.name ?? "a volunteer");
  const declined = assignments.filter((a) => a.status === "DECLINED").length;
  const noReply = assignments.filter((a) => a.status === "TIMED_OUT").length;
  const allPlaced = acceptedPlates >= donation.servings;

  const lastAccepted = [...accepted]
    .filter((a) => a.acceptedAt)
    .sort((a, b) => (b.acceptedAt ?? "").localeCompare(a.acceptedAt ?? ""))[0];
  const progressNote = offered.length
    ? `${offered.reduce((s, a) => s + a.servings, 0)} waiting for ${names(offeredNames)}'s ${offered.length > 1 ? "replies" : "reply"}`
    : allPlaced && lastAccepted
      ? `${volunteerOf(lastAccepted.volunteerId)?.name ?? "A volunteer"} accepted at ${hhmm(lastAccepted.acceptedAt)}`
      : undefined;

  const steps: Step[] = [...events]
    .sort((a, b) => a.eventKey.localeCompare(b.eventKey))
    .map((e) => ({ key: e.eventKey, type: e.type, title: e.title, detail: e.detail, time: e.time }));
  const waiting =
    donation.status === "PLANNING" || donation.status === "CONFIRMED"
      ? "The agent is planning"
      : offered.length && donation.status === "DISPATCHED"
        ? `Waiting for ${names(offeredNames)} to reply`
        : null;

  const limit = deliverBy(new Date(donation.safeUntil));
  const left = (limit.getTime() - now.getTime()) / 60_000;
  // DISPATCHED covers everything from "offers sent" to "food on the road", so
  // the label follows the trips rather than the donation's status alone.
  const moving = assignments.some((a) => a.status === "PICKED_UP" || a.status === "DELIVERED");
  const statusInfo =
    donation.status !== "DISPATCHED"
      ? DONATION_STATUS[donation.status]
      : moving
        ? { glyph: "progress" as const, label: "Food on the way" }
        : allPlaced
          ? { glyph: "received" as const, label: "All plates placed" }
          : DONATION_STATUS.DISPATCHED;

  // A short line for the green banner once every plate has a volunteer.
  const doneLine = trips
    .filter((a) => ON_BOARD.includes(a.status))
    .map((a) => {
      const who = volunteerOf(a.volunteerId)?.name ?? "A volunteer";
      const where = shelterOf(a.shelterId)?.area ?? "the shelter";
      if (a.status === "RECEIVED") return `${where} confirmed ${a.servingsReceived ?? a.servings} plates.`;
      if (a.status === "DELIVERED") return `${who} has delivered ${a.servings} plates.`;
      if (a.status === "PICKED_UP") return `${who} has picked up ${a.servings} plates.`;
      return `${who} is heading to the pickup.`;
    })
    .join(" ");
  const lastProblem = [...steps].reverse().find((s) => ["escalated", "error", "safety"].includes(s.type));

  const cards: TripCardData[] = trips.map((a) => {
    const v = volunteerOf(a.volunteerId);
    return {
      status: a.status,
      volunteerName: v?.name ?? "Volunteer",
      vehicle: v?.vehicle ?? "car",
      servings: a.servings,
      from,
      to: shelterOf(a.shelterId)?.area ?? "Shelter",
      etaPickup: a.etaPickup,
      etaDelivery: a.etaDelivery,
      reason: a.reason,
      href: demo && a.token ? `/v/${a.token}` : undefined,
    };
  });

  const tripsNote = [
    desktop ? `${assignments.length} trip${assignments.length === 1 ? "" : "s"}` : null,
    declined ? `${declined} declined` : null,
    noReply ? `${noReply} no reply` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const done = donation.status === "COMPLETED";
  const countdown = done ? (
    <span className="text-text-200">done</span>
  ) :
    left <= 0 ? (
      <span className="text-red">Safety window ended</span>
    ) : (
      <span className="text-marigold">{hoursMinutesLong(left)}{desktop ? " left" : ""}</span>
    );
  const countdownIcon = done ? (
    <Icon name="shield" size={16} color="#A1A1A1" />
  ) :
    left <= 0 ? (
      <Icon name="alert" size={16} color="#FF6166" />
    ) : left < 30 ? (
      <Icon name="alert" size={16} color="#E5A54B" />
    ) : (
      <Icon name="shield" size={16} color="#E5A54B" />
    );

  const map = (
    <PlanMap data={state.data} styleUrl={styleUrl} className={cn("rounded-lg", desktop ? "h-[220px]" : "h-[200px]")} />
  );
  const feedSteps = desktop || allSteps ? steps : steps.slice(-PHONE_STEPS);

  return (
    <main className="mx-auto flex w-full max-w-[1168px] flex-col gap-5 px-5 pt-6 pb-10 lg:px-6 lg:pt-10">
      {header}

      {runError && (
        <Notice tone="warn" title="The plan has not started" action={{ label: "Try again", onClick: onRetry }} role="alert">
          {runError}
        </Notice>
      )}
      {donation.status === "COMPLETED" ? (
        <Notice tone="ok" title={`All ${donation.servings} plates delivered and received.`} role="status">
          {trips
            .filter((a) => a.status === "RECEIVED")
            .map((a) => `${shelterOf(a.shelterId)?.area ?? "A shelter"} confirmed ${a.servingsReceived ?? a.servings}`)
            .join(" · ")}
          .
        </Notice>
      ) : allPlaced && donation.status !== "NEEDS_HUMAN" && donation.status !== "EXPIRED" && (
        <Notice tone="ok" title="All plates have a volunteer and a shelter." role="status">
          {doneLine}
        </Notice>
      )}
      {(donation.status === "NEEDS_HUMAN" || donation.status === "EXPIRED") && (
        <Notice tone="stop" title={DONATION_STATUS[donation.status].label} role="alert">
          {lastProblem?.detail ?? "A coordinator will call you."}
        </Notice>
      )}

      {/* Summary: one bar on desktop, a card on phone. */}
      {desktop ? (
        <div className="flex items-center rounded-lg bg-bg-000 py-3.5 pr-1 pl-5 shadow-group">
          <div className="flex items-center gap-2 pr-5 text-[14px] font-medium">
            <Glyph name={statusInfo.glyph} />
            {statusInfo.label}
          </div>
          <SummaryCell label="Food">
            {itemsLabel(donation.items)} · {donation.isVeg ? "Veg" : "Non-veg"}
          </SummaryCell>
          <SummaryCell label="Plates">
            <Time className="text-text-100">{donation.servings}</Time>
          </SummaryCell>
          <SummaryCell label="Pickup">{donation.pickupName}</SummaryCell>
          <div className="flex-1" />
          <div className="flex items-center gap-2.5 border-l border-line-100 px-4">
            {countdownIcon}
            <div>
              <div className="text-[12px] text-text-300">
                {done ? "Reached shelters before" : "Must reach a shelter by"} <Time className="text-text-300">{hhmm(limit.toISOString())}</Time>
              </div>
              <div className="font-mono text-[16px]">{countdown}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 rounded-lg bg-bg-000 px-4 py-3.5 shadow-group">
          <div className="flex items-center gap-2 text-[13px]">
            <Glyph name={statusInfo.glyph} />
            {statusInfo.label}
            <div className="flex-1" />
            <span className="text-text-300">Demo data</span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-[32px] leading-[34px] font-medium tracking-[-0.03em]">{donation.servings}</span>
            <span className="text-[14px] text-text-200">
              plates · {itemsLabel(donation.items)} · {donation.isVeg ? "Veg" : "Non-veg"}
            </span>
          </div>
          <div className="text-[13px] text-text-200">{donation.pickupName}</div>
          <div className="h-px bg-line-100" />
          <div className="flex items-center gap-2 text-[13px]">
            {countdownIcon}
            <span>
              {done ? "Reached shelters before" : "Must reach a shelter by"} <Time className="text-text-100">{hhmm(limit.toISOString())}</Time>
            </span>
            <div className="flex-1" />
            <span className="font-mono">{countdown}</span>
          </div>
        </div>
      )}

      <ProgressBar done={Math.min(acceptedPlates, donation.servings)} total={donation.servings} right={progressNote} />

      {desktop ? (
        <div className="flex items-start gap-8">
          <section className="flex w-[452px] flex-none flex-col gap-3" aria-label="What the agent is doing">
            <FeedHeader right="Live" />
            <StepFeed steps={feedSteps} waiting={waiting} />
          </section>
          <section className="flex min-w-0 flex-1 flex-col gap-3" aria-label="Trips">
            <SectionHeader title="Trips" right={tripsNote} />
            {map}
            <div className="grid grid-cols-2 gap-3">
              {cards.map((trip, i) => (
                <TripCard key={trips[i].assignmentId} trip={trip} />
              ))}
            </div>
          </section>
        </div>
      ) : (
        <>
          <section className="flex flex-col gap-3" aria-label="Trips">
            <SectionHeader title="Trips" right={tripsNote} />
            {cards.map((trip, i) => (
              <TripCard key={trips[i].assignmentId} trip={trip} />
            ))}
          </section>
          <section className="flex flex-col gap-3" aria-label="What the agent is doing">
            <FeedHeader right="Live" />
            <StepFeed steps={feedSteps} waiting={waiting} />
            {steps.length > PHONE_STEPS && (
              <button
                type="button"
                onClick={() => setAllSteps((v) => !v)}
                className="-mt-1.5 cursor-pointer text-center text-[13px] text-text-200 underline underline-offset-2"
              >
                {allSteps ? "Show the last 4 steps" : `Show all ${steps.length} steps`}
              </button>
            )}
          </section>
          {map}
        </>
      )}
    </main>
  );
}

function SummaryCell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-l border-line-100 px-5">
      <div className="text-[12px] text-text-300">{label}</div>
      <div className="mt-0.5 text-[14px]">{children}</div>
    </div>
  );
}

function SectionHeader({ title, right }: { title: string; right?: string }) {
  return (
    <div className="flex items-center text-[13px] font-medium">
      <h2 className="text-[13px] font-medium">{title}</h2>
      <div className="flex-1" />
      {right && <span className="text-[12px] font-normal text-text-300">{right}</span>}
    </div>
  );
}

const FeedHeader = ({ right }: { right: string }) => <SectionHeader title="What the agent is doing" right={right} />;

/** Venue, the trips' shelters, and the volunteers still on their way to the pickup. */
function PlanMap({ data, styleUrl, className }: { data: PlanData; styleUrl: string | null; className?: string }) {
  const { donation, assignments, shelters, volunteers } = data;
  const venue = { lng: donation.lng, lat: donation.lat };
  const live = assignments.filter((a) => a.status !== "DECLINED" && a.status !== "TIMED_OUT");
  const pins: MapPin[] = [{ id: "venue", kind: "venue", ...venue, label: donation.pickupName }];
  const routes: MapRoute[] = [];

  for (const s of shelters) {
    if (!live.some((a) => a.shelterId === s.shelterId)) continue;
    const received = live.some((a) => a.shelterId === s.shelterId && a.status === "RECEIVED");
    pins.push({ id: s.shelterId, kind: "shelter", lng: s.lng, lat: s.lat, approx: s.isPinApproximate, received, caption: s.area, label: s.name });
  }
  for (const a of live) {
    const s = shelters.find((x) => x.shelterId === a.shelterId);
    const v = volunteers.find((x) => x.volunteerId === a.volunteerId);
    if (!s) continue;
    // Volunteers' own positions are shown only until they reach the pickup.
    if (v && (a.status === "OFFERED" || a.status === "ACCEPTED")) {
      pins.push({ id: `v-${a.assignmentId}`, kind: "vehicle", lng: v.lng, lat: v.lat, vehicle: v.vehicle, label: v.name });
      routes.push({ id: `${a.assignmentId}-in`, from: v, to: venue, state: a.status === "ACCEPTED" ? "moving" : "planned" });
    }
    routes.push({
      id: a.assignmentId,
      from: venue,
      to: s,
      state:
        a.status === "PICKED_UP" ? "moving" : a.status === "DELIVERED" || a.status === "RECEIVED" ? "delivered" : "planned",
    });
  }

  return (
    <LiveMap
      pins={pins}
      routes={routes}
      styleUrl={styleUrl}
      mini
      attribution="short"
      padding={{ top: 32, right: 110, bottom: 32, left: 40 }}
      className={cn("shadow-[inset_0_0_0_1px_var(--line-200)]", className)}
    />
  );
}
