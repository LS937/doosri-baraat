// Sends one sample trip-offer text to DEMO_PHONE through Amazon SNS.
// Needs SMS_ENABLED=true and a verified DEMO_PHONE in .env.local. Counts toward
// the daily SMS cap. No OpenAI. Run: bun scripts/test-sms.ts
import { allowSms } from "@/lib/db/limits";
import { sendOfferSms } from "@/lib/notify/sms";

const result = await sendOfferSms(
  {
    volunteerName: "Dev",
    servings: 110,
    shelterName: "Night shelter, Sector 19",
    respondBy: new Date(Date.now() + 10 * 60_000),
    token: "test-link",
  },
  allowSms,
);
console.log(result);
process.exit(result.sent ? 0 : 1);
