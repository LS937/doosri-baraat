"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppButton } from "@/components/ui/app-button";
import {
  CheckGroup,
  DemoBadge,
  Field,
  ItemChips,
  NumberInput,
  Segmented,
  SelectInput,
  TimeInput,
} from "@/components/ui/form-parts";
import { Glyph } from "@/components/ui/glyphs";
import { Notice } from "@/components/ui/notice";
import { SafetyCountdown } from "@/components/ui/safety-countdown";
import { Stepper } from "@/components/ui/stepper";
import { PUBLIC_NAV, TopBar } from "@/components/ui/top-bar";
import { useServerNow } from "@/hooks/use-poll";
import type { Draft } from "@/lib/ai/intake";
import { MAX_SERVINGS } from "@/lib/domain/config";
import { safeUntilFor } from "@/lib/domain/safety";
import { resolveCookedAt, resolveReadyAt } from "@/lib/domain/times";
import { deliverBy } from "@/lib/domain/safety";
import { hhmm } from "@/lib/ui/format";
import { cn } from "@/lib/utils";
import { PlanView } from "./plan-view";

type Venue = { venueId: string; name: string };
type Step = "describe" | "confirm" | "manual" | "plan";

const MAX_MESSAGE = 500;
const FSSAI = "https://www.fssai.gov.in/";
const CHILLED_NOTE = "Food that was chilled and then reheated must not go to a shelter. If in doubt, throw it out.";

const EXAMPLES = [
  "200 plates dal and rice left, Sector 17 banquet, cooked at 9, still hot, ready by 11",
  "200 plate dal chawal bacha hai, sector 17 wala hall, 9 baje bana tha, abhi garam hai, 11 baje tak ready",
  "150 plates veg biryani at Sector 34 hall, cooked 9:30 pm, kept hot, ready by 11:30",
];

type Form = {
  items: string[];
  isVeg: boolean | null;
  servings: number | null;
  venueId: string;
  cooked: string;
  ready: string;
  chilled: boolean | null;
  cookedOk: boolean;
  keptHot: boolean;
};

const EMPTY: Form = {
  items: [],
  isVeg: null,
  servings: null,
  venueId: "",
  cooked: "",
  ready: "",
  chilled: null,
  cookedOk: false,
  keptHot: false,
};

// The two boxes start unticked: the caterer ticks them, the model never does.
const fromDraft = (draft: Draft): Form => ({
  ...EMPTY,
  items: draft.items ?? [],
  isVeg: draft.isVeg,
  servings: draft.servings,
  venueId: draft.suggestedVenueId ?? "",
  cooked: draft.cookedAt ? hhmm(draft.cookedAt) : "",
  ready: draft.readyAt ? hhmm(draft.readyAt) : "",
  chilled: draft.wasChilled,
});

const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);

type Problem = { tone: "warn" | "stop"; title: string; text?: string; toForm?: boolean };

const noop = () => () => {};

export function DonateView({
  venues,
  serverNow,
  styleUrl,
  demo,
  initialId,
  embed = false,
}: {
  venues: Venue[];
  serverNow: string;
  styleUrl: string | null;
  demo: boolean;
  initialId: string | null;
  /** Inside the /demo control room: no top bar, and the room hears each step. */
  embed?: boolean;
}) {
  // Server time (demo time in demo mode), ticking in the browser. Before the
  // page is live in the browser, use the server's value so both renders match.
  const [offset] = useState(() => ({ current: new Date(serverNow).getTime() - Date.now() }));
  const ticking = useServerNow(offset);
  const live = useSyncExternalStore(noop, () => true, () => false);
  const now = live ? ticking : new Date(serverNow);

  const [step, setStep] = useState<Step>(initialId ? "plan" : "describe");
  const [donationId, setDonationId] = useState<string | null>(initialId);
  const [message, setMessage] = useState("");
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [tooMany, setTooMany] = useState(false);
  const [paused, setPaused] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  // The control room's step strip follows the caterer's step.
  useEffect(() => {
    if (embed && window.parent !== window) {
      window.parent.postMessage({ type: "doosri:donate-step", step }, window.location.origin);
    }
  }, [embed, step]);

  const here = (id: string | null) =>
    `/donate${id ? `?d=${encodeURIComponent(id)}` : ""}${embed ? `${id ? "&" : "?"}embed=1` : ""}`;

  async function readIt(text = message) {
    if (reading || text.trim().length < 3) return;
    setReading(true);
    setReadError(null);
    setTooMany(false);
    try {
      const response = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.draft) {
        setDraft(data.draft);
        setForm(fromDraft(data.draft));
        setProblem(null);
        setStep("confirm");
      } else if (response.status === 429) {
        setTooMany(true);
      } else if (response.status === 503 || response.status === 502) {
        // Reading is off or failed: the same details, typed by hand.
        setPaused(response.status === 503 ? "Message reading is paused for today." : "Could not read the message.");
        openForm();
      } else {
        setReadError(data.error ?? "Could not read the message. Please try again.");
      }
    } catch {
      setReadError("Could not reach the server. Check your connection and try again.");
    } finally {
      setReading(false);
    }
  }

  function openForm() {
    setDraft(null);
    setForm(EMPTY);
    setProblem(null);
    setStep("manual");
  }

  // The safety maths is the same code the server runs.
  const cookedAt = isTime(form.cooked) ? resolveCookedAt(form.cooked, now) : null;
  const readyAt = isTime(form.ready) ? resolveReadyAt(form.ready, now) : null;
  const safeUntil = cookedAt ? safeUntilFor(cookedAt) : null;
  const ended = safeUntil ? now >= deliverBy(safeUntil) : false;
  const blocked =
    form.chilled === true ? CHILLED_NOTE : draft?.blocked && !draft.wasChilled ? draft.blocked : null;
  const complete =
    form.items.length > 0 &&
    form.isVeg !== null &&
    form.servings !== null &&
    form.servings >= 1 &&
    form.servings <= MAX_SERVINGS &&
    form.venueId !== "" &&
    cookedAt !== null &&
    readyAt !== null &&
    form.chilled !== null &&
    form.cookedOk &&
    form.keptHot;
  const canConfirm = complete && !blocked && !ended && !saving;

  // Red "Please fill this in" only for what the AI could not read.
  const wasMissing = (key: string) => step === "confirm" && Boolean(draft?.missing.includes(key));

  async function confirm() {
    if (!canConfirm || !cookedAt || !readyAt) return;
    setSaving(true);
    setProblem(null);
    try {
      const response = await fetch("/api/donations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          rawMessage: step === "confirm" ? message : "",
          items: form.items,
          isVeg: form.isVeg,
          servings: form.servings,
          venueId: form.venueId,
          cookedAt: cookedAt.toISOString(),
          readyAt: readyAt.toISOString(),
          cookedAtConfirmed: true,
          keptHot: true,
          wasChilled: form.chilled,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 201 && data.donation) {
        const id: string = data.donation.donationId;
        window.history.replaceState(null, "", here(id));
        setDonationId(id);
        setStep("plan");
        startPlan(id);
      } else if (response.status === 429) {
        setProblem({ tone: "warn", title: "Too many requests", text: "Please try again in a while." });
      } else if (response.status === 422) {
        setProblem({ tone: "stop", title: "This food cannot be sent", text: data.error });
      } else {
        setProblem({ tone: "stop", title: "Could not save", text: data.error ?? "Please check the details and try again." });
      }
    } catch {
      setProblem({ tone: "stop", title: "Could not reach the server", text: "Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  async function startPlan(id: string) {
    setRunError(null);
    try {
      const response = await fetch(`/api/donations/${encodeURIComponent(id)}/run`, { method: "POST" });
      // 409: already planning or planned, which is fine.
      if (response.status === 429) setRunError("Too many plans started from this connection. Please wait a moment.");
      else if (!response.ok && response.status !== 409) setRunError("The agent could not start. Please try again.");
    } catch {
      setRunError("Could not reach the server. Please try again.");
    }
  }

  function reportMore() {
    window.history.replaceState(null, "", here(null));
    setDonationId(null);
    setMessage("");
    setDraft(null);
    setForm(EMPTY);
    setPaused(null);
    setReadError(null);
    setTooMany(false);
    setStep("describe");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {!embed && <TopBar time={live ? hhmm(now.toISOString()) : undefined} nav={PUBLIC_NAV} current="/donate" />}
      {step === "plan" && donationId ? (
        <PlanView
          embed={embed}
          id={donationId}
          styleUrl={styleUrl}
          demo={demo}
          runError={runError}
          onRetry={() => startPlan(donationId)}
          onReportMore={reportMore}
        />
      ) : (
        <main className={embed ? "w-full p-3.5" : "mx-auto w-full max-w-[1168px] px-5 pt-6 pb-10 lg:px-6 lg:pt-10"}>
          {step === "describe" ? (
            <Describe
              message={message}
              setMessage={(text) => {
                setMessage(text);
                setReadError(null);
              }}
              reading={reading}
              error={readError}
              tooMany={tooMany}
              onRead={() => readIt()}
              onExample={(text) => {
                setMessage(text);
                setReadError(null);
              }}
              onForm={openForm}
            />
          ) : (
            <Columns
              rightTop={106}
              left={
                <>
                  {step === "manual" && paused && (
                    <Notice title={paused} className="order-first lg:order-none">
                      Please fill in the form instead. Everything else works as usual.
                    </Notice>
                  )}
                  <Stepper current={2} />
                  <h1 className="text-[24px] leading-[30px] font-medium tracking-[-0.03em] lg:text-[28px] lg:leading-[34px]">
                    {step === "manual" ? "Fill in the food details" : "Check the details"}
                  </h1>
                  <p
                    className={cn(
                      "-mt-1 text-[14px] leading-[21px] text-text-200",
                      step === "manual" && "hidden lg:block",
                    )}
                  >
                    {step === "manual"
                      ? "The same details the AI would read from a message. All fields are needed."
                      : "Nothing is sent until you confirm."}
                  </p>
                  {step === "confirm" && draft && draft.warnings.length > 0 && !blocked && (
                    <Warnings warnings={draft.warnings} className="lg:hidden" />
                  )}
                  <FoodForm
                    form={form}
                    set={set}
                    venues={venues}
                    missing={wasMissing}
                    estimate={Boolean(draft?.warnings.some((w) => w.startsWith("The number of plates")))}
                  />
                </>
              }
              right={
                <>
                  <SafetyCountdown
                    safeUntil={safeUntil}
                    now={now}
                    blocked={blocked ? (form.chilled ? "Chilled food cannot be sent, whatever the time." : "This food cannot be sent, whatever the time.") : null}
                  />
                  {blocked ? (
                    <Notice tone="stop" title="This food cannot be sent" link={{ href: FSSAI, label: "Read the FSSAI guidance" }} role="alert">
                      {blocked}
                    </Notice>
                  ) : (
                    step === "confirm" &&
                    draft &&
                    draft.warnings.length > 0 && <Warnings warnings={draft.warnings} className="hidden lg:flex" />
                  )}
                  {problem && (
                    <Notice tone={problem.tone} title={problem.title} role="alert">
                      {problem.text}
                    </Notice>
                  )}
                  <div className="flex flex-col gap-2 lg:flex-row">
                    {!blocked && (
                      <AppButton
                        kind="primary"
                        size={48}
                        className="lg:h-10 lg:text-[14px]"
                        disabled={!canConfirm}
                        loading={saving && "Saving…"}
                        onClick={confirm}
                      >
                        Confirm and find shelters
                      </AppButton>
                    )}
                    <AppButton size={48} className="lg:h-10 lg:text-[14px]" onClick={() => setStep("describe")}>
                      {step === "manual" ? "Back" : "Edit message"}
                    </AppButton>
                  </div>
                  {!blocked && !complete && (
                    <div className="text-[12px] text-text-300">Fill in every field and tick both boxes to continue.</div>
                  )}
                </>
              }
            />
          )}
        </main>
      )}
    </div>
  );
}

/** Desktop: 640 px left, 416 px right, 64 px apart. Phone: one column. */
function Columns({ left, right, rightTop }: { left: ReactNode; right: ReactNode; rightTop: number }) {
  return (
    <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,640px)_416px] lg:items-start lg:justify-between lg:gap-x-16">
      <div className="flex min-w-0 flex-col gap-5">{left}</div>
      <div className="flex flex-col gap-4">
        {/* Desktop: the right column starts level with the card on the left. */}
        <div className="hidden lg:block" style={{ height: rightTop - 16 }} aria-hidden="true" />
        {right}
      </div>
    </div>
  );
}

function Warnings({ warnings, className }: { warnings: string[]; className?: string }) {
  return (
    <Notice tone="warn" title="Please check before you confirm" className={className}>
      {warnings.map((w) => (
        <span key={w} className="block">
          {w}
        </span>
      ))}
    </Notice>
  );
}

function Describe({
  message,
  setMessage,
  reading,
  error,
  tooMany,
  onRead,
  onExample,
  onForm,
}: {
  message: string;
  setMessage: (text: string) => void;
  reading: boolean;
  error: string | null;
  tooMany: boolean;
  onRead: () => void;
  onExample: (text: string) => void;
  onForm: () => void;
}) {
  return (
    <Columns
      rightTop={52}
      left={
        <>
          <Stepper current={1} />
          <h1 className="text-[24px] leading-[30px] font-medium tracking-[-0.03em] lg:text-[28px] lg:leading-[34px]">
            Tell us about the leftover food
          </h1>
          <p className="-mt-1 text-[14px] leading-[21px] text-text-200">
            English, Hindi or Hinglish. Say what food, how many plates, where, when it was cooked, and if it is still
            hot.
          </p>
          <div
            className={cn(
              "flex h-40 flex-col gap-2 rounded-md bg-bg-100 px-3.5 py-3",
              error
                ? "shadow-[inset_0_0_0_1px_var(--red)]"
                : "shadow-[inset_0_0_0_1px_var(--line-control)] focus-within:shadow-[inset_0_0_0_1px_var(--text-100),0_0_0_3px_rgba(255,255,255,0.12)]",
            )}
          >
            <label htmlFor="message" className="sr-only">
              Message about the leftover food
            </label>
            <textarea
              id="message"
              value={message}
              maxLength={MAX_MESSAGE}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onRead();
              }}
              placeholder="200 plates dal and rice left, Sector 17 banquet, cooked at 9, still hot, ready by 11"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? "message-error" : undefined}
              className="min-h-0 flex-1 resize-none bg-transparent text-[15px] leading-[22px] outline-none placeholder:text-text-300"
              style={{ outline: "none" }}
            />
            <div className="flex items-center gap-2">
              <div className="flex-1" />
              <span className="font-mono text-[12px] text-text-300">
                {message.length} / {MAX_MESSAGE}
              </span>
            </div>
          </div>
          {error && (
            <div id="message-error" role="alert" className="-mt-2 flex items-start gap-2 text-[13px] leading-[19px] text-red">
              <span className="pt-0.5">
                <Glyph name="stopped" />
              </span>
              <span>{error}</span>
            </div>
          )}
          <div className="flex flex-col items-stretch gap-4 lg:flex-row lg:items-center">
            <AppButton
              kind="primary"
              size={48}
              className="lg:h-10 lg:text-[14px]"
              loading={reading && "Reading…"}
              disabled={message.trim().length < 3}
              onClick={onRead}
            >
              Read my message
            </AppButton>
            <button type="button" onClick={onForm} className="cursor-pointer text-center text-[14px] text-text-200 underline underline-offset-2 hover:text-text-100">
              Fill in a form instead
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-[12px] font-medium text-text-300">Try an example</div>
            {EXAMPLES.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => onExample(text)}
                className="cursor-pointer rounded-md bg-bg-000 px-3 py-2 text-left text-[13px] leading-[18px] text-text-200 shadow-group hover:bg-bg-200 hover:text-text-100"
              >
                {text}
              </button>
            ))}
          </div>
        </>
      }
      right={
        tooMany ? (
          <Notice tone="warn" title="Too many requests" action={{ label: "Fill in a form instead", onClick: onForm }} role="alert">
            You have sent several messages in a short time. Please try again in a while, or fill in the form instead.
          </Notice>
        ) : (
          <HowItWorks />
        )
      }
    />
  );
}

function HowItWorks() {
  const steps = [
    ["Send one message", "Say what is left. The AI reads it into a short form."],
    ["Check and confirm", "You fix anything it got wrong. Nothing is sent until you confirm."],
    ["Watch the plan", "The agent splits the food across shelters and finds drivers."],
  ];
  return (
    <div className="hidden flex-col gap-4 rounded-lg bg-bg-000 p-5 shadow-group lg:flex">
      <div className="text-[12px] font-medium text-text-300">How it works</div>
      {steps.map(([title, text], i) => (
        <div key={title} className="flex gap-3">
          <span className="grid size-[22px] flex-none place-items-center rounded-full font-mono text-[11px] text-text-200 shadow-[inset_0_0_0_1px_var(--line-control)]">
            {i + 1}
          </span>
          <div>
            <div className="text-[14px] font-medium">{title}</div>
            <div className="mt-0.5 text-[13px] text-text-200">{text}</div>
          </div>
        </div>
      ))}
      <div className="h-px bg-line-100" />
      <div className="text-[12px] leading-[18px] text-text-300">
        The app cannot inspect food. Only send food that was cooked in the last 4 hours and kept hot.{" "}
        <a href={FSSAI} target="_blank" rel="noopener noreferrer" className="text-text-200">
          FSSAI guidance
        </a>
      </div>
    </div>
  );
}

function FoodForm({
  form,
  set,
  venues,
  missing,
  estimate,
}: {
  form: Form;
  set: <K extends keyof Form>(key: K, value: Form[K]) => void;
  venues: Venue[];
  missing: (key: string) => boolean;
  estimate: boolean;
}) {
  const empty = {
    items: form.items.length === 0,
    isVeg: form.isVeg === null,
    servings: form.servings === null,
    pickup: form.venueId === "",
    cookedAt: !isTime(form.cooked),
    readyAt: !isTime(form.ready),
  };
  const m = (key: keyof typeof empty) => missing(key) && empty[key];
  return (
    <div className="flex flex-col gap-[18px] rounded-lg bg-bg-100 p-5 shadow-[0_0_0_1px_var(--line-200)] lg:p-6">
      <Field label="Food items" htmlFor="items" missing={m("items")}>
        <ItemChips id="items" items={form.items} onChange={(v) => set("items", v)} missing={m("items")} />
      </Field>
      <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 sm:gap-3">
        <Field label="Veg or non-veg" hint="Some shelters take veg food only." missing={m("isVeg")}>
          <Segmented
            label="Veg or non-veg"
            value={form.isVeg}
            onChange={(v) => set("isVeg", v)}
            options={[
              { value: true, label: "Veg" },
              { value: false, label: "Non-veg" },
            ]}
            missing={m("isVeg")}
          />
        </Field>
        <Field
          label="Plates (servings)"
          htmlFor="servings"
          hint={estimate ? "This was a guess or a range. Please check." : undefined}
          missing={m("servings")}
        >
          <NumberInput
            id="servings"
            value={form.servings}
            onChange={(v) => set("servings", v)}
            min={1}
            max={MAX_SERVINGS}
            placeholder="e.g. 150"
            missing={m("servings")}
          />
        </Field>
      </div>
      <Field label="Pickup place" htmlFor="venue" badge={<DemoBadge />} missing={m("pickup")}>
        <SelectInput
          id="venue"
          value={form.venueId}
          onChange={(v) => set("venueId", v)}
          options={venues.map((v) => ({ value: v.venueId, label: v.name }))}
          placeholder="Choose a venue"
          missing={m("pickup")}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Cooked at" htmlFor="cooked" missing={m("cookedAt")}>
          <TimeInput id="cooked" value={form.cooked} onChange={(v) => set("cooked", v)} missing={m("cookedAt")} />
        </Field>
        <Field label="Ready for pickup at" htmlFor="ready" missing={m("readyAt")}>
          <TimeInput id="ready" value={form.ready} onChange={(v) => set("ready", v)} missing={m("readyAt")} />
        </Field>
      </div>
      <Field label="Was the food refrigerated or chilled?">
        <Segmented
          label="Was the food refrigerated or chilled?"
          value={form.chilled}
          onChange={(v) => set("chilled", v)}
          options={[
            { value: false, label: "No" },
            { value: true, label: "Yes" },
          ]}
        />
      </Field>
      <CheckGroup
        items={[
          {
            id: "cooked-ok",
            label: "I confirm the cooking time is correct.",
            checked: form.cookedOk,
            onChange: (v) => set("cookedOk", v),
          },
          {
            id: "kept-hot",
            label: "The food has been kept hot (above 60 °C) since cooking.",
            checked: form.keptHot,
            onChange: (v) => set("keptHot", v),
          },
        ]}
      />
    </div>
  );
}
