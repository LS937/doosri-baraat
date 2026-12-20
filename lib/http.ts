// Small helpers shared by the API routes.
import { timingSafeEqual } from "node:crypto";

/** Internal routes (health, tick) need the shared secret in x-internal-secret. */
export function hasInternalSecret(request: Request) {
  const expected = Buffer.from(process.env.INTERNAL_TICK_SECRET ?? "");
  const given = Buffer.from(request.headers.get("x-internal-secret") ?? "");
  return expected.length > 0 && expected.length === given.length && timingSafeEqual(expected, given);
}

const MAX_BODY_BYTES = 10_000;

/**
 * The visitor's address, used for the spam limits.
 *
 * Each proxy in front of the app appends the address it saw to
 * x-forwarded-for, so anything the visitor sent comes first and cannot be
 * trusted. The real address is the one just before the hops our hosting adds.
 * On Amplify (checked 18 Dec 2026) that is 3 hops: CDN, then two internal
 * servers, so set TRUSTED_PROXY_HOPS=3 there. Locally it is 0.
 */
export function clientIp(request: Request): string {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS) || 0;
  const parts = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const ip = parts.at(-(hops + 1)) ?? parts[0] ?? request.headers.get("x-real-ip");
  return ip ? groupIpv6(ip) : "unknown";
}

/** One IPv6 user often owns a whole /64 network, so count it as one visitor. */
function groupIpv6(ip: string) {
  if (!ip.includes(":")) return ip;
  const [head] = ip.split("::");
  const blocks = ip.includes("::") ? head.split(":") : ip.split(":");
  return `${[...blocks, "0", "0", "0", "0"].slice(0, 4).join(":")}::/64`;
}

/** Reads a JSON body, refusing anything large. Returns null if unreadable. */
export async function readJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export const tooMany = (message = "Too many requests. Please try again in a while.") =>
  Response.json({ error: message }, { status: 429 });
