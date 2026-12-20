// Creates one narrow IAM role per Amplify environment. Safe to run again.
// Uses the signed-in AWS CLI. Run: bun infra/create-roles.ts
import { execFileSync } from "node:child_process";

const app = "doosri-baraat";
const region = process.env.APP_REGION ?? "ap-south-1";
const prefix = process.env.TABLE_PREFIX ?? "db_";

function aws(...args: string[]) {
  return execFileSync("aws", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

const account = aws(
  "sts",
  "get-caller-identity",
  "--query",
  "Account",
  "--output",
  "text",
);

function trustPolicy(env: string) {
  return {
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Principal: { Service: "amplifygen3.amazonaws.com" },
        Action: "sts:AssumeRole",
        Condition: {
          StringEquals: {
            "aws:SourceAccount": account,
            "aws:SourceArn": `arn:aws:amplifygen3:${region}:${account}:app/${app}/environment/${env}`,
          },
        },
      },
    ],
  };
}

function permissions(env: string) {
  const logs = `arn:aws:logs:${region}:${account}:log-group:/aws/amplifygen3/${app}`;
  const groups = [`${logs}/build`, `${logs}/${env}/runtime-logs.local`];
  const tables = `arn:aws:dynamodb:${region}:${account}:table/${prefix}*`;
  return {
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "PushLogs",
        Effect: "Allow",
        Action: ["logs:CreateLogStream", "logs:PutLogEvents"],
        Resource: groups.map((group) => `${group}:log-stream:*`),
      },
      {
        Sid: "CreateLogGroups",
        Effect: "Allow",
        Action: "logs:CreateLogGroup",
        Resource: groups.map((group) => `${group}:*`),
      },
      {
        Sid: "CacheInvalidation",
        Effect: "Allow",
        Action: ["amplifygen3:StartCacheRevalidation", "amplifygen3:ResetCache"],
        Resource: `arn:aws:amplifygen3:${region}:${account}:app/${app}/environment/${env}/deployment/*`,
      },
      {
        // Transactions use these same actions. No table create or delete.
        Sid: "AppTables",
        Effect: "Allow",
        Action: [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:ConditionCheckItem",
          "dynamodb:BatchGetItem",
          "dynamodb:BatchWriteItem",
          "dynamodb:Query",
          "dynamodb:Scan",
        ],
        Resource: [tables, `${tables}/index/*`],
      },
      {
        // Texts straight to a phone number have no ARN, so SNS needs "*" here.
        Sid: "TripOfferSms",
        Effect: "Allow",
        Action: "sns:Publish",
        Resource: "*",
      },
      {
        // ...but no publishing to SNS topics: phone numbers only.
        Sid: "NoTopics",
        Effect: "Deny",
        Action: "sns:Publish",
        Resource: `arn:aws:sns:*:${account}:*`,
      },
    ],
  };
}

for (const env of ["preview", "production"]) {
  const role = `${app}-${env}-app`;
  const trust = JSON.stringify(trustPolicy(env));
  try {
    aws(
      "iam",
      "create-role",
      "--role-name",
      role,
      "--assume-role-policy-document",
      trust,
    );
    console.log(`Created role ${role}`);
  } catch (error) {
    if (!String(error).includes("EntityAlreadyExists")) throw error;
    aws(
      "iam",
      "update-assume-role-policy",
      "--role-name",
      role,
      "--policy-document",
      trust,
    );
    console.log(`Already exists, trust policy refreshed: ${role}`);
  }
  aws(
    "iam",
    "put-role-policy",
    "--role-name",
    role,
    "--policy-name",
    "app-access",
    "--policy-document",
    JSON.stringify(permissions(env)),
  );
  console.log(`Permissions set on ${role}`);
}
