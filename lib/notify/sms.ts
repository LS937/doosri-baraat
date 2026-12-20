import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { formatIst } from "@/lib/domain/clock";

// Trip offers by SMS through Amazon SNS. The page is the real channel; the
// text is extra. Safety rules for a public demo:
// - Only ever sent to DEMO_PHONE (the owner's verified number), never to the
//   demo volunteers, who are made up.
// - Off unless SMS_ENABLED=true, and capped per day (see allowSms in limits).
// - A failed text never stops the plan.

const sns = new SNSClient({ region: process.env.APP_REGION ?? "ap-south-1" });

export type OfferText = {
  volunteerName: string;
  servings: number;
  shelterName: string;
  respondBy: Date;
  token: string;
};

/** Short enough for one or two SMS parts. Plain ASCII so it stays cheap. */
export function offerMessage(offer: OfferText, appUrl: string) {
  const link = `${appUrl.replace(/\/+$/, "")}/v/${offer.token}`;
  return (
    `Doosri Baraat (demo): ${offer.volunteerName}, can you take ${offer.servings} plates ` +
    `to ${offer.shelterName}? Reply by ${formatIst(offer.respondBy)}: ${link}`
  );
}

/** E.164 check: "+" then 8 to 15 digits. */
export const isPhoneNumber = (value: string) => /^\+[1-9]\d{7,14}$/.test(value);

export type SmsResult =
  | { sent: true; messageId: string }
  | { sent: false; reason: "off" | "no-phone" | "limit" | "failed" };

export async function sendOfferSms(
  offer: OfferText,
  allow: () => Promise<boolean>,
): Promise<SmsResult> {
  if (process.env.SMS_ENABLED !== "true") return { sent: false, reason: "off" };
  const phone = process.env.DEMO_PHONE?.replace(/\s/g, "") ?? "";
  if (!isPhoneNumber(phone)) return { sent: false, reason: "no-phone" };
  try {
    if (!(await allow())) return { sent: false, reason: "limit" };
    const out = await sns.send(
      new PublishCommand({
        PhoneNumber: phone,
        Message: offerMessage(offer, process.env.APP_URL ?? "http://localhost:3000"),
        MessageAttributes: {
          "AWS.SNS.SMS.SMSType": { DataType: "String", StringValue: "Transactional" },
        },
      }),
      { abortSignal: AbortSignal.timeout(5000) },
    );
    return { sent: true, messageId: out.MessageId ?? "" };
  } catch (error) {
    console.error("SMS failed", error instanceof Error ? error.name : error);
    return { sent: false, reason: "failed" };
  }
}
