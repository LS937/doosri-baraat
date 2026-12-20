"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppButton, buttonClass } from "@/components/ui/app-button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ToastView, useToast } from "@/components/ui/app-toast";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Glyph, Icon, type IconName } from "@/components/ui/glyphs";
import { Logo } from "@/components/ui/Logo";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Notice } from "@/components/ui/notice";
import { TRIP_STATUS } from "@/components/ui/status-chip";
import { StepFeed } from "@/components/ui/step-feed";
import { NetworkState, NotFoundState, TooManyState } from "@/components/ui/state-screen";
import { DemoClock, PUBLIC_NAV, TopBar } from "@/components/ui/top-bar";
import { usePoll, useServerNow } from "@/hooks/use-poll";
import type { AssignmentStatus, DonationStatus, Vehicle } from "@/lib/domain/types";
import { hhmm, itemsLabel } from "@/lib/ui/format";
import { cn } from "@/lib/utils";

// /demo: a guided walk through the app, in the app's own order. Each step
// opens a real page in a new tab; this page watches the data and turns the
// step's ring green when it is done. The next step gets the white ring.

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
  donation: {
    donationId: string;
    status: DonationStatus;
    servings: number;
    items: string[];
    pickupName: string;
  } | null;
  trips: RoomTrip[];
  shelters: { shelterId: string; name: string; area: string; token: string }[];
};

type StepLink = { label: string; href: string; icon: IconName; meta?: ReactNode };
type StepView = {
  title: string;
  text: ReactNode;
  done: boolean;
  /** One line under the title once the step is done. */
  doneText?: string;
  links: StepLink[];
};

/** Built so far. SNS (SMS) and EventBridge + Lambda join when they are built. */
const AWS_PARTS = ["Amplify", "DynamoDB", "Amazon Location"];

const ENDED: AssignmentStatus[] = ["DECLINED", "TIMED_OUT"];
const ARRIVED: AssignmentStatus[] = ["DELIVERED", "RECEIVED"];

export function ControlRoom() {
  const { state, refresh, offset } = usePoll<RoomData>("/api/demo");
  const now = useServerNow(offset);
  const { toast, show } = useToast();
  const data = state.kind === "ready" ? state.data : null;
  const [howOpen, setHowOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function reset() {
    setResetOpen(false);
    setResetting(true);
    try {
      const response = await fetch("/api/demo/reset", { method: "POST" });
      if (response.status === 429) show("Too many resets. Please try again in a while.", "stop");
      else if (!response.ok) show("Could not restart the story. Please try again.", "stop");
      else show("Story restarted. The clock is back at 22:45.");
    } catch {
      show("Could not reach the server. Please try again.", "stop");
    } finally {
      await refresh();
      setResetting(false);
    }
  }

  if (state.kind === "notFound" || state.kind === "tooMany" || state.kind === "offline") {
    return (
      <div className="flex min-h-dvh flex-col">
        <TopBar nav={PUBLIC_NAV} current="/demo" />
        {state.kind === "notFound" ? (
          <NotFoundState />
        ) : state.kind === "tooMany" ? (
          <TooManyState onRetry={refresh} />
        ) : (
          <NetworkState onRetry={refresh} />
        )}
      </div>
    );
  }

  const time = data ? hhmm(now.toISOString()) : undefined;
  const steps = data ? buildSteps(data) : [];
  const current = steps.findIndex((s) => !s.done);
  const status = data?.donation?.status;
  const allDone = status === "COMPLETED";
  const stuck = status === "NEEDS_HUMAN" || status === "EXPIRED";

  const resetButton = (
    <AppButton size={32} loading={resetting && "Resetting…"} onClick={() => setResetOpen(true)}>
      Restart story
    </AppButton>
  );
  const howButton = (
    <button type="button" onClick={() => setHowOpen(true)} className="cursor-pointer text-[13px] text-text-200 underline-offset-2 hover:text-text-100 hover:underline">
      How the AI decides
    </button>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top bar and the live-map strip stay on screen while the steps scroll. */}
      <div className="sticky top-0 z-20 bg-bg-000">
      <header className="flex h-[52px] flex-none items-center gap-3 border-b border-line-100 px-4 lg:h-14 lg:px-5">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-medium no-underline">
          <Logo size={28} className="size-6 lg:size-7" />
          Doosri Baraat
        </Link>
        <span className="hidden text-text-300 lg:inline">/</span>
        <span className="hidden text-[15px] font-medium lg:inline">See how it works</span>
        <div className="flex-1" />
        <span className="hidden lg:inline">{howButton}</span>
        <DemoClock time={time} />
        <span className="hidden lg:inline-flex">{resetButton}</span>
      </header>
      <div className="border-b border-line-100">
        <div className="mx-auto flex h-12 w-full max-w-[720px] items-center gap-3 px-5">
          <span className="text-[13px] text-text-200">
            {data ? (
              <>
                <span className="font-mono text-[14px] text-text-100">{steps.filter((s) => s.done).length}</span> of{" "}
                <span className="font-mono text-[14px] text-text-100">{steps.length}</span> steps done
              </>
            ) : (
              "Loading…"
            )}
          </span>
          <div className="flex-1" />
          <LiveMapButton />
        </div>
      </div>
      </div>

      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-5 px-5 pt-8 pb-12 lg:pt-12">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-[24px] leading-[30px] font-medium tracking-[-0.03em] lg:text-[28px] lg:leading-[34px]">
            One night, one donation
          </h1>
          <p className="m-0 text-[14px] leading-[21px] text-text-200">
            Follow the steps in order. Each one opens a real page in a new tab: the caterer, a volunteer, a shelter.
            Keep this page open: it ticks each step off as it happens. Every person and place here is demo data.
          </p>
          <div className="mt-1 flex items-center gap-4 lg:hidden">
            {resetButton}
            {howButton}
          </div>
        </div>

        {allDone && (
          <Notice tone="ok" title={`All ${data?.donation?.servings ?? ""} plates delivered and received.`} role="status">
            That is the whole story. Restart the story to run it again.
          </Notice>
        )}
        {stuck && (
          <Notice tone="stop" title={status === "EXPIRED" ? "Safety window ended" : "Needs a person"} role="alert">
            The agent stopped this donation and asked for a coordinator. Open the caterer page to see why, or restart the
            story to start again.
          </Notice>
        )}

        {!data ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[104px] rounded-lg bg-bg-100 shadow-group" />
            ))}
          </div>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {steps.map((step, i) => (
              <StepCard key={step.title} n={i + 1} step={step} state={step.done ? "done" : i === current ? "current" : "next"} />
            ))}
          </ol>
        )}
      </main>

      <footer className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-100 px-5 py-2.5 text-[12px] text-text-300">
        <span className="font-medium text-text-200">Built on AWS</span>
        {AWS_PARTS.map((part) => (
          <span key={part}>{part}</span>
        ))}
        <div className="flex-1" />
        <span>AI: OpenAI GPT-4o mini · every rule checked by plain code</span>
      </footer>

      <ConfirmSheet
        open={resetOpen}
        title="Restart the story?"
        text={
          <>
            This restores all demo data and restarts the clock at <span className="font-mono">22:45</span>. Donations,
            trips and confirmations from this run are cleared.
          </>
        }
        confirmLabel="Restart story"
        cancelLabel="Cancel"
        onCancel={() => setResetOpen(false)}
        onConfirm={reset}
      />
      {howOpen && <HowAiDrawer data={data} onClose={() => setHowOpen(false)} />}
      <ToastView toast={toast} />
    </div>
  );
}

/** The app's own order: report, plan, reply, deliver, confirm. */
function buildSteps({ donation: d, trips, shelters }: RoomData): StepView[] {
  const live = trips.filter((t) => !ENDED.includes(t.status));
  const offered = live.filter((t) => t.status === "OFFERED");
  const placed = live.filter((t) => t.status !== "OFFERED").reduce((sum, t) => sum + t.servings, 0);
  const refused = trips.filter((t) => ENDED.includes(t.status));
  const planned = !!d && trips.length > 0 && d.status !== "PLANNING" && d.status !== "CONFIRMED";
  const replied = planned && offered.length === 0 && placed >= (d?.servings ?? Infinity);
  const delivered = replied && live.every((t) => ARRIVED.includes(t.status));
  const tokenOf = (shelterId: string) => shelters.find((s) => s.shelterId === shelterId);
  const tripMeta = (t: RoomTrip) => (
    <span className="flex items-center gap-1.5">
      <Glyph name={TRIP_STATUS[t.status].glyph} />
      {TRIP_STATUS[t.status].label}
    </span>
  );
  const plan = d ? `/donate?d=${encodeURIComponent(d.donationId)}` : "/donate";

  return [
    {
      title: "Report the leftover food",
      text: "Open the caterer page and tap the first example. The AI fills in a short form: check it, tick both boxes and confirm.",
      done: !!d,
      doneText: d ? `${d.servings} plates of ${itemsLabel(d.items).toLowerCase()} from ${d.pickupName}.` : undefined,
      links: [{ label: "Caterer page", href: plan, icon: "box", meta: "Describe the food and confirm it" }],
    },
    {
      title: "Watch the agent plan",
      text: "On the caterer page, the agent checks the safety window, finds shelters that can take the food in time, and offers trips to volunteers.",
      done: planned,
      doneText: planned
        ? `${trips.length} trip${trips.length === 1 ? "" : "s"} offered: ${trips
            .map((t) => `${t.servings} plates to ${t.shelterArea}`)
            .join(", ")}.`
        : undefined,
      links: [{ label: "The agent's plan", href: plan, icon: "box", meta: "Live steps, trips and the safety window" }],
    },
    {
      title: "A volunteer replies",
      text: (
        <>
          Open an offer. Press <q>Can&apos;t do it</q> to watch the agent re-plan and offer the trip to someone else, or
          press <q>Accept trip</q>.
        </>
      ),
      done: replied,
      doneText: replied
        ? refused.length
          ? `${refused.map((t) => t.volunteer.name).join(" and ")} said no, so the agent found someone else. Every plate has a volunteer.`
          : "Every plate has a volunteer."
        : undefined,
      links: offered.map((t) => ({
        label: `${t.volunteer.name}'s offer`,
        icon: t.volunteer.vehicle === "scooter" ? "scooter" : "car",
        href: `/v/${encodeURIComponent(t.token)}`,
        meta: `${t.servings} plates → ${t.shelterArea}`,
      })),
    },
    {
      title: "Pick up and deliver",
      text: "Open each volunteer's trip and press “Picked up”, then “Delivered”.",
      done: delivered,
      doneText: delivered ? "All the food reached the shelters." : undefined,
      links: (replied ? live : []).map((t) => ({
        label: `${t.volunteer.name}'s trip`,
        icon: t.volunteer.vehicle === "scooter" ? "scooter" : "car",
        href: `/v/${encodeURIComponent(t.token)}`,
        meta: tripMeta(t),
      })),
    },
    {
      title: "The shelter confirms",
      text: "Each shelter has its own private link. Open it, count the plates and press “Confirm received”.",
      done: d?.status === "COMPLETED",
      doneText: d?.status === "COMPLETED" ? "Every shelter confirmed what it received." : undefined,
      links: (delivered ? live : []).flatMap((t) => {
        const shelter = tokenOf(t.shelterId);
        return shelter
          ? [{ label: shelter.name, icon: "house" as const, href: `/s/${encodeURIComponent(shelter.token)}`, meta: tripMeta(t) }]
          : [];
      }),
    },
  ];
}

/** Opens the public live map in a new tab; the tooltip says what it shows. */
function LiveMapButton() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <a href="/" target="_blank" rel="noopener noreferrer" className={buttonClass({ kind: "primary", size: 32 })} />
        }
      >
        View live map
        <Icon name="chevronRight" size={14} color="currentColor" />
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="max-w-[260px] text-[12px] leading-[17px]">
        Opens the public map in a new tab: tonight&apos;s pickups, shelters and every trip, updating live. Lines turn
        green as food arrives.
      </TooltipContent>
    </Tooltip>
  );
}

type CardState = "done" | "current" | "next";

function StepCard({ n, step, state }: { n: number; step: StepView; state: CardState }) {
  return (
    <li
      aria-current={state === "current" ? "step" : undefined}
      className={cn(
        "flex gap-4 rounded-lg bg-bg-100 p-4 transition-shadow duration-300 lg:p-5",
        state === "done" && "shadow-ok",
        state === "current" && "shadow-[0_0_0_1px_var(--text-100)]",
        state === "next" && "shadow-group",
      )}
    >
      <span className="flex-none pt-px">
        {state === "done" ? (
          <span className="grid size-6 place-items-center">
            <Glyph name="received" size={20} />
          </span>
        ) : (
          <span
            className={cn(
              "grid size-6 place-items-center rounded-full font-mono text-[12px]",
              state === "current" ? "bg-marigold font-semibold text-text-inverse" : "text-text-300 shadow-[inset_0_0_0_1px_var(--line-control)]",
            )}
          >
            {n}
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <h2 className={cn("m-0 text-[15px] leading-6 font-medium", state === "next" && "text-text-300")}>{step.title}</h2>
        {state === "done" && step.doneText ? (
          <p className="m-0 text-[14px] leading-[21px] text-text-200">{step.doneText}</p>
        ) : (
          <p className={cn("m-0 text-[14px] leading-[21px]", state === "next" ? "text-text-300" : "text-text-200")}>{step.text}</p>
        )}
        {state !== "next" && step.links.length > 0 && (
          // shadcn Item list inside the app's row group: quiet rows, one per page.
          <ItemGroup className="mt-2 gap-0 overflow-hidden rounded-md bg-bg-000 shadow-group">
            {step.links.map((link, i) => (
              <Item
                key={link.href + link.label}
                role="listitem"
                size="sm"
                render={<a href={link.href} target="_blank" rel="noopener noreferrer" />}
                className={cn(
                  "rounded-none border-0 px-3.5 py-2.5 text-text-100 no-underline hover:bg-bg-200 [a]:hover:bg-bg-200",
                  i > 0 && "border-t border-line-100",
                )}
              >
                <ItemMedia className="grid size-8 place-items-center rounded-full bg-bg-300">
                  <Icon name={link.icon} size={15} color="#A1A1A1" />
                </ItemMedia>
                <ItemContent className="min-w-0 gap-0.5">
                  <ItemTitle className="text-[14px] font-medium">{link.label}</ItemTitle>
                  {link.meta && (
                    <ItemDescription className="flex items-center gap-1.5 text-[13px] text-text-200">{link.meta}</ItemDescription>
                  )}
                </ItemContent>
                <ItemActions className="gap-1 text-[13px] text-text-200 group-hover/item:text-text-100">
                  Open
                  <Icon name="chevronRight" size={14} color="currentColor" />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </div>
    </li>
  );
}

function SubTitle({ title }: { title: string }) {
  return <h3 className="m-0 text-[13px] font-medium">{title}</h3>;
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
