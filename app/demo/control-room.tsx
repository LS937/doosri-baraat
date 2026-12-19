"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BoardMap } from "@/components/map/board-map";
import { AppButton } from "@/components/ui/app-button";
import { ToastView, useToast } from "@/components/ui/app-toast";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Glyph, Icon, Logo } from "@/components/ui/glyphs";
import { TRIP_STATUS } from "@/components/ui/status-chip";
import { StepFeed } from "@/components/ui/step-feed";
import { DemoClock } from "@/components/ui/top-bar";
import { useDesktop } from "@/hooks/use-desktop";
import { usePoll, useServerNow } from "@/hooks/use-poll";
import type { Board } from "@/lib/db/board";
import type { AssignmentStatus, DonationStatus, Vehicle } from "@/lib/domain/types";
import { hhmm } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

// UI-HANDOFF.md: /demo. Four panels side by side: A Caterer, B Volunteer inbox,
// C Shelter, D Map. Panels A–C show the real pages (?embed=1), so every button
// here does exactly what the real page does.

type RoomTrip = {
  assignmentId: string;
  token: string;
  status: AssignmentStatus;
  servings: number;
  respondBy: string;
  volunteer: { name: string; vehicle: Vehicle };
  shelterId: string;
  shelterArea: string;
};

type RoomData = {
  now: string;
  board: Board;
  donation: { donationId: string; status: DonationStatus } | null;
  trips: RoomTrip[];
  shelters: { shelterId: string; name: string; area: string; token: string }[];
};

type DonateStep = "describe" | "confirm" | "manual" | "plan";

const STEPS = [
  "Send the example message",
  "Confirm",
  "Watch the agent split the food",
  "Make the first volunteer decline",
  "Pick up, deliver, confirm received",
];

/** Built so far. SNS (SMS) and EventBridge + Lambda join when they are built. */
const AWS_PARTS = ["Amplify", "DynamoDB", "Amazon Location"];

export function ControlRoom({ styleUrl }: { styleUrl: string | null }) {
  const desktop = useDesktop();
  const { state, refresh, offset } = usePoll<RoomData>("/api/demo");
  const now = useServerNow(offset);
  const { toast, show } = useToast();
  const data = state.kind === "ready" ? state.data : null;

  const [run, setRun] = useState(0); // bumps on reset: reloads every panel
  const [donateStep, setDonateStep] = useState<DonateStep>("describe");
  const [stepsHidden, setStepsHidden] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Panel A tells us which step the caterer is on.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === "doosri:donate-step") setDonateStep(e.data.step);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  async function reset() {
    setResetOpen(false);
    setResetting(true);
    try {
      const response = await fetch("/api/demo/reset", { method: "POST" });
      if (response.status === 429) show("Too many resets. Please try again in a while.", "stop");
      else if (!response.ok) show("Could not reset the demo. Please try again.", "stop");
      else {
        setDonateStep("describe");
        setRun((n) => n + 1);
        show("Demo reset. The clock is back at 22:45.");
      }
    } catch {
      show("Could not reach the server. Please try again.", "stop");
    } finally {
      await refresh();
      setResetting(false);
    }
  }

  const resetDialog = (
    <ConfirmSheet
      open={resetOpen}
      title="Reset the demo?"
      text={
        <>
          This restores all demo data and restarts the clock at <span className="font-mono">22:45</span>.
          Donations, trips and confirmations from this run are cleared.
        </>
      }
      confirmLabel="Reset demo"
      cancelLabel="Cancel"
      onCancel={() => setResetOpen(false)}
      onConfirm={reset}
    />
  );
  const time = data ? hhmm(now.toISOString()) : undefined;

  if (!desktop) {
    return (
      <>
        <PhoneScreen data={data} time={time} resetting={resetting} onReset={() => setResetOpen(true)} />
        {resetDialog}
        <ToastView toast={toast} />
      </>
    );
  }

  const done = stepsDone(data, donateStep);
  const current = done.findIndex((d) => !d);

  return (
    <div className="flex h-dvh min-h-[720px] flex-col overflow-hidden">
      <header className="flex h-14 flex-none items-center gap-3 border-b border-line-100 px-5">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-medium no-underline">
          <Logo />
          Doosri Baraat
        </Link>
        <span className="text-text-300">/</span>
        <h1 className="m-0 text-[15px] font-medium">Control room</h1>
        <span className="rounded-[3px] bg-bg-300 px-1.5 py-px text-[11px] font-medium text-text-200">Demo</span>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setHowOpen(true)}
          className="cursor-pointer text-[13px] text-text-200 hover:text-text-100"
        >
          How the AI decides
        </button>
        <div className="flex h-8 items-center gap-2 rounded-md bg-bg-100 pr-2.5 pl-1.5 text-[13px] shadow-ring" aria-label={`Demo time ${time ?? ""}`}>
          <span className="rounded-[3px] bg-bg-300 px-[5px] py-px text-[11px] font-medium">Demo time</span>
          <span className="font-mono text-[14px]">{time ?? "--:--"}</span>
        </div>
        <AppButton size={32} loading={resetting && "Resetting…"} onClick={() => setResetOpen(true)}>
          Reset demo
        </AppButton>
      </header>

      {!stepsHidden && (
        <nav aria-label="Demo steps" className="flex h-[52px] flex-none items-center gap-1.5 border-b border-line-100 px-5">
          <span className="mr-2 text-[12px] font-medium text-text-300">Demo steps</span>
          {STEPS.map((label, i) => (
            <DemoStep key={label} n={i + 1} label={label} done={done[i]} current={i === current} />
          ))}
          <div className="flex-1" />
          <button type="button" onClick={() => setStepsHidden(true)} className="cursor-pointer text-[12px] text-text-300 hover:text-text-100">
            Hide
          </button>
        </nav>
      )}

      <main className="flex min-h-0 flex-1 gap-3 px-5 py-4">
        <Panel letter="A" title="Caterer" path="/donate" grow={470}>
          <CatererFrame data={data} run={run} />
        </Panel>
        {/* A new key on reset clears the rows picked by hand. */}
        <Inbox key={`inbox-${run}`} data={data} run={run} />
        <ShelterPanel key={`shelter-${run}`} data={data} run={run} />
        <Panel letter="D" title="Live map" path="/" grow={554}>
          <div className="flex min-h-0 flex-1 p-3.5">
            {data ? (
              <BoardMap board={data.board} styleUrl={styleUrl} className="flex-1 rounded-md" />
            ) : (
              <div className="flex-1 rounded-md bg-bg-000 shadow-group" />
            )}
          </div>
        </Panel>
      </main>

      <footer className="flex h-9 flex-none items-center gap-4 border-t border-line-100 px-5 text-[12px] text-text-300">
        <span className="font-medium text-text-200">Built on AWS</span>
        {AWS_PARTS.map((part) => (
          <span key={part}>{part}</span>
        ))}
        <div className="flex-1" />
        <span>AI: OpenAI GPT-4o mini · every rule checked by plain code</span>
        {stepsHidden && (
          <button type="button" onClick={() => setStepsHidden(false)} className="cursor-pointer text-text-200 underline underline-offset-2">
            Show demo steps
          </button>
        )}
      </footer>

      {howOpen && <HowAiDrawer data={data} onClose={() => setHowOpen(false)} />}
      {resetDialog}
      <ToastView toast={toast} />
    </div>
  );
}

/** Which of the five demo steps are done. */
function stepsDone(data: RoomData | null, donateStep: DonateStep): boolean[] {
  const donation = data?.donation ?? null;
  const trips = data?.trips ?? [];
  const sent = !!donation || donateStep !== "describe";
  const confirmed = !!donation;
  const planned = confirmed && trips.length > 0 && donation.status !== "PLANNING" && donation.status !== "CONFIRMED";
  const declined = trips.some((t) => t.status === "DECLINED");
  const finished = donation?.status === "COMPLETED";
  return [sent, confirmed, planned, declined, finished];
}

function DemoStep({ n, label, done, current }: { n: number; label: string; done: boolean; current: boolean }) {
  return (
    <div
      aria-current={current ? "step" : undefined}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md pr-3 pl-2 text-[13px]",
        current ? "bg-bg-200 text-text-100 shadow-[inset_0_0_0_1px_rgba(229,165,75,0.45)]" : "text-text-300",
      )}
    >
      {done ? (
        <span className="grid size-5 place-items-center rounded-full bg-text-300">
          <svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 12.5 4 4 8-9" fill="none" stroke="#0A0A0A" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </span>
      ) : (
        <span
          className={cn(
            "grid size-5 place-items-center rounded-full text-[11px]",
            current ? "bg-marigold font-semibold text-text-inverse" : "text-text-300 shadow-[inset_0_0_0_1px_var(--line-control)]",
          )}
        >
          {n}
        </span>
      )}
      {label}
    </div>
  );
}

function Panel({
  letter,
  title,
  path,
  grow,
  right,
  children,
}: {
  letter: string;
  title: string;
  path: string;
  /** Width at 1920 px. Narrower screens shrink every panel by the same share. */
  grow: number;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={`${letter}: ${title}`}
      className="flex min-w-0 flex-col overflow-hidden rounded-lg bg-bg-100 shadow-[0_0_0_1px_var(--line-200)]"
      style={{ flex: `${grow} 1 0px` }}
    >
      <div className="flex h-11 flex-none items-center gap-2.5 border-b border-line-100 px-3.5">
        <span className="grid size-5 place-items-center rounded-sm bg-bg-300 font-mono text-[11px] font-medium">{letter}</span>
        <h2 className="m-0 text-[14px] font-medium">{title}</h2>
        <span className="truncate font-mono text-[12px] text-text-300">{path}</span>
        <div className="flex-1" />
        {right}
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/** A real page inside a panel. Same site, so it shares the session and the clock. */
function Frame({ src, title }: { src: string; title: string }) {
  return <iframe src={src} title={title} className="min-h-0 w-full flex-1 border-0 bg-bg-100" />;
}

function CatererFrame({ data, run }: { data: RoomData | null; run: number }) {
  // Decide the address once per run: after that the page moves itself on.
  const [src, setSrc] = useState<string | null>(null);
  const runSeen = useRef(-1);
  useEffect(() => {
    if (!data || runSeen.current === run) return;
    runSeen.current = run;
    const id = run === 0 && data.donation?.status !== "COMPLETED" ? data.donation?.donationId : null;
    setSrc(id ? `/donate?d=${encodeURIComponent(id)}&embed=1` : "/donate?embed=1");
  }, [data, run]);
  if (!src) return <div className="flex-1" />;
  return <Frame key={`${run}-${src}`} src={src} title="Caterer: report food" />;
}

function Inbox({ data, run }: { data: RoomData | null; run: number }) {
  const trips = data?.trips ?? [];
  const replaced = trips.some((t) => t.status === "DECLINED" || t.status === "TIMED_OUT");
  const isNew = (t: RoomTrip) => replaced && t.status === "OFFERED";
  const newCount = trips.filter(isNew).length;

  // Follow the newest offer unless someone picked a row by hand.
  const [picked, setPicked] = useState<string | null>(null);
  const newest = trips.find((t) => t.status === "OFFERED") ?? trips[0];
  const selected = trips.find((t) => t.assignmentId === picked) ?? newest;
  const lastNewest = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (newest?.assignmentId !== lastNewest.current) {
      lastNewest.current = newest?.assignmentId;
      setPicked(null);
    }
  }, [newest?.assignmentId]);

  return (
    <Panel
      letter="B"
      title="Volunteer inbox"
      path="/v/[token]"
      grow={430}
      right={
        newCount > 0 && (
          <span className="rounded-[3px] bg-marigold px-1.5 py-px text-[11px] font-medium text-text-inverse">{newCount} new</span>
        )
      }
    >
      {trips.length === 0 ? (
        <div className="p-3.5">
          <EmptyBox icon="car" title="No offers yet" text="Offers appear here when the agent asks a volunteer." />
        </div>
      ) : (
        <>
          <div className="flex flex-none flex-col gap-3 p-3.5 pb-0">
            <SubTitle title="Volunteers with offers" right={String(trips.length)} />
            <ul className="m-0 list-none rounded-md bg-bg-000 p-1 shadow-group">
              {trips.map((t) => (
                <li key={t.assignmentId}>
                  <InboxRow trip={t} isNew={isNew(t)} selected={t.assignmentId === selected?.assignmentId} onPick={() => setPicked(t.assignmentId)} />
                </li>
              ))}
            </ul>
            {selected && <SubTitle title={`${selected.volunteer.name}'s view`} right="same as /v/[token]" />}
          </div>
          {selected && (
            <Frame key={`${run}-${selected.token}`} src={`/v/${encodeURIComponent(selected.token)}?embed=1`} title={`${selected.volunteer.name}'s trip`} />
          )}
        </>
      )}
    </Panel>
  );
}

function InboxRow({ trip, isNew, selected, onPick }: { trip: RoomTrip; isNew: boolean; selected: boolean; onPick: () => void }) {
  const status = TRIP_STATUS[trip.status];
  const faded = trip.status === "DECLINED" || trip.status === "TIMED_OUT";
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={cn(
        "flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left",
        selected ? "bg-bg-200 shadow-[inset_0_0_0_1px_rgba(229,165,75,0.45)]" : "hover:bg-bg-100",
        faded && !selected && "opacity-45",
      )}
    >
      <span className="grid size-8 flex-none place-items-center rounded-full bg-bg-300">
        <Icon name={trip.volunteer.vehicle === "scooter" ? "scooter" : "car"} size={16} color="#A1A1A1" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[14px] font-medium">
          {trip.volunteer.name}
          {isNew && <span className="rounded-[3px] bg-marigold px-1.5 py-px text-[11px] font-medium text-text-inverse">New offer</span>}
        </span>
        <span className="mt-px block text-[12px] text-text-200">
          <span className="font-mono text-[14px]">{trip.servings}</span> plates → {trip.shelterArea}
        </span>
      </span>
      <span className="flex items-center gap-1.5 text-[12px] text-text-200">
        <Glyph name={status.glyph} />
        {status.label}
      </span>
    </button>
  );
}

function ShelterPanel({ data, run }: { data: RoomData | null; run: number }) {
  const shelters = data?.shelters ?? [];
  // Default: the shelter getting the most plates in this run, else Sector 19.
  const biggest = [...(data?.trips ?? [])]
    .filter((t) => t.status !== "DECLINED" && t.status !== "TIMED_OUT")
    .sort((a, b) => b.servings - a.servings)[0]?.shelterId;
  const [picked, setPicked] = useState<string | null>(null);
  const chosen =
    shelters.find((s) => s.shelterId === picked) ??
    shelters.find((s) => s.shelterId === biggest) ??
    shelters.find((s) => s.shelterId === "sector-19") ??
    shelters[0];

  return (
    <Panel letter="C" title="Shelter" path="/s/[token]" grow={390}>
      <div className="flex-none px-3.5 pt-3.5">
        <label htmlFor="demo-shelter" className="sr-only">
          Shelter to show
        </label>
        <div className="relative">
          <select
            id="demo-shelter"
            value={chosen?.shelterId ?? ""}
            onChange={(e) => setPicked(e.target.value)}
            className="h-9 w-full cursor-pointer appearance-none rounded-md bg-bg-100 pr-9 pl-3 text-[14px] shadow-[inset_0_0_0_1px_var(--line-control)] outline-none"
          >
            {shelters.map((s) => (
              <option key={s.shelterId} value={s.shelterId}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2">
            <Icon name="chevronDown" size={16} color="#8F8F8F" />
          </span>
        </div>
      </div>
      {chosen && <Frame key={`${run}-${chosen.token}`} src={`/s/${encodeURIComponent(chosen.token)}?embed=1`} title={`${chosen.name}: shelter staff`} />}
    </Panel>
  );
}

function SubTitle({ title, right }: { title: string; right?: string }) {
  return (
    <div className="flex items-center text-[13px] font-medium">
      <h3 className="m-0 text-[13px] font-medium">{title}</h3>
      <div className="flex-1" />
      {right && <span className="text-[12px] font-normal text-text-300">{right}</span>}
    </div>
  );
}

function EmptyBox({ icon, title, text }: { icon: "car" | "house"; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg bg-bg-000 px-4 py-7 text-center shadow-group">
      <Icon name={icon} size={20} color="#8F8F8F" />
      <div className="text-[14px] font-medium">{title}</div>
      <div className="text-[13px] text-text-200">{text}</div>
    </div>
  );
}

/** DemoHowAI: a 480 px drawer from the right. */
function HowAiDrawer({ data, onClose }: { data: RoomData | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const example = useRefusalExample(data?.donation?.donationId ?? null);
  const rows: [string, string, string][] = [
    ["1 · AI proposes", "Which shelter gets how many plates, and which volunteer drives", "Model: GPT-4o mini"],
    ["2 · Code checks", "Safety window, shelter needs, volunteer reach, veg-only, no double booking", "A plan that breaks a rule is refused and re-planned"],
    ["3 · Backup", "If the AI does not answer in time, simple rules make the plan", "Marked “Backup planner used”"],
  ];
  return (
    <dialog
      ref={ref}
      aria-labelledby="how-ai-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[480px] max-w-full overflow-y-auto bg-bg-100 p-6 text-text-100 shadow-[-1px_0_0_rgba(255,255,255,0.14),-16px_0_40px_rgba(0,0,0,0.6)] backdrop:bg-black/55"
    >
      <div className="flex flex-col gap-[18px]">
        <div className="flex items-center">
          <h2 id="how-ai-title" className="m-0 text-[18px] font-medium">
            How the AI decides
          </h2>
          <div className="flex-1" />
          <button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer text-[18px] text-text-300 hover:text-text-100">
            ×
          </button>
        </div>
        <p className="m-0 text-[14px] leading-[21px] text-text-200">
          The AI suggests a plan. Plain code then checks every rule before anything is sent to a volunteer.
        </p>
        <div className="rounded-md bg-bg-000 shadow-group">
          {rows.map(([label, title, note], i) => (
            <div key={label}>
              {i > 0 && <div className="h-px bg-line-100" />}
              <div className="px-3.5 py-3">
                <div className="text-[12px] font-medium text-text-300">{label}</div>
                <div className="mt-0.5 text-[15px]">{title}</div>
                <div className="mt-px text-[13px] text-text-200">{note}</div>
              </div>
            </div>
          ))}
        </div>
        {example && (
          <>
            <SubTitle title="Example from this run" />
            <StepFeed steps={[example]} />
          </>
        )}
        <div className="flex gap-3 rounded-md bg-bg-100 px-4 py-3.5 shadow-group">
          <span className="flex-none pt-px">
            <Icon name="info" size={16} color="#A1A1A1" />
          </span>
          <div className="flex flex-col gap-1.5">
            <div className="text-[14px] font-medium">The app cannot inspect food.</div>
            <div className="text-[13px] leading-[19px] text-text-200">
              It relies on the caterer’s cooking time and the “kept hot” check. Travel times are estimates.
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

type EventRow = { eventKey: string; type: string; title: string; detail?: string; time: string };

/** The first step where the code refused the AI's idea, if this run has one. */
function useRefusalExample(donationId: string | null) {
  const [example, setExample] = useState<Parameters<typeof StepFeed>[0]["steps"][number] | null>(null);
  useEffect(() => {
    if (!donationId) return;
    let stop = false;
    fetch(`/api/donations/${encodeURIComponent(donationId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { events?: EventRow[] } | null) => {
        const e = d?.events?.sort((a, b) => a.eventKey.localeCompare(b.eventKey)).find((x) => x.type === "refused");
        if (!stop && e) setExample({ key: e.eventKey, type: "refused", title: e.title, detail: e.detail, time: e.time });
      })
      .catch(() => {});
    return () => {
      stop = true;
    };
  }, [donationId]);
  return example;
}

/** DemoPhone: the control room needs a wide screen. */
function PhoneScreen({
  data,
  time,
  resetting,
  onReset,
}: {
  data: RoomData | null;
  time?: string;
  resetting: boolean;
  onReset: () => void;
}) {
  const trip = data?.trips.find((t) => t.status === "OFFERED") ?? data?.trips[0];
  const shelter =
    data?.shelters.find((s) => s.shelterId === trip?.shelterId) ?? data?.shelters.find((s) => s.shelterId === "sector-19");
  const links: { label: string; title: string; href: string | null }[] = [
    { label: "A · Caterer", title: "Report leftover food", href: "/donate" },
    {
      label: "B · Volunteer",
      title: trip ? `${trip.volunteer.name}'s trip (demo link)` : "No trip yet: report food first",
      href: trip ? `/v/${trip.token}` : null,
    },
    { label: "C · Shelter", title: shelter ? `${shelter.name} (demo link)` : "Shelter (demo link)", href: shelter ? `/s/${shelter.token}` : null },
    { label: "D · Live map", title: "The city tonight", href: "/" },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[52px] flex-none items-center gap-2.5 border-b border-line-100 px-4">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-medium no-underline">
          <Logo />
          Doosri Baraat
        </Link>
        <div className="flex-1" />
        <DemoClock time={time} />
      </header>
      <main className="flex flex-col gap-4 px-5 py-8">
        <h1 className="m-0 text-[24px] leading-[30px] font-medium tracking-[-0.03em]">The control room needs a wide screen</h1>
        <p className="m-0 text-[14px] leading-[21px] text-text-200">
          Open this page on a laptop or desktop to see all four views side by side. On a phone, you can open each view on its own.
        </p>
        <div className="rounded-md bg-bg-000 shadow-group">
          {links.map((l, i) => {
            const body = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium text-text-300">{l.label}</span>
                  <span className="mt-0.5 block text-[15px]">{l.title}</span>
                  <span className="mt-px block truncate text-[13px] text-text-200">{l.href ?? "—"}</span>
                </span>
                {l.href && <Icon name="chevronRight" size={16} color="#8F8F8F" />}
              </>
            );
            return (
              <div key={l.label}>
                {i > 0 && <div className="h-px bg-line-100" />}
                {l.href ? (
                  <Link href={l.href} className="flex items-center gap-3 px-3.5 py-3 no-underline">
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 px-3.5 py-3">{body}</div>
                )}
              </div>
            );
          })}
        </div>
        <AppButton size={48} full loading={resetting && "Resetting…"} onClick={onReset}>
          Reset demo
        </AppButton>
      </main>
    </div>
  );
}
