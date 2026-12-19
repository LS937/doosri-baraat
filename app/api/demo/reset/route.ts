import { allowVisitor } from "@/lib/db/limits";
import { resetDemo } from "@/lib/demo/reset";
import { isDemoMode } from "@/lib/domain/clock";
import { clientIp, tooMany } from "@/lib/http";

/** "Reset demo": restores the seed data and restarts the clock at 22:45. Demo mode only. */
export async function POST(request: Request) {
  if (!isDemoMode()) return Response.json({ error: "Not found" }, { status: 404 });
  if (!(await allowVisitor("demoReset", clientIp(request)))) return tooMany();
  const result = await resetDemo();
  return Response.json({ ok: true, demoTime: result.demoTime.toISOString() });
}
