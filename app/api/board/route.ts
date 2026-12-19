import { getBoard } from "@/lib/db/board";
import { getNow } from "@/lib/db/clock";

/** Map data and totals for tonight. Public: no tokens or phone numbers. */
export async function GET() {
  return Response.json(await getBoard(await getNow()));
}
