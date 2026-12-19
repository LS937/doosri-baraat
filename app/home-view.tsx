"use client";

import { useState, type ReactNode } from "react";
import { boardLayers } from "@/components/map/board-map";
import { LiveMap, MapLegend } from "@/components/map/live-map";
import { LinkButton } from "@/components/ui/app-button";
import { Glyph } from "@/components/ui/glyphs";
import { Notice } from "@/components/ui/notice";
import { TRIP_STATUS } from "@/components/ui/status-chip";
import { PUBLIC_NAV, TopBar } from "@/components/ui/top-bar";
import { useDesktop } from "@/hooks/use-desktop";
import { usePoll, useServerNow } from "@/hooks/use-poll";
import type { Board } from "@/lib/db/board";
import { hhmm, itemsLabel } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

// UI-HANDOFF.md: `/`. Desktop: full-screen map, a 420 px panel at left 24,
// top 80, legend bottom right, a footer line. Phone: map on top, a bottom
// sheet that can be pulled up, and "Donate leftover food" fixed at the bottom.

type Trip = Board["trips"][number];
type BoardShelter = Board["shelters"][number];

const HEADLINE = "Tonight's leftover wedding food, on its way to night shelters.";
const INTRO =
  "An AI coordinator plans each trip, checks the safety window, and finds a volunteer driver. You can watch it happen live.";

const MOVING = ["OFFERED", "ACCEPTED", "PICKED_UP"];
const ARRIVED = ["DELIVERED", "RECEIVED"];

export function HomeView({ styleUrl, demo }: { styleUrl: string | null; demo: boolean }) {
  const { state, refresh, offset } = usePoll<Board>("/api/board");
  const now = useServerNow(offset);
  const desktop = useDesktop();
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const board = state.kind === "ready" ? state.data : null;
  const time = board ? hhmm(now.toISOString()) : undefined;
  const { pins, routes } = board
    ? boardLayers(board, { selected, onShelter: desktop ? (id) => setSelected((s) => (s === id ? null : id)) : undefined })
    : { pins: [], routes: [] };
  const shelter = board?.shelters.find((s) => s.shelterId === selected) ?? null;
  const problem =
    state.kind === "offline" ? "We could not reach the server." : state.kind === "tooMany" ? "Too many requests. Please try again in a while." : null;

  const map = (
    <LiveMap
      pins={pins}
      routes={routes}
      styleUrl={styleUrl}
      compact={!desktop}
      attribution={desktop ? "long" : "short"}
      attributionBottom={desktop ? 14 : 22}
      padding={desktop ? { top: 60, right: 280, bottom: 80, left: 480 } : { top: 24, right: 64, bottom: 60, left: 24 }}
      overlay={
        desktop && shelter && board
          ? { key: shelter.shelterId, lng: shelter.lng, lat: shelter.lat, content: <ShelterPopup board={board} shelter={shelter} onClose={() => setSelected(null)} /> }
          : null
      }
      onMapClick={() => setSelected(null)}
      className="absolute inset-0"
    />
  );
  const loadingMap = !board && !problem && (
    <div className="pointer-events-none absolute top-1/2 left-1/2 translate-x-10 -translate-y-1/2 text-[13px] text-text-300">
      Loading the map…
    </div>
  );

  if (desktop) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden">
        <TopBar time={time} nav={PUBLIC_NAV} current="/">
          <span className="order-last">
            <LinkButton href="/donate" kind="primary" size={32}>
              Donate leftover food
            </LinkButton>
          </span>
        </TopBar>
        <div className="relative flex-1 bg-bg-100">
          {map}
          {loadingMap}
          <section
            aria-label="Tonight"
            className="absolute top-6 left-6 z-10 flex max-h-[calc(100%-96px)] w-[420px] flex-col gap-4 overflow-y-auto rounded-lg bg-bg-100 p-6 shadow-float"
          >
            {board ? (
              <>
                <h1 className="m-0 text-[32px] leading-[38px] font-medium tracking-[-0.03em]">{HEADLINE}</h1>
                <p className="m-0 text-[15px] leading-[22px] text-text-200">{INTRO}</p>
                {problem && <ProblemNotice text={problem} onRetry={refresh} />}
                <Stats board={board} size={28} />
                <ListHeader title="Food on the move" right={board.trips.length > 0 && <>Updated <Mono>{hhmm(board.now)}</Mono></>} />
                <TripList board={board} detailed />
              </>
            ) : problem ? (
              <>
                <h1 className="m-0 text-[32px] leading-[38px] font-medium tracking-[-0.03em]">{HEADLINE}</h1>
                <ProblemNotice text={problem} onRetry={refresh} />
              </>
            ) : (
              <PanelSkeleton />
            )}
          </section>
          <MapLegend compact className="right-6 bottom-12 w-[220px]" />
          <div className="pointer-events-none absolute bottom-3.5 left-6 text-[11px] text-text-300">
            {demo && "Demo data · "}Times are estimates · Shelter pins show approximate areas · Food moves only within the
            4-hour safety window
          </div>
        </div>
      </div>
    );
  }

  const active = board?.trips.filter((t) => MOVING.includes(t.status)).length ?? 0;
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar time={time} />
      <div className={cn("relative flex-none bg-bg-100 transition-[height] duration-300", sheetOpen ? "h-[196px]" : "h-[316px]")}>
        {map}
        {loadingMap}
      </div>
      <section
        aria-label="Tonight"
        className="relative z-10 -mt-4 flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-t-xl bg-bg-100 px-5 pt-2 pb-28 shadow-[0_0_0_1px_rgba(255,255,255,0.14),0_-8px_24px_rgba(0,0,0,0.6)]"
      >
        <button
          type="button"
          onClick={() => setSheetOpen((o) => !o)}
          aria-expanded={sheetOpen}
          aria-label={sheetOpen ? "Show less" : "Show all trips and shelters"}
          className="-mx-5 -mt-2 flex flex-none cursor-pointer justify-center pt-2 pb-1"
        >
          <span className="h-1 w-9 rounded-full bg-bg-300" />
        </button>
        {!board ? (
          problem ? <ProblemNotice text={problem} onRetry={refresh} /> : <PanelSkeleton />
        ) : sheetOpen ? (
          <>
            <ListHeader title="Food on the move · tonight" right={<>Updated <Mono>{hhmm(board.now)}</Mono></>} />
            <TripList board={board} />
            <SheltersList board={board} />
            <div className="text-[11px] leading-4 text-text-300">
              {demo && "Demo data · "}Times are estimates · Shelter pins show approximate areas · Food moves only within
              the 4-hour safety window
            </div>
          </>
        ) : (
          <>
            <h1 className="m-0 text-[24px] leading-[30px] font-medium tracking-[-0.03em]">{HEADLINE}</h1>
            {board.trips.length === 0 && <p className="m-0 text-[15px] leading-[22px] text-text-200">{INTRO}</p>}
            {problem && <ProblemNotice text={problem} onRetry={refresh} />}
            {board.trips.length > 0 && <Stats board={board} size={22} />}
            {board.trips.length > 0 && <ListHeader title="Food on the move" right={`${active} active`} />}
            <TripList board={board} limit={2} onMore={() => setSheetOpen(true)} />
          </>
        )}
      </section>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-linear-to-b from-bg-100/0 to-bg-100 to-28% px-5 pt-3 pb-5">
        <LinkButton href="/donate" kind="primary" size={48} full>
          Donate leftover food
        </LinkButton>
      </div>
    </div>
  );
}

function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[14px]", className)}>{children}</span>;
}

function ProblemNotice({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <Notice tone="warn" title={text} action={{ label: "Retry", onClick: onRetry }} role="alert">
      This page will keep trying by itself.
    </Notice>
  );
}

/** Busy night: delivered / reached / active. Quiet night: on the move / open / on call. */
function Stats({ board, size }: { board: Board; size: 22 | 28 }) {
  const t = board.totals;
  const quiet = board.trips.length === 0;
  const cells: [number, string][] = quiet
    ? [
        [0, "plates on the move"],
        [t.sheltersOpen, t.sheltersOpen === 1 ? "shelter open" : "shelters open"],
        [t.volunteersOnCall, t.volunteersOnCall === 1 ? "volunteer on call" : "volunteers on call"],
      ]
    : [
        [t.mealsDelivered, t.mealsDelivered === 1 ? "plate delivered" : "plates delivered"],
        [t.sheltersReached, t.sheltersReached === 1 ? "shelter reached" : "shelters reached"],
        [t.tripsActive, t.tripsActive === 1 ? "trip active" : "trips active"],
      ];
  return (
    <div className="flex rounded-md bg-bg-000 shadow-group">
      {cells.map(([n, label], i) => (
        <div key={label} className={cn("flex-1 px-3.5 py-3", i > 0 && "border-l border-line-100")}>
          <div
            className={cn(
              "font-mono font-medium tracking-[-0.03em]",
              size === 28 ? "text-[28px] leading-8" : "text-[22px] leading-[26px]",
            )}
          >
            {n}
          </div>
          <div className="mt-1 text-[12px] leading-4 text-text-300">{label}</div>
        </div>
      ))}
    </div>
  );
}

function ListHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="flex items-center text-[12px] font-medium text-text-300">
      <h2 className="m-0 text-[12px] font-medium">{title}</h2>
      <div className="flex-1" />
      {right && <span className="font-normal">{right}</span>}
    </div>
  );
}

/** "Demo Banquet Hall, Sector 17" → "Sector 17 hall". */
function venueShort(name: string) {
  const parts = name.split(",").map((p) => p.trim());
  return parts.length > 1 ? `${parts[parts.length - 1]} hall` : name;
}

function statusLabel(t: Trip) {
  return t.status === "OFFERED" ? "Finding a volunteer" : TRIP_STATUS[t.status].label;
}

/** Moving trips first (soonest arrival), then the ones that already arrived. */
function sortTrips(trips: Trip[]) {
  return [...trips].sort((a, b) => {
    const am = MOVING.includes(a.status) ? 0 : 1;
    const bm = MOVING.includes(b.status) ? 0 : 1;
    return am - bm || a.etaDelivery.localeCompare(b.etaDelivery);
  });
}

function TripList({
  board,
  detailed = false,
  limit,
  onMore,
}: {
  board: Board;
  /** Desktop: status on the right, and who was asked. */
  detailed?: boolean;
  limit?: number;
  onMore?: () => void;
}) {
  const venueOf = new Map(board.venues.map((v) => [v.donationId, v]));
  const shelterOf = new Map(board.shelters.map((s) => [s.shelterId, s]));
  const all = sortTrips(board.trips);
  const trips = limit ? all.slice(0, limit) : all;

  if (all.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1.5 rounded-md bg-bg-000 px-4 py-6 text-center shadow-group">
        <Glyph name="waiting" size={20} />
        <div className="mt-1 text-[14px] font-medium">No food on the move right now.</div>
        <div className="max-w-[300px] text-[13px] text-text-200">
          When a caterer reports leftover food, the trip shows up here{detailed ? " and on the map" : ""}.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <ul className="m-0 list-none rounded-md bg-bg-000 p-0 shadow-group">
        {trips.map((t, i) => {
          const venue = venueOf.get(t.donationId);
          const shelter = shelterOf.get(t.shelterId);
          const title = `${venue ? venueShort(venue.name) : "A hall"} → ${shelter?.area ?? "a shelter"}`;
          const arrived = ARRIVED.includes(t.status);
          const plates = <Mono className="text-text-100">{arrived ? (t.servingsReceived ?? t.servings) : t.servings}</Mono>;
          const when =
            t.status === "OFFERED" ? (
              <>
                by <Mono>{hhmm(venue?.safeUntil)}</Mono>
              </>
            ) : t.status === "RECEIVED" ? (
              <>
                {detailed ? "received" : "at"} <Mono>{hhmm(t.receivedAt)}</Mono>
              </>
            ) : t.status === "DELIVERED" ? (
              <>
                {detailed ? "delivered" : "at"} <Mono>{hhmm(t.deliveredAt)}</Mono>
              </>
            ) : (
              <>
                arrival <Mono>{hhmm(t.etaDelivery)}</Mono> est.
              </>
            );
          return (
            <li key={`${t.donationId}-${t.shelterId}-${i}`} className={cn("flex items-start gap-3 px-3.5 py-3", i > 0 && "border-t border-line-100")}>
              <span className="pt-[3px]">
                <Glyph name={TRIP_STATUS[t.status].glyph} />
              </span>
              <div className="min-w-0 flex-1">
                {detailed ? (
                  <div className="flex items-baseline gap-2">
                    <span className="text-[14px] font-medium">{title}</span>
                    <div className="flex-1" />
                    <span className="flex-none text-[12px] text-text-300">{statusLabel(t)}</span>
                  </div>
                ) : (
                  <div className="text-[14px] font-medium">{title}</div>
                )}
                <div className="mt-0.5 text-[13px] text-text-200">
                  {!detailed && `${statusLabel(t)} · `}
                  {plates} plates · {when}
                </div>
                {detailed && t.status === "OFFERED" && (
                  <div className="mt-1.5 text-[12px] text-text-300">
                    Asked {t.asked} volunteer{t.asked === 1 ? "" : "s"} · reply by <Mono>{hhmm(t.respondBy)}</Mono>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {onMore && all.length > trips.length && (
        <button type="button" onClick={onMore} className="cursor-pointer text-center text-[13px] text-text-200 underline underline-offset-2">
          Show all {all.length} trips
        </button>
      )}
    </div>
  );
}

/** What is coming to one shelter tonight, and when it arrives first. */
function coming(board: Board, shelterId: string) {
  const trips = board.trips.filter((t) => t.shelterId === shelterId && MOVING.includes(t.status));
  const plates = trips.reduce((sum, t) => sum + t.servings, 0);
  const first = [...trips].sort((a, b) => a.etaDelivery.localeCompare(b.etaDelivery))[0];
  const items = first ? board.venues.find((v) => v.donationId === first.donationId)?.items : undefined;
  return { trips, plates, first, items };
}

function SheltersList({ board }: { board: Board }) {
  const rows = board.shelters
    .map((s) => ({ s, c: coming(board, s.shelterId) }))
    .filter(({ s, c }) => c.plates > 0 || s.deliveredTonight > 0);
  if (rows.length === 0) return null;
  return (
    <>
      <ListHeader title="Shelters" />
      <div className="rounded-md bg-bg-000 shadow-group">
        {rows.map(({ s, c }, i) => (
          <div key={s.shelterId} className={cn("px-3.5 py-3", i > 0 && "border-t border-line-100")}>
            <div className="text-[12px] font-medium text-text-300">{s.name}</div>
            <div className="mt-0.5 text-[15px]">
              {c.plates > 0 ? `${c.plates} plates coming` : `${s.deliveredTonight} plates received tonight`}
            </div>
            <div className="mt-px text-[13px] text-text-200">
              {c.first && (
                <>
                  Arrival <Mono>{hhmm(c.first.etaDelivery)}</Mono> est. ·{" "}
                </>
              )}
              needs {s.mealsNeeded} tonight
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** HomeDesktopShelter: the card next to a shelter pin. */
function ShelterPopup({ board, shelter, onClose }: { board: Board; shelter: BoardShelter; onClose: () => void }) {
  const c = coming(board, shelter.shelterId);
  const glyph = c.first ? TRIP_STATUS[c.first.status].glyph : null;
  return (
    <div
      role="dialog"
      aria-label={shelter.name}
      onClick={(e) => e.stopPropagation()}
      className="w-[300px] cursor-default overflow-hidden rounded-lg bg-bg-100 text-[14px] leading-5 text-text-100 shadow-float"
    >
      <div className="flex flex-col gap-0.5 px-4 pt-3.5 pb-3">
        <div className="flex items-center gap-2">
          <span className="text-[14px] font-medium">{shelter.name}</span>
          <div className="flex-1" />
          <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer text-[16px] text-text-300 hover:text-text-100">
            ×
          </button>
        </div>
        <div className="text-[12px] text-text-300">
          {shelter.isPinApproximate ? "Approximate area" : "Exact location"}
          {shelter.isDemoData && " · run by a demo partner"}
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-line-100 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-medium text-text-300">Coming tonight</div>
          {c.plates > 0 ? (
            <>
              <div className="mt-0.5 text-[15px]">
                <Mono>{c.plates}</Mono> plates{c.items && ` · ${itemsLabel(c.items)}`}
              </div>
              <div className="mt-px text-[13px] text-text-200">
                Arrival <Mono>{hhmm(c.first?.etaDelivery)}</Mono> est.
              </div>
            </>
          ) : (
            <div className="mt-0.5 text-[15px]">
              {shelter.deliveredTonight > 0 ? (
                <>
                  <Mono>{shelter.deliveredTonight}</Mono> plates already received
                </>
              ) : (
                "Nothing on the way yet"
              )}
            </div>
          )}
        </div>
        {glyph && <Glyph name={glyph} />}
      </div>
      <div className="border-t border-line-100 px-3.5 py-3">
        <div className="text-[12px] font-medium text-text-300">Still needed tonight</div>
        <div className="mt-0.5 text-[15px]">
          <Mono>{shelter.mealsNeeded}</Mono> meals · accepting until <Mono>{hhmm(shelter.acceptsUntil)}</Mono>
        </div>
        {shelter.isDemoData && <div className="mt-px text-[13px] text-text-200">Demo data · based on 2025 reported locations</div>}
      </div>
    </div>
  );
}

/** StateLoadingHomeDesktop. */
function PanelSkeleton() {
  const bar = (w: string, h: number) => <div className="rounded-sm bg-bg-300" style={{ width: w, height: h }} />;
  return (
    <div className="flex flex-col gap-3.5" aria-busy="true" aria-label="Loading">
      {bar("90%", 28)}
      {bar("70%", 28)}
      {bar("100%", 12)}
      {bar("80%", 12)}
      <div className="h-2" />
      <div className="flex gap-2">
        {bar("33%", 64)}
        {bar("33%", 64)}
        {bar("33%", 64)}
      </div>
      <div className="rounded-md bg-bg-000 shadow-group">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn("flex flex-col gap-2 p-3.5", i > 0 && "border-t border-line-100")}>
            {bar("30%", 10)}
            {bar("70%", 14)}
            {bar("45%", 10)}
          </div>
        ))}
      </div>
    </div>
  );
}
