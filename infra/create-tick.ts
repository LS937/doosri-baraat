// Sets up the every-minute timeout check. Safe to run again (updates in place).
//   EventBridge Scheduler (rate 1 minute) -> Lambda doosri-baraat-tick
//     -> POST <app>/api/internal/tick with the x-internal-secret header
// Uses the signed-in AWS CLI and INTERNAL_TICK_SECRET from .env.local.
// Cost: within the free tiers (about 43,000 runs a month).
//
// Run:  bun infra/create-tick.ts https://<your-app-url>
// Stop: bun infra/create-tick.ts --off      (pauses the schedule; --on resumes)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const region = process.env.APP_REGION ?? "ap-south-1";
const name = "doosri-baraat-tick";
const lambdaRole = `${name}-lambda`;
const schedulerRole = `${name}-scheduler`;

function aws(...args: string[]) {
  return execFileSync("aws", [...args, "--region", region, "--output", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
const json = (text: string) => (text ? JSON.parse(text) : {});
const exists = (run: () => unknown) => {
  try {
    run();
    return true;
  } catch (error) {
    if (/NotFound|NoSuchEntity/.test(String(error))) return false;
    throw error;
  }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A zip holding one uncompressed file. No outside tool, so it works on any machine. */
function zipOneFile(name: string, data: Buffer) {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  crc = ~crc >>> 0;
  const file = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(file.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(0x031e, 4); // made by Unix, so the mode below counts
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(file.length, 28);
  central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // a readable file
  const centralStart = local.length + file.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + file.length, 12);
  end.writeUInt32LE(centralStart, 16);
  return Buffer.concat([local, file, data, central, file, end]);
}

const account = json(aws("sts", "get-caller-identity")).Account as string;
const functionArn = `arn:aws:lambda:${region}:${account}:function:${name}`;

// --off / --on: pause or resume the schedule only.
const toggle = process.argv[2];
if (toggle === "--off" || toggle === "--on") {
  const current = json(aws("scheduler", "get-schedule", "--name", name));
  aws(
    "scheduler", "update-schedule",
    "--name", name,
    "--schedule-expression", current.ScheduleExpression,
    "--flexible-time-window", JSON.stringify(current.FlexibleTimeWindow),
    "--target", JSON.stringify(current.Target),
    "--state", toggle === "--off" ? "DISABLED" : "ENABLED",
  );
  console.log(`Schedule ${name} is now ${toggle === "--off" ? "paused" : "running"}.`);
  process.exit(0);
}

const appUrl = toggle?.replace(/\/+$/, "");
if (!appUrl?.startsWith("https://")) {
  console.error("Usage: bun infra/create-tick.ts https://<your-app-url>   (or --off / --on)");
  process.exit(1);
}
const secret = process.env.INTERNAL_TICK_SECRET ?? "";
if (secret.length < 32) {
  console.error("INTERNAL_TICK_SECRET in .env.local must be a long random string.");
  process.exit(1);
}

/** Creates the role, or refreshes its trust policy, then sets its one inline policy. */
function role(roleName: string, service: string, policy: object) {
  const trust = JSON.stringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Principal: { Service: service },
        Action: "sts:AssumeRole",
        Condition: { StringEquals: { "aws:SourceAccount": account } },
      },
    ],
  });
  if (exists(() => aws("iam", "get-role", "--role-name", roleName))) {
    aws("iam", "update-assume-role-policy", "--role-name", roleName, "--policy-document", trust);
  } else {
    aws("iam", "create-role", "--role-name", roleName, "--assume-role-policy-document", trust);
    console.log(`Created role ${roleName}`);
  }
  aws("iam", "put-role-policy", "--role-name", roleName, "--policy-name", "access", "--policy-document", JSON.stringify(policy));
  return `arn:aws:iam::${account}:role/${roleName}`;
}

// 1. The Lambda may only write its own logs.
const logGroup = `arn:aws:logs:${region}:${account}:log-group:/aws/lambda/${name}`;
const lambdaRoleArn = role(lambdaRole, "lambda.amazonaws.com", {
  Version: "2012-10-17",
  Statement: [
    { Effect: "Allow", Action: "logs:CreateLogGroup", Resource: `${logGroup}:*` },
    { Effect: "Allow", Action: ["logs:CreateLogStream", "logs:PutLogEvents"], Resource: `${logGroup}:log-stream:*` },
  ],
});

// 2. The Lambda: zip index.mjs and upload.
const work = mkdtempSync(join(tmpdir(), "tick-"));
const zip = join(work, "tick.zip");
writeFileSync(zip, zipOneFile("index.mjs", readFileSync(fileURLToPath(new URL("./tick-lambda/index.mjs", import.meta.url)))));
const envFile = join(work, "env.json");
writeFileSync(envFile, JSON.stringify({ Variables: { TICK_URL: `${appUrl}/api/internal/tick`, INTERNAL_TICK_SECRET: secret } }));

try {
  if (exists(() => aws("lambda", "get-function", "--function-name", name))) {
    aws("lambda", "update-function-code", "--function-name", name, "--zip-file", `fileb://${zip}`);
    aws("lambda", "wait", "function-updated-v2", "--function-name", name);
    aws("lambda", "update-function-configuration", "--function-name", name, "--environment", `file://${envFile}`);
    console.log(`Updated Lambda ${name}`);
  } else {
    // A new role takes a few seconds to be usable by Lambda.
    for (let attempt = 1; ; attempt++) {
      try {
        aws(
          "lambda", "create-function",
          "--function-name", name,
          "--runtime", "nodejs22.x",
          "--handler", "index.handler",
          "--role", lambdaRoleArn,
          "--zip-file", `fileb://${zip}`,
          "--timeout", "60",
          "--memory-size", "128",
          "--environment", `file://${envFile}`,
          "--description", "Doosri Baraat: every-minute timeout check",
        );
        break;
      } catch (error) {
        if (attempt >= 6 || !String(error).includes("cannot be assumed")) throw error;
        await sleep(5000);
      }
    }
    console.log(`Created Lambda ${name}`);
  }
  aws("lambda", "wait", "function-updated-v2", "--function-name", name);
  // No automatic retries: the next tick is a minute away.
  aws("lambda", "put-function-event-invoke-config", "--function-name", name, "--maximum-retry-attempts", "0");
} finally {
  rmSync(work, { recursive: true, force: true });
}

// 3. The scheduler may only invoke this one Lambda.
const schedulerRoleArn = role(schedulerRole, "scheduler.amazonaws.com", {
  Version: "2012-10-17",
  Statement: [{ Effect: "Allow", Action: "lambda:InvokeFunction", Resource: functionArn }],
});
await sleep(8000); // let the new role settle before the schedule uses it

// 4. The schedule: every minute, no retries.
const scheduleArgs = [
  "--name", name,
  "--schedule-expression", "rate(1 minute)",
  "--flexible-time-window", JSON.stringify({ Mode: "OFF" }),
  "--target", JSON.stringify({ Arn: functionArn, RoleArn: schedulerRoleArn, RetryPolicy: { MaximumRetryAttempts: 0 } }),
  "--state", "ENABLED",
  "--description", "Doosri Baraat: time out unanswered trip offers",
];
if (exists(() => aws("scheduler", "get-schedule", "--name", name))) {
  aws("scheduler", "update-schedule", ...scheduleArgs);
  console.log(`Updated schedule ${name}`);
} else {
  aws("scheduler", "create-schedule", ...scheduleArgs);
  console.log(`Created schedule ${name}`);
}
console.log(`Every minute: ${appUrl}/api/internal/tick`);
