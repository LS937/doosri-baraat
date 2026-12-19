// Status glyphs and line icons, copied path for path from the design's parts
// sheet (design-reference/PartsSheet.dc.html). 24 x 24 view box everywhere.

import type { ReactNode, SVGProps } from "react";

type GlyphProps = { size?: number; className?: string };

const svg = (size: number, className: string | undefined, children: ReactNode) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={className}
    style={{ flex: "none" }}
  >
    {children}
  </svg>
);

export type GlyphName =
  | "waiting"
  | "accepted"
  | "progress"
  | "done"
  | "received"
  | "stopped"
  | "declined"
  | "noReply";

const CHECK = "m8.5 12.2 2.4 2.3 4.6-4.8";

/** The 14 px circle glyphs. Status is always a glyph plus a word. */
export function Glyph({ name, size = 14, className }: GlyphProps & { name: GlyphName }) {
  switch (name) {
    case "waiting":
      return svg(
        size,
        className,
        <circle cx="12" cy="12" r="8" fill="none" stroke="#8F8F8F" strokeWidth="1.8" strokeDasharray="2.6 2.6" />,
      );
    case "accepted":
      return svg(
        size,
        className,
        <>
          <circle cx="12" cy="12" r="8" fill="none" stroke="#E5A54B" strokeWidth="1.8" />
          <path d="M12 7a5 5 0 0 1 0 10z" fill="#E5A54B" />
        </>,
      );
    case "progress":
      return svg(
        size,
        className,
        <>
          <circle cx="12" cy="12" r="8" fill="none" stroke="#E5A54B" strokeWidth="1.8" />
          <path d="M12 7a5 5 0 1 1-5 5h5z" fill="#E5A54B" />
        </>,
      );
    case "done":
    case "received":
      return svg(
        size,
        className,
        <>
          <circle cx="12" cy="12" r="9" fill={name === "done" ? "#EDEDED" : "#62C073"} />
          <path d={CHECK} fill="none" stroke="#000" strokeWidth="1.8" strokeLinecap="round" />
        </>,
      );
    case "stopped":
      return svg(
        size,
        className,
        <>
          <circle cx="12" cy="12" r="9" fill="#FF6166" />
          <path d="M12 8v4.5M12 15.8h.01" stroke="#000" strokeWidth="2" strokeLinecap="round" />
        </>,
      );
    case "declined":
      return svg(
        size,
        className,
        <>
          <circle cx="12" cy="12" r="9" fill="#8F8F8F" opacity="0.5" />
          <path d="m9.5 9.5 5 5M14.5 9.5l-5 5" stroke="#000" strokeWidth="1.8" strokeLinecap="round" />
        </>,
      );
    case "noReply":
      return <Icon name="clock" size={size} color="#8F8F8F" className={className} />;
  }
}

/** The big round check on "received" screens (40 px in the design). */
export function BigCheck({ size = 40 }: { size?: number }) {
  return svg(
    size,
    undefined,
    <>
      <circle cx="12" cy="12" r="10" fill="#62C073" />
      <path d="m8 12.3 2.8 2.7 5.2-5.4" fill="none" stroke="#000" strokeWidth="1.8" strokeLinecap="round" />
    </>,
  );
}

export type IconName =
  | "shield"
  | "alert"
  | "house"
  | "car"
  | "scooter"
  | "box"
  | "clock"
  | "directions"
  | "phone"
  | "info"
  | "linkBroken"
  | "wifiOff"
  | "mic"
  | "chevronDown"
  | "chevronRight";

const ICON_PATHS: Record<IconName, ReactNode> = {
  shield: <path d="M12 3 4.5 6v6c0 4.6 3.2 7.8 7.5 9 4.3-1.2 7.5-4.4 7.5-9V6z" />,
  alert: (
    <>
      <path d="M10.3 4.2 2.6 18a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4M12 17h.01" />
    </>
  ),
  house: <path d="M3.5 10.5 12 4l8.5 6.5V20h-17z" />,
  car: (
    <>
      <path d="M4 16v-3.5L6 7h12l2 5.5V16z" />
      <path d="M4 12.5h16" />
      <circle cx="7.5" cy="16.5" r="1.6" />
      <circle cx="16.5" cy="16.5" r="1.6" />
    </>
  ),
  scooter: (
    <>
      <circle cx="6" cy="17" r="2.5" />
      <circle cx="18" cy="17" r="2.5" />
      <path d="M8.5 17h7l2-6h-4l-2-4H9" />
      <path d="M14 7h3" />
    </>
  ),
  box: (
    <>
      <path d="M20.5 8 12 3.5 3.5 8v8L12 20.5l8.5-4.5z" />
      <path d="M3.5 8 12 12.5 20.5 8M12 12.5v8" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  directions: <path d="M12 2.5 20 21l-8-4.5L4 21z" />,
  phone: (
    <path d="M5 3.5h3l1.8 4.5-2.3 1.4a10.5 10.5 0 0 0 7.1 7.1l1.4-2.3 4.5 1.8v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 3 5.5a2 2 0 0 1 2-2z" />
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  linkBroken: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      <path d="m4 4 16 16" />
    </>
  ),
  wifiOff: (
    <>
      <path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0" />
      <circle cx="12" cy="19" r="1" />
      <path d="m3 3 18 18" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </>
  ),
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
};

/** 1.5 px stroke line icons. */
export function Icon({
  name,
  size = 14,
  color = "currentColor",
  className,
  ...rest
}: { name: IconName; size?: number; color?: string } & Omit<SVGProps<SVGSVGElement>, "name">) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flex: "none" }}
      {...rest}
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

/** The app's logo mark: a circle with a marigold arc. */
export function Logo({ size = 18 }: { size?: number }) {
  return svg(
    size,
    undefined,
    <>
      <circle cx="12" cy="12" r="10" fill="none" stroke="#EDEDED" strokeWidth="1.5" />
      <path d="M5 15c2.5-3 4.5-4.5 7-4.5s4.5 1.5 7 4.5" fill="none" stroke="#E5A54B" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="10.5" r="1.6" fill="#E5A54B" />
    </>,
  );
}
