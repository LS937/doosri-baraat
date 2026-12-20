// The tick Lambda. EventBridge Scheduler runs it every minute; it asks the app
// to time out unanswered offers and re-plan. All the rules live in the app
// (POST /api/internal/tick); this only knocks on the door with the secret.
// Env: TICK_URL, INTERNAL_TICK_SECRET. Runtime: Node.js 22 (built-in fetch).
export const handler = async () => {
  const response = await fetch(process.env.TICK_URL, {
    method: "POST",
    headers: { "x-internal-secret": process.env.INTERNAL_TICK_SECRET ?? "" },
    signal: AbortSignal.timeout(55_000),
  });
  const body = await response.text();
  console.log(response.status, body.slice(0, 500));
  // A failed tick needs no retry: the next one runs in a minute.
  if (!response.ok) throw new Error(`Tick failed with ${response.status}`);
  return { status: response.status };
};
