import { runTick } from "@/lib/actions/tick";
import { getNow } from "@/lib/db/clock";
import { hasInternalSecret } from "@/lib/http";

// Called every minute by the tick Lambda (EventBridge Scheduler). Times out
// unanswered offers and re-plans. Needs the secret header.
export async function POST(request: Request) {
  if (!hasInternalSecret(request)) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  const result = await runTick(await getNow());
  if (result.timedOut > 0) console.log("Tick", JSON.stringify(result));
  return Response.json({ ok: true, ...result });
}
