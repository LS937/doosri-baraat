"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LiveMap, type MapPin, type MapRoute, type MapTag } from "@/components/map/live-map";
import { AppButton, LinkButton } from "@/components/ui/app-button";
import { useToast, ToastView } from "@/components/ui/app-toast";
import { Bone } from "@/components/ui/bone";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { BigCheck, Glyph, Icon } from "@/components/ui/glyphs";
import { DirectionsLink, Row, RowGroup, Time } from "@/components/ui/rows";
import { NetworkState, NotFoundState, TooManyState } from "@/components/ui/state-screen";
import { LanguageSwitch, TopBar } from "@/components/ui/top-bar";
import { useDesktop } from "@/hooks/use-desktop";
import { usePoll, useServerNow } from "@/hooks/use-poll";
import type { AssignmentStatus, DonationStatus, Vehicle } from "@/lib/domain/types";
import { hhmm, hoursMinutes, itemsLabel, lowerFirst, minutesUntil, shortPlace } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { words, type Lang, type Words } from "./words";

type Place = { name: string; address: string; lat: number; lng: number };

type JobData = {
  now: string;
  job: {
    status: AssignmentStatus;
    servings: number;
    reason: string;
    etaPickup: string;
    etaDelivery: string;
    respondBy: string;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    receivedAt: string | null;
    servingsReceived: number | null;
  };
  volunteer: { name: string; vehicle: Vehicle; lat: number; lng: number } | null;
  pickup:
    | (Place & {
        items: string[];
        isVeg: boolean;
        readyAt: string;
        safeUntil: string;
        deliverBy: string;
        status: DonationStatus;
      })
    | null;
  drop: (Place & { area: string; isPinApproximate: boolean }) | null;
  pickupBlocked: Block | null;
};

type Block = { deliverBy: string; etaDelivery: string };
type Action = "accept" | "decline" | "picked_up" | "delivered";
type Screen =
  | "offer"
  | "accepted"
  | "pickedUp"
  | "delivered"
  | "received"
  | "finding"
  | "expired"
  | "blocked";

const LANG_KEY = "doosri-baraat-lang";

export function VolunteerView({
  token,
  styleUrl,
  coordinatorPhone,
}: {
  token: string;
  styleUrl: string | null;
  coordinatorPhone: string | null;
}) {
  const url = `/api/assignments/${encodeURIComponent(token)}`;
  const { state, refresh, offset } = usePoll<JobData>(url);
  const now = useServerNow(offset);
  const desktop = useDesktop();
  const { toast, show } = useToast();

  const [lang, setLang] = useState<Lang>("en");
  const [busy, setBusy] = useState<Action | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [blocked, setBlocked] = useState<Block | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(LANG_KEY);
    // Reading a saved choice after the first render, to match the server HTML.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "hi" || saved === "en") setLang(saved);
  }, []);
  const changeLang = (next: Lang) => {
    setLang(next);
    window.localStorage.setItem(LANG_KEY, next);
  };

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function act(action: Action) {
    if (busy) return;
    setBusy(action);
    if (action === "decline") setDeclining(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        blocked?: Block | null;
      };
      if (response.ok) {
        if (action === "accept") show("Accepted");
      } else if (result.blocked) {
        setBlocked(result.blocked);
      } else if (response.status === 429) {
        setDeclining(false);
        show("Too many requests. Please try again in a while.", "stop");
      } else {
        setDeclining(false);
        setNotice(result.error ?? "That is not possible now.");
      }
    } catch {
      setDeclining(false);
      show("Could not save. Retrying…", "stop");
    } finally {
      await refresh();
      setBusy(null);
    }
  }

  const bar = (time?: string) => (
    <TopBar time={time} label="Volunteer trip">
      <LanguageSwitch lang={lang} onChange={changeLang} />
    </TopBar>
  );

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

  const data = state.kind === "ready" ? state.data : null;
  const w = words(lang);
  const screen = data ? screenFor(data, declining, blocked) : null;
  const blockInfo = blocked ?? data?.pickupBlocked ?? null;

  return (
    <Page>
      {bar(data ? hhmm(now.toISOString()) : undefined)}
      <div className="relative flex flex-1 flex-col lg:min-h-0">
        {data && screen ? (
          <TripMap data={data} screen={screen} block={blockInfo} desktop={desktop} styleUrl={styleUrl} />
        ) : (
          <div className="h-[264px] flex-none bg-bg-100 lg:absolute lg:inset-0 lg:h-auto" />
        )}
        <Panel lang={screen === "offer" ? lang : "en"}>
          {!data || !screen ? (
            <Loading />
          ) : (
            <Content
              data={data}
              screen={screen}
              w={screen === "offer" ? w : words("en")}
              now={now}
              busy={busy}
              block={blockInfo}
              coordinatorPhone={coordinatorPhone}
              onAccept={() => act("accept")}
              onCantDo={() => setConfirming(true)}
              onPickedUp={() => act("picked_up")}
              onDelivered={() => act("delivered")}
            />
          )}
        </Panel>
      </div>

      {data && (
        <ConfirmSheet
          open={confirming}
          title="Can't do this trip?"
          text={`That's okay. We will find someone else for these ${data.job.servings} plates.`}
          confirmLabel="Yes, I can't do it"
          cancelLabel="Keep the trip"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            act("decline");
          }}
        />
      )}

      {notice && (
        <div
          role="status"
          className="enter-up fixed top-16 right-3 left-3 z-30 flex items-start gap-2.5 rounded-lg bg-bg-100 px-3.5 py-3 shadow-float lg:top-20 lg:right-auto lg:left-[468px] lg:w-[420px]"
        >
          <Icon name="info" size={16} color="#A1A1A1" />
          <div className="text-[13px] leading-[19px]">
            {notice}
            <div className="text-text-300">Your screen has been updated.</div>
          </div>
        </div>
      )}
      <ToastView toast={toast} />
    </Page>
  );
}

function screenFor(data: JobData, declining: boolean, blocked: Block | null): Screen {
  const status = data.job.status;
  if (declining || status === "DECLINED") return "finding";
  if (status === "TIMED_OUT") return "expired";
  if (status === "ACCEPTED" && (blocked || data.pickupBlocked)) return "blocked";
  if (status === "OFFERED") return "offer";
  if (status === "ACCEPTED") return "accepted";
  if (status === "PICKED_UP") return "pickedUp";
  if (status === "DELIVERED") return "delivered";
  return "received";
}

function Page({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">{children}</div>;
}

/** Phone: a sheet over the bottom of the map. Desktop: a floating 420 px panel. */
function Panel({ children, lang }: { children: ReactNode; lang: Lang }) {
  return (
    <section
      lang={lang}
      className={cn(
        "relative z-10 -mt-7 flex min-h-[calc(100dvh-288px)] flex-1 flex-col gap-3 rounded-t-xl bg-bg-100 px-5 pt-2 pb-5",
        "shadow-[0_0_0_1px_rgba(255,255,255,0.14),0_-8px_24px_rgba(0,0,0,0.6)]",
        "lg:absolute lg:top-6 lg:left-6 lg:mt-0 lg:max-h-[calc(100%-48px)] lg:min-h-0 lg:w-[420px] lg:flex-none lg:gap-3.5 lg:overflow-y-auto lg:rounded-lg lg:px-6 lg:pt-5 lg:pb-6 lg:shadow-float",
      )}
    >
      <div className="mx-auto mb-0.5 h-1 w-9 flex-none rounded-[2px] bg-bg-300 lg:hidden" />
      {children}
    </section>
  );
}

function Loading() {
  const rows = [0, 1, 2].map((i) => (
    <div key={i} className="flex flex-col gap-2 p-3.5">
      <Bone w="30%" h={10} />
      <Bone w="70%" h={14} />
      <Bone w="45%" h={10} />
    </div>
  ));
  return (
    <div className="flex flex-1 flex-col gap-3" aria-busy="true" aria-label="Loading the trip">
      <Bone w="60%" h={14} />
      <div className="flex items-baseline gap-2.5">
        <Bone w={90} h={44} r={6} />
        <Bone w="40%" h={14} />
      </div>
      <RowGroup>{rows}</RowGroup>
      <div className="mt-auto flex flex-col gap-2">
        <Bone h={48} r={6} />
        <Bone h={48} r={6} />
      </div>
    </div>
  );
}

function TripMap({
  data,
  screen,
  block,
  desktop,
  styleUrl,
}: {
  data: JobData;
  screen: Screen;
  block: Block | null;
  desktop: boolean;
  styleUrl: string | null;
}) {
  const { pickup, drop, volunteer, job } = data;
  const pins: MapPin[] = [];
  const routes: MapRoute[] = [];
  let tag: MapTag | null = null;
  if (pickup && drop) {
    const done = screen === "delivered" || screen === "received";
    pins.push({ id: "venue", kind: "venue", lng: pickup.lng, lat: pickup.lat });
    pins.push({
      id: "shelter",
      kind: "shelter",
      lng: drop.lng,
      lat: drop.lat,
      approx: drop.isPinApproximate,
      received: done,
    });
    // The vehicle pin is where the volunteer starts. We do not track them live,
    // so it is only shown before the pickup.
    const beforePickup = screen === "offer" || screen === "accepted" || screen === "finding" || screen === "expired";
    if (volunteer && beforePickup) {
      pins.push({
        id: "vehicle",
        kind: "vehicle",
        lng: volunteer.lng,
        lat: volunteer.lat,
        vehicle: volunteer.vehicle === "scooter" ? "scooter" : "car",
      });
      routes.push({
        id: "to-pickup",
        from: volunteer,
        to: pickup,
        state: screen === "accepted" ? "moving" : "planned",
      });
    }
    routes.push({
      id: "to-shelter",
      from: pickup,
      to: drop,
      state:
        screen === "pickedUp"
          ? "moving"
          : done
            ? "delivered"
            : screen === "blocked"
              ? "blocked"
              : "planned",
    });
    const area = desktop ? ` · ${drop.area}` : "";
    tag =
      screen === "received"
        ? { lng: drop.lng, lat: drop.lat, time: hhmm(job.receivedAt), text: `arrived${area}` }
        : screen === "delivered"
          ? { lng: drop.lng, lat: drop.lat, time: hhmm(job.deliveredAt), text: `delivered${area}` }
          : {
              lng: drop.lng,
              lat: drop.lat,
              time: hhmm(screen === "blocked" && block ? block.etaDelivery : job.etaDelivery),
              text: `est.${area}`,
            };
  }
  return (
    <LiveMap
      className="h-[264px] flex-none lg:absolute lg:inset-0 lg:h-auto"
      pins={pins}
      routes={routes}
      tag={tag}
      styleUrl={styleUrl}
      compact={!desktop}
      legend={desktop}
      attribution={desktop ? "long" : "short"}
      attributionBottom={desktop ? 12 : 34}
      padding={desktop ? { top: 80, right: 260, bottom: 80, left: 500 } : { top: 56, right: 56, bottom: 72, left: 48 }}
    />
  );
}

function Content({
  data,
  screen,
  w,
  now,
  busy,
  block,
  coordinatorPhone,
  onAccept,
  onCantDo,
  onPickedUp,
  onDelivered,
}: {
  data: JobData;
  screen: Screen;
  w: Words;
  now: Date;
  busy: Action | null;
  block: Block | null;
  coordinatorPhone: string | null;
  onAccept: () => void;
  onCantDo: () => void;
  onPickedUp: () => void;
  onDelivered: () => void;
}) {
  const { job, pickup, drop, volunteer } = data;
  const hi = w.lang === "hi";
  const firstName = volunteer?.name.split(" ")[0] ?? "";
  const shelterArea = drop?.area ?? "the shelter";
  const trip = `${pickup ? shortPlace(pickup.name) : "Pickup"} → ${shelterArea}`;
  const tripRow = (sub: ReactNode) => <Row label="Trip" value={trip} sub={sub} />;

  const plates = (
    <div className="flex items-baseline gap-2.5">
      <span className="font-mono text-[48px] leading-[48px] font-medium tracking-[-0.04em]">{job.servings}</span>
      <span className="text-[16px] text-text-200">
        {w.plates}
        {pickup && ` · ${itemsLabel(pickup.items)} · ${pickup.isVeg ? w.veg : w.nonVeg}`}
      </span>
    </div>
  );

  const pickupRow = pickup && (
    <Row
      label={w.pickup}
      value={pickup.name}
      sub={
        hi ? (
          <>
            {hhmm(pickup.readyAt)} तक तैयार · {w.pickupAt} <Time className="text-text-200">{hhmm(job.etaPickup)}</Time> {w.est}
          </>
        ) : (
          <>
            {w.ready} {hhmm(pickup.readyAt)} · {w.pickupAt} <Time className="text-text-200">{hhmm(job.etaPickup)}</Time> {w.est}
          </>
        )
      }
      right={<DirectionsLink lat={pickup.lat} lng={pickup.lng} label={w.directions} />}
    />
  );

  const dropRow = drop && (
    <Row
      label={drop.isPinApproximate ? `${w.drop} · ${w.approx}` : w.drop}
      value={drop.name}
      sub={
        <>
          {w.arrival} <Time className="text-text-200">{hhmm(job.etaDelivery)}</Time> {w.est}
        </>
      }
      right={<DirectionsLink lat={drop.lat} lng={drop.lng} label={w.directions} />}
    />
  );

  const deadlineRow = pickup && (
    <Row
      label={w.deadline}
      value={
        <>
          {w.mustReach} <Time className="text-text-100">{hhmm(pickup.deliverBy)}</Time> {w.mustReachAfter}
        </>
      }
      sub={w.withinWindow}
      right={
        <span className="font-mono text-[20px] tracking-[-0.02em]">
          {hoursMinutes(minutesUntil(pickup.deliverBy, now))}
        </span>
      }
    />
  );

  const statusLine = (glyph: Parameters<typeof Glyph>[0]["name"], text: string, right?: ReactNode) => (
    <div className="flex items-center gap-2 text-[13px]">
      <Glyph name={glyph} />
      <span>{text}</span>
      <div className="flex-1" />
      {right}
    </div>
  );

  const buttons = (children: ReactNode) => (
    <div className="mt-auto flex flex-col gap-2 pt-0 lg:mt-2 lg:flex-row">{children}</div>
  );

  const headline = (title: string, text: string, top?: ReactNode, lineHeight = "leading-8") => (
    <div className="flex flex-col gap-3 pt-3">
      {top}
      <h1 className={cn("m-0 text-[24px] font-medium tracking-[-0.02em]", lineHeight)}>{title}</h1>
      <p className="m-0 text-[15px] leading-[22px] text-text-200">{text}</p>
    </div>
  );

  switch (screen) {
    case "offer":
      return (
        <>
          {statusLine(
            "waiting",
            w.newTrip(firstName),
            <span className="flex items-center gap-1.5 text-marigold">
              <Icon name="clock" color="#E5A54B" />
              {w.replyBy} <Time className="text-marigold">{hhmm(job.respondBy)}</Time> {w.replyByAfter}
            </span>,
          )}
          {plates}
          {job.reason && (
            <div className="-mt-1 text-[14px] text-text-200" lang="en">
              {hi ? job.reason : `${w.whyYou} ${lowerFirst(job.reason)}`}
            </div>
          )}
          <RowGroup>
            {pickupRow}
            {dropRow}
            {deadlineRow}
          </RowGroup>
          {buttons(
            <>
              <AppButton kind="primary" size={48} full onClick={onAccept} loading={busy === "accept" && w.accepting}>
                {w.accept}
              </AppButton>
              <AppButton size={48} full onClick={() => busy === null && onCantDo()}>
                {w.cantDo}
              </AppButton>
            </>,
          )}
        </>
      );

    case "accepted":
      return (
        <>
          {statusLine("accepted", w.accepted, <span className="text-text-300">{w.step(1)}</span>)}
          <Tracker done={1} w={w} />
          {plates}
          <RowGroup>
            {pickupRow}
            {dropRow}
            {deadlineRow}
          </RowGroup>
          {buttons(
            <>
              <AppButton kind="primary" size={48} full onClick={onPickedUp} loading={busy === "picked_up" && w.saving}>
                {w.pickedUpButton}
              </AppButton>
              <AppButton size={48} full onClick={() => busy === null && onCantDo()}>
                {w.cantDo}
              </AppButton>
            </>,
          )}
        </>
      );

    case "pickedUp":
      return (
        <>
          {statusLine("progress", w.pickedUpTitle, <span className="text-text-300">{w.step(2)}</span>)}
          <Tracker done={2} w={w} />
          {plates}
          <RowGroup>
            {dropRow}
            {deadlineRow}
          </RowGroup>
          <div className="text-[13px] text-text-200">{w.handOver}</div>
          {buttons(
            <AppButton kind="primary" size={48} full onClick={onDelivered} loading={busy === "delivered" && w.saving}>
              {w.deliveredButton}
            </AppButton>,
          )}
        </>
      );

    case "delivered":
      return (
        <>
          {statusLine("done", w.deliveredTitle, <span className="text-text-300">{w.step(3)}</span>)}
          <Tracker done={3} w={w} />
          <div className="flex flex-col gap-2 pt-1">
            <h1 className="m-0 text-[24px] leading-[30px] font-medium tracking-[-0.03em]">Delivered. Thank you!</h1>
            <p className="m-0 text-[15px] leading-[22px] text-text-200">
              {shelterArea} staff will count the plates and confirm. You can close this page.
            </p>
          </div>
          <RowGroup>
            {tripRow(
              <>
                {job.servings} plates · delivered <Time className="text-text-200">{hhmm(job.deliveredAt)}</Time>
              </>,
            )}
          </RowGroup>
          <div className="flex items-center gap-3 py-1" role="status">
            <div className="flex size-6 flex-none items-center justify-center gap-[3px]" aria-hidden="true">
              <span className="size-1 rounded-full bg-text-200 [animation:dot-pulse_1.2s_infinite]" />
              <span className="size-1 rounded-full bg-text-200 opacity-60 [animation:dot-pulse_1.2s_0.2s_infinite]" />
              <span className="size-1 rounded-full bg-text-200 opacity-30 [animation:dot-pulse_1.2s_0.4s_infinite]" />
            </div>
            <span className="text-[13px] text-text-200">Waiting for {shelterArea} to confirm</span>
          </div>
        </>
      );

    case "received": {
      const received = job.servingsReceived ?? job.servings;
      return (
        <>
          <div className="flex flex-col items-start gap-3.5 pt-2">
            <BigCheck />
            <h1 className="m-0 text-[24px] leading-8 font-medium tracking-[-0.02em]">
              The shelter confirmed it received the food.
            </h1>
            <p className="m-0 text-[15px] text-text-200">
              Thank you, {firstName}. {received} people at {shelterArea} have a hot meal tonight.
            </p>
          </div>
          <RowGroup>
            <Row
              label="Received"
              value={`${received} of ${job.servings} plates`}
              sub={
                <>
                  Confirmed by {drop?.name ?? "the shelter"} at{" "}
                  <Time className="text-text-200">{hhmm(job.receivedAt)}</Time>
                </>
              }
            />
            {tripRow(
              <>
                Picked up <Time className="text-text-200">{hhmm(job.pickedUpAt)}</Time> · delivered{" "}
                <Time className="text-text-200">{hhmm(job.deliveredAt)}</Time>
              </>,
            )}
          </RowGroup>
          <Tracker done={3} w={w} />
          <div className="mt-auto lg:mt-2">
            <LinkButton href="/" size={48} full>
              Done
            </LinkButton>
          </div>
        </>
      );
    }

    case "finding":
      return (
        <>
          {headline(
            "Thanks for letting us know.",
            `We are finding someone else for the ${job.servings} plates. You can close this page.`,
            <span className="spin size-7 rounded-full border-2 border-bg-300 border-t-text-100" aria-hidden="true" />,
          )}
          <RowGroup>{tripRow(`${job.servings} plates · released`)}</RowGroup>
          <div className="mt-auto lg:mt-2">
            <LinkButton href="/" size={48} full>
              Close
            </LinkButton>
          </div>
        </>
      );

    case "expired":
      return (
        <>
          {headline(
            "This offer has expired.",
            `We did not hear back by ${hhmm(job.respondBy)}, so another volunteer was asked. Thank you for being on call tonight.`,
            <Glyph name="waiting" size={28} />,
          )}
          <div className="mt-auto lg:mt-2">
            <LinkButton href="/" size={48} full>
              Close
            </LinkButton>
          </div>
        </>
      );

    case "blocked": {
      const limit = block?.deliverBy ?? pickup?.deliverBy ?? null;
      const eta = block?.etaDelivery ?? null;
      return (
        <>
          {statusLine("stopped", "Pickup stopped by the safety check")}
          <h1 className="m-0 text-[24px] leading-8 font-medium tracking-[-0.02em]">Do not pick up this food.</h1>
          <p className="m-0 text-[15px] leading-[22px] text-text-200">
            It must reach the shelter by {hhmm(limit)}, and the estimated arrival is {hhmm(eta)}. A coordinator will
            contact you.
          </p>
          <RowGroup>
            <Row
              label="Must arrive by"
              value={<Time className="text-text-100">{hhmm(limit)}</Time>}
              sub={`Safety window ends ${hhmm(pickup?.safeUntil)}, minus 30 min to serve`}
            />
            <Row
              label="Estimated arrival"
              value={<Time className="text-red">{hhmm(eta)}</Time>}
              sub={drop?.name}
            />
          </RowGroup>
          <div className="mt-auto lg:mt-2">
            {coordinatorPhone ? (
              <a
                href={`tel:${coordinatorPhone}`}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[var(--button-primary)] text-[15px] font-medium text-text-inverse no-underline hover:bg-[var(--button-primary-hover)] hover:text-text-inverse"
              >
                <Icon name="phone" size={16} color="#0A0A0A" />
                Call the coordinator
              </a>
            ) : (
              <AppButton kind="primary" size={48} full disabled>
                <Icon name="phone" size={16} />
                Call the coordinator
              </AppButton>
            )}
          </div>
        </>
      );
    }
  }
}

/** Accepted → Picked up → Delivered. */
function Tracker({ done, w }: { done: number; w: Words }) {
  const steps = [w.stepAccepted, w.stepPickedUp, w.stepDelivered];
  return (
    <ol className="m-0 flex list-none gap-1.5 p-0" aria-label="Trip progress">
      {steps.map((label, i) => (
        <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === done - 1 ? "step" : undefined}>
          <div className={cn("h-0.5 rounded-[2px]", i < done ? "bg-marigold" : "bg-bg-300")} />
          <span className={cn("text-[12px]", i < done ? "text-text-100" : "text-text-300")}>{label}</span>
        </li>
      ))}
    </ol>
  );
}
