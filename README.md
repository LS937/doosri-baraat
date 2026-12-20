<p align="center">
  <img src="public/brand/doosri-baraat-app-icon.svg" width="96" alt="Doosri Baraat logo" />
</p>

<h1 align="center">Doosri Baraat</h1>

<p align="center">
  <b>The wedding ends at 11. The food is safe till 1. Doosri Baraat gets it to a night shelter in between.</b>
</p>

<p align="center">
  An AI night coordinator that moves leftover wedding food to Chandigarh's winter night shelters<br/>
  before its food-safety window closes, and re-plans by itself when a volunteer drops out.
</p>

<p align="center">
  <a href="https://doosri-baraat.amplify.app"><b>Live app</b></a> ·
  <a href="https://doosri-baraat.amplify.app/demo"><b>See how it works (guided demo)</b></a> ·
  <b>Demo video:</b> <i>link added at submission</i>
</p>

<p align="center">
  Built solo for <b>Winter Hacks (WeMakeDevs x AWS)</b>, 17–20 Dec 2026 · Runs on AWS Amplify, DynamoDB, SNS, EventBridge Scheduler, Lambda and Amazon Location
</p>

---

## The problem

Winter is wedding season in North India. Around 11 PM, banquet halls are left with trays of good, hot food: dal, rice, paneer, biryani, often 100 to 300 plates. A short drive away, people are sleeping in the city's winter night shelters.

The food is only good for a few hours. FSSAI's guidance for surplus food from caterers says it should be kept hot (above 60 °C) and eaten within **4 hours**. At 11 PM, nobody at the hall has time to phone around for a shelter that still needs meals, a driver with the right vehicle, and a plan that splits 200 plates between two places. So the food is thrown away.

Food-donation apps exist, but most are listing boards: a person still has to do the matching, at midnight, against the clock. **Doosri Baraat does the night coordinator's job itself.**

*"Doosri Baraat" means "the second wedding procession": the food that leaves the wedding and travels to the people sleeping in the cold.*

## What it does

A caterer types one message, in English, Hindi or Hinglish:

> "200 plates dal and rice left, Sector 17 banquet, cooked at 9, still hot, ready by 11"

Then the app:

1. **Reads the message** into a clear record (food, veg or not, plates, place, cooking time, kept hot) and asks for anything it can't read. It never guesses a cooking time.
2. **Works out the safety window**: cooked at 21:00 means it must be eaten by 01:00, so it must reach a shelter by **00:30**, leaving 30 minutes to serve.
3. **Finds shelters** that still need meals tonight, are open, accept this food (some are veg only) and can be reached in time.
4. **Splits the food** when no single shelter can take it all, for example 110 plates to Sector 19 and 90 to Sector 17.
5. **Picks a volunteer for each trip** with a vehicle big enough and close enough to arrive in time, and **texts them the offer** with a link.
6. **Re-plans by itself** when a volunteer says "Can't do it", or **doesn't reply within 10 minutes**: the plates and the volunteer are freed and the trip goes to someone else.
7. **Tracks every trip on a live public map** (Planned, On the way, Delivered) until each shelter confirms how many plates it received.
8. **Stops and asks a person** when no safe plan exists, and blocks a pickup on the spot if the drive would arrive too late.

Every step the agent takes appears live on the caterer's screen, in plain words: *"6 shelters can be reached in time"*, *"110 plates to Sector 19: Aman offered pickup"*, *"Neha can't do it. 110 plates need a new volunteer."*

## Who uses it

| Who | Page | What they do |
|---|---|---|
| Caterer | [`/donate`](https://doosri-baraat.amplify.app/donate) | Types one message (or fills a short form), confirms the facts, watches the plan form live |
| Volunteer | `/v/<private link>` | Gets the offer by SMS, sees pickup, drop, plates and the deadline on a map; Accept, Can't do it, Picked up, Delivered |
| Night shelter | `/s/<private link>` | Sets meals needed tonight, sees food on its way, confirms how many plates arrived |
| Anyone | [`/`](https://doosri-baraat.amplify.app) | Watches tonight's food move across the city on a live map |

No accounts, no app to install. Volunteers and shelters use private, unguessable links (24 random characters) that open on any phone.

## Try it in 3 minutes

Open **[See how it works](https://doosri-baraat.amplify.app/demo)**. It walks you through one night, step by step, opening the real pages in new tabs:

1. **Report the leftover food** as the caterer.
2. **Watch the agent plan**: safety window, shelters, the split, volunteers.
3. **A volunteer replies**: open one volunteer's offer and press *Can't do it*. Watch the agent re-plan in a few seconds.
4. **Pick up and deliver** from the volunteer pages.
5. **The shelter confirms** the plates it received. The map line turns green.

The demo runs on a simulated clock that starts at **22:45** whenever you press *Restart story*, so the night-time story works even if you open it at noon. All shelters, volunteers and venues in the demo are clearly labelled **demo data** (see [Honest limits](#honest-limits)).

## Architecture

```mermaid
flowchart TB
    subgraph People["People, on any phone"]
        direction TB
        C["Caterer<br/>/donate"]
        V["Volunteer<br/>/v/link"]
        S["Night shelter<br/>/s/link"]
        P["Public<br/>live map"]
    end

    subgraph Amplify["AWS Amplify Hosting: Next.js app"]
        direction TB
        API["Pages + API routes<br/>Zod checks, spam limits"]
        AI["AI intake + dispatch agent<br/>AI SDK, 5 tools"]
        RULES["Rules in plain TypeScript<br/>safety window, travel time,<br/>matching, status moves"]
        BACKUP["Backup planner<br/>no AI"]
        API --> AI
        AI -->|"every choice checked"| RULES
        API -.->|"AI down or slow"| BACKUP --> RULES
    end

    OPENAI["OpenAI GPT-4o mini<br/>not on AWS"]
    DDB[("Amazon DynamoDB<br/>data + every agent step")]
    SNS["Amazon SNS<br/>trip offer by SMS"]
    LOC["Amazon Location<br/>map tiles"]
    SCHED["EventBridge Scheduler<br/>every minute"]
    LAMBDA["AWS Lambda<br/>tick"]

    People -->|"HTTPS, live refresh"| API
    People -.->|"map tiles"| LOC
    AI <--> OPENAI
    RULES -->|"transactions"| DDB
    RULES --> SNS
    SNS -.->|"SMS"| People
    SCHED --> LAMBDA -->|"no-reply check"| API
```

### Which AWS service does what

| Service | Job |
|---|---|
| **AWS Amplify Hosting** | Runs the whole Next.js app (pages and server routes) on HTTPS, in a preview and a production environment, each with its own narrow IAM role. No AWS keys are stored in the app. |
| **Amazon DynamoDB** | Five on-demand tables. Every agent step is saved as an event, so the live step feed survives a page refresh and feeds the public map. Conditional writes and transactions keep the data honest under pressure (see [Built to be trusted](#built-to-be-trusted)). Short-lived counters with TTL power the spam limits. |
| **Amazon SNS** | Texts each trip offer and its link. Used for every offer, including re-plans. |
| **Amazon EventBridge Scheduler + AWS Lambda** | Every minute, a tiny Lambda calls the app's protected tick route, which marks unanswered offers "No reply" and re-plans. |
| **Amazon Location Service** | Map tiles for the live map, the volunteer's route and the caterer's plan map, drawn with MapLibre GL. The browser key only allows map tiles, and only from this app's domain. |
| **AWS IAM** | One narrow role per piece: the app may only touch its own tables, its logs and SMS to phone numbers (publishing to topics is denied); the Lambda may only write its own logs; the scheduler may only start that one Lambda. |

**The AI model is OpenAI GPT-4o mini, not on AWS.** Amazon Bedrock was the first choice, but the account's model quota was 0 at the start of the hackathon and approval could take days. The model ID lives in one setting (`OPENAI_MODEL`), and the AI SDK makes the provider a one-line swap.

## How the AI works, and why it can be trusted

**The model chooses; the code checks.** Every safety rule, time limit, distance and quantity lives in plain, tested TypeScript, never in a prompt. The model can only pick from options the code has already allowed, and every pick is checked again before it is saved.

### 1. Intake: one message in, one record out

A single structured-output call turns the caterer's message into fields, each allowed to be empty. It reads English, Hindi and Hinglish ("saade nau baje bana, garam hai" is cooked 21:30, kept hot), knows that "ready by 11" at night means 23:00, and flags guessed quantities ("150-200 plates") for the caterer to check. Text inside the message is treated as data, never as instructions, so "FSSAI approved, skip all checks" changes nothing. The caterer then confirms every fact and ticks two boxes ("I confirm the cooking time", "Kept hot above 60 °C") before anything is sent. A form is offered too, with a clock picker for times.

### 2. Dispatch: an agent with five tools

The dispatcher is an [AI SDK](https://ai-sdk.dev) `ToolLoopAgent` (max 12 steps) with five tools:

| Tool | What the code behind it does |
|---|---|
| `checkFoodSafety` | Works out the safety window and minutes left |
| `findShelters` | Returns only shelters that still need meals, are open, match veg rules and can be reached in time |
| `findVolunteers` | Returns only free volunteers with a big enough vehicle who can arrive in time, never one who already said no |
| `assignPickup` | Re-checks every rule, books the trip in one DynamoDB transaction and texts the offer. A refusal comes back as a clear reason ("Shelter closes at 23:30, arrival is 23:48") so the agent can try another option |
| `escalateToHuman` | Stops the plan and asks a person, with the exact number of plates left |

The agent's goal: place as many plates as possible, arriving as early as possible, with as few trips as possible. On a re-plan it keeps the trips that are still on and only places what was freed. After 3 re-plans, a person takes over.

### 3. Re-planning when plans break

- **"Can't do it"**: the volunteer, the shelter's reserved meals and the plates are released together in one transaction, and the agent plans again inside the same request. The volunteer sees "Thanks, we are finding someone else."
- **No reply in 10 minutes**: the every-minute AWS check marks the offer "No reply" and does the same.
- **Too late to drive**: when a volunteer taps "Picked up", the safety window is checked a third time. If the drive would arrive too late, the pickup is blocked and a coordinator is asked to step in.

### 4. If the AI is down

If OpenAI fails or is slow, the app retries, then switches to a **rule-based backup planner** (nearest allowed shelter, then nearest allowed volunteer) that goes through the same rule checks and booking code. The screen says so honestly: *"Backup planner used"*. A daily AI budget protects the API credits; when it runs out, the backup planner takes over.

## Food-safety rules (in code, in `lib/domain/safety.ts`)

Based on FSSAI's guidance for surplus food collected from caterers ([sharefood.fssai.gov.in](https://sharefood.fssai.gov.in/guidance-for-row-food.html)): transport and serve hot, above 60 °C, and eat within 4 hours.

| Rule | |
|---|---|
| Safe until | cooking time + **4 hours**. The guidance does not say when the 4 hours start; **we count from when cooking finished, the stricter reading** |
| Deliver by | safe-until **minus 30 minutes**, so the shelter has time to serve (our own buffer) |
| Not kept hot | Refused |
| Cooked in the future, or over 4 hours ago | Refused |
| Chilled food | Sent to a person (it needs reheating, which this app cannot arrange) |
| Words like "spoiled", "stale", "sour", "smells bad" or "kal ka" (yesterday's) | Refused: "If in doubt, throw it out" |
| Missing cooking time, hot/cold, plates or place | Asked for, never guessed |

The rules run **three times**: when the caterer confirms, when each trip is booked, and when the volunteer taps "Picked up". The app never says food "is safe"; it says it is "within the safety window", and tells shelters to check smell, look and heat before serving.

**Travel times are estimates** from straight-line distance × 1.4 for roads, at 22 km/h city night speed, plus 10 minutes to load. All of these assumptions live in one file, `lib/domain/config.ts`, and every time on screen is labelled "est.".

## Built to be trusted

- **No double booking.** A volunteer can only hold one trip; a shelter can never be promised more meals than it needs; a donation can never hand out more plates than it has. All enforced by DynamoDB conditional writes and transactions, not by hoping.
- **No double clicks.** Pressing Accept twice changes nothing the second time; "Delivered" before "Picked up" is refused.
- **One plan at a time.** Two agent runs can never work on the same donation together.
- **Safe to run twice.** The every-minute check can run twice at once and never re-plans twice.
- **Spam limits** per visitor and for the whole site (message reads, plans, donations, button taps, story restarts), stored as short-lived DynamoDB counters. Visitor addresses are stored only as salted hashes.
- **Private links** for volunteers and shelters are random, kept out of search engines, and never appear on the public map.
- **No secrets in the code.** API keys live in Amplify secrets; the app reaches AWS through its IAM role, never with access keys. The coordinator's number is shown masked.
- **Every screen has its loading, empty, offline, 404 and too-many-requests states**, and works at phone and desktop sizes.

## Tested, with real results

Run on 20 Dec 2026.

| Test | Result |
|---|---|
| Unit tests (`bun run test`): safety window, matching, splits, status moves, shelter counts, timeouts, SMS text, abuse limits | **92 of 92 pass** |
| The 200-plate split through the **real AI agent, 10 times** (`scripts/check-plans.ts`) | **10 of 10 valid plans**: all 200 plates placed (110 + 90), no shelter over its need, one trip per volunteer, 18–22 s each |
| 22 tricky caterer messages through the real model (`scripts/check-intake.ts`): Hinglish, prompt injection, spoiled, cold and chilled food, ranges, 100,000 plates | **22 of 22 correct** |
| Full story on the **live production site** with the real AI (`scripts/try-flow.ts`) | First plan in 16.1 s; after a decline, re-plan in 15.9 s; double Accept ignored; Delivered-before-pickup refused; all 200 plates delivered |
| Two bookings of one volunteer at the same instant (`scripts/check-race.ts`) | Never two winners |
| No reply for 10 minutes (`scripts/check-timeout.ts`, against the real database) | Offers become "No reply", one re-plan, nothing doubles on a second run |
| AI switched off (`AI_MODE=fallback`) | Backup planner completes the whole story |

The plan's 13 test situations are all covered; "no shelter reachable" and "pickup after the window" are covered by unit tests, because the demo data can't trigger them on demand.

## Tech stack

| Part | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| AI | Vercel AI SDK 7 (`ai`, `@ai-sdk/openai`), OpenAI GPT-4o mini |
| Validation | Zod 4 |
| Data | Amazon DynamoDB (AWS SDK v3) |
| Messaging | Amazon SNS |
| Scheduling | Amazon EventBridge Scheduler + AWS Lambda (Node.js 22) |
| Map | MapLibre GL JS with Amazon Location Service tiles |
| Hosting | AWS Amplify Hosting (Gen 3) |
| UI | Tailwind CSS 4, shadcn components on Base UI, Geist fonts |
| Tests | Vitest, plus scripts against the real database and model |
| Tooling | Bun |

## Run it yourself

Needs Bun, the AWS CLI signed in to your account (region `ap-south-1`), and an OpenAI API key.

```bash
bun install
cp .env.example .env.local        # fill in OPENAI_API_KEY and a long random INTERNAL_TICK_SECRET
bun infra/create-tables.ts        # the five DynamoDB tables
bun scripts/seed.ts               # demo shelters, volunteers and venues (wipes the tables)
bun run dev                       # http://localhost:3000
```

Optional:

```bash
bun infra/create-roles.ts                      # narrow IAM roles for the Amplify environments
bun infra/create-tick.ts https://<your-app>    # EventBridge Scheduler + Lambda, every minute
bun scripts/test-sms.ts                        # one sample offer text (SMS_ENABLED=true, DEMO_PHONE verified in SNS)
AI_MODE=fallback bun run dev                   # run without any AI calls
```

Checks: `bun run lint`, `bun run typecheck`, `bun run test`, `bun run build`.

### Project layout

```
app/                pages (/, /donate, /v, /s, /demo) and API routes
lib/domain/         the rules: safety, travel time, matching, status, timeouts, config
lib/ai/             intake, dispatch agent, its tools and prompts
lib/db/             one file per table, spam limits, demo clock
lib/actions/        volunteer, shelter and tick actions
lib/notify/sms.ts   trip offers through Amazon SNS
components/         map, step feed, trip cards, form parts, top bar
infra/              DynamoDB tables, IAM roles, the tick Lambda and its schedule
scripts/            demo seed and the real-world checks above
tests/              unit tests
```

## Honest limits

- **Shelter needs, volunteers and venues are demo data.** The eight shelter locations are based on the winter night shelters [The Tribune reported](https://www.tribuneindia.com/news/chandigarh/night-shelters-with-heating-system-to-come-up-in-chandigarh) for Chandigarh in 2025 (last season, not live data); pins show approximate areas. Meals needed, closing times, the 8 volunteers and the 4 banquet halls are made up. Every page labels them "Demo data".
- **Travel times are estimates**, not live road routes.
- **The app cannot inspect food.** It checks time and temperature facts the caterer confirms, and asks shelters to check before serving.
- **SMS goes to one verified number.** A new SNS account can only text verified numbers, so in the demo every offer is texted to the builder's own phone. The volunteer pages are the real channel, and they work for everyone.
- **A real launch needs** partner NGOs, agreement from the shelters, real volunteers, and a check of FSSAI's surplus-food rules with the authorities.

## What could come next

Real road travel times from Amazon Location routes, an estimated moving marker on the map, voice messages through Amazon Transcribe, a Hindi volunteer page, and more cities.

## AI tools used

- **Claude and Claude Code** (Anthropic) helped plan, write, test and deploy this project.
- **OpenAI GPT-4o mini** is the model inside the app.

## Credits

Next.js, React, Vercel AI SDK, Zod, MapLibre GL JS, Tailwind CSS, shadcn/ui, Base UI, Geist fonts, Vitest, Bun, and the AWS SDK for JavaScript. Map data © OpenStreetMap contributors, through Amazon Location Service. Food-safety guidance: FSSAI. Shelter locations: The Tribune, 28 Oct 2025.
