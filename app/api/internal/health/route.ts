import { ScanCommand } from "@aws-sdk/lib-dynamodb";
import { generateText } from "ai";
import { model, modelId } from "@/lib/ai/model";
import { db, tables } from "@/lib/db/client";
import { clientIp, hasInternalSecret } from "@/lib/http";

// Proves that the deployed app can reach DynamoDB and OpenAI.
// Needs the secret header, because every call spends OpenAI credits.

async function check(name: string, run: () => Promise<string>) {
  try {
    return { ok: true, detail: await run() };
  } catch (error) {
    // Full error goes to the server log only.
    console.error(`Health check failed: ${name}`, error);
    return { ok: false, detail: error instanceof Error ? error.name : "Error" };
  }
}

export async function GET(request: Request) {
  if (!hasInternalSecret(request)) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }

  // ?check=visitor shows which address the spam limits use. No DynamoDB or AI call.
  if (new URL(request.url).searchParams.get("check") === "visitor") {
    return Response.json({
      visitor: clientIp(request),
      forwardedFor: request.headers.get("x-forwarded-for"),
    });
  }

  const [dynamodb, openai] = await Promise.all([
    check("dynamodb", async () => {
      const result = await db.send(
        new ScanCommand({ TableName: tables.donations, Limit: 1 }),
        { abortSignal: AbortSignal.timeout(10_000) },
      );
      return `Read ${tables.donations}, ${result.Count ?? 0} item(s)`;
    }),
    check("openai", async () => {
      const { text } = await generateText({
        model,
        prompt: "Reply with the single word: ready",
        maxOutputTokens: 16,
        maxRetries: 1,
        timeout: 15_000,
      });
      return `${modelId} replied: ${text.trim()}`;
    }),
  ]);

  const ok = dynamodb.ok && openai.ok;
  return Response.json({ ok, dynamodb, openai }, { status: ok ? 200 : 503 });
}
