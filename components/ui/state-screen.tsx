"use client";

import { useEffect, useState } from "react";
import { AppButton, LinkButton } from "./app-button";
import { Icon } from "./glyphs";

// Full-page states: 404, 429 and "could not reach the server".
// Phone: 96 px from the top, 20 px sides, 48 px full-width button.
// Desktop: a 560 px column, 160 px from the top, 40 px button.

function Shell({
  code,
  icon,
  title,
  text,
  action,
}: {
  code?: string;
  icon: "linkBroken" | "clock" | "wifiOff";
  title: string;
  text: string;
  action: React.ReactNode;
}) {
  return (
    <main className="px-5 pt-24 pb-8 lg:mx-auto lg:w-[560px] lg:px-0 lg:pt-40">
      <div className="flex flex-col items-start gap-3">
        {code && <div className="font-mono text-[13px] text-text-300">{code}</div>}
        <Icon name={icon} size={28} color="#A1A1A1" />
        <h1 className="m-0 text-[24px] leading-[30px] font-medium tracking-[-0.03em]">{title}</h1>
        <p className="m-0 text-[15px] leading-[22px] text-text-200">{text}</p>
        <div className="mt-2 flex w-full gap-2 lg:w-auto">{action}</div>
      </div>
    </main>
  );
}

export function NotFoundState() {
  return (
    <Shell
      code="404"
      icon="linkBroken"
      title="This link is not valid or has expired."
      text="Volunteer and shelter links are private and can stop working after the night is over. Ask the coordinator for a new link."
      action={
        <>
          <LinkButton href="/" kind="primary" size={48} full className="lg:hidden">
            Go to the live map
          </LinkButton>
          <LinkButton href="/" kind="primary" size={40} className="hidden lg:inline-flex">
            Go to the live map
          </LinkButton>
        </>
      }
    />
  );
}

export function NetworkState({
  onRetry,
  text = "Check your internet connection. This page will keep trying by itself.",
}: {
  onRetry: () => void;
  text?: string;
}) {
  return (
    <Shell
      icon="wifiOff"
      title="We could not reach the server."
      text={text}
      action={
        <AppButton size={48} full onClick={onRetry} className="lg:h-10 lg:w-auto">
          Retry now
        </AppButton>
      }
    />
  );
}

/** "Try again in 0:28", counting down, then a working button. */
export function TooManyState({ seconds = 30, onRetry }: { seconds?: number; onRetry: () => void }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  const label = `Try again in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <Shell
      code="429"
      icon="clock"
      title="Too many requests. Please try again in a while."
      text={`You can try again in about ${seconds} seconds. Nothing you entered was lost.`}
      action={
        <AppButton
          kind="primary"
          size={48}
          full
          disabled={left > 0}
          onClick={onRetry}
          className="lg:h-10 lg:w-auto"
        >
          {left > 0 ? label : "Try again"}
        </AppButton>
      }
    />
  );
}
