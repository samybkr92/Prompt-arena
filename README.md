# PromptArena

**One prompt. Eight models. Side by side, in real time.**

Choosing a model is guesswork. Benchmarks measure someone else's task, vendor pages measure
their own, and the only test that matters — *how does this model answer **my** prompt?* — is
the one nobody makes easy. So people open eight browser tabs, paste the same text eight times,
and compare from memory. By the last tab they have already reworded the prompt, and the
comparison is worthless.

PromptArena removes the tabs. Write a prompt once and it goes to every model **simultaneously,
byte-for-byte identical**, streaming into eight panes at the same time. You watch them diverge
live — who starts fastest, who rambles, who actually answers the question.

---

## What it is for

| You want to know | What the arena shows you |
|---|---|
| Which model should ship in my product? | Eight real answers to *your* prompt, not a leaderboard |
| Is the cheap model good enough here? | The expensive and cheap answer, next to each other, with both prices |
| Why does my app feel slow? | Time-to-first-token per model, measured on the server |
| What will this feature cost at scale? | Exact token counts and dollar cost before you ship |
| Is my prompt the problem, or the model? | Change one word, rerun everything, see who moved |

It is a **decision tool**, not a chat app. Every number on screen is measured from the actual
response — nothing is estimated, and nothing is cached between runs.

---

## The eight

| Model | Vendor | Its own key | Notes |
|---|---|---|---|
| **ChatGPT** | OpenAI | paid — *free route below* | Open weights, so a real OpenAI model runs free on Groq |
| **Claude** | Anthropic | paid | No free tier and no open model, anywhere |
| **DeepSeek** | DeepSeek | paid, ~$0.28/M in | Cheap enough that a dollar lasts |
| **Perplexity** | Perplexity | paid | Answers from live web search |
| **Gemini** | Google AI Studio | **free** | Free key, daily quota, no card |
| **Mistral** | Mistral AI | **free tier** | Rate-limited, no card |
| **Cohere** | Cohere | **free tier** | Trial keys, not for production |
| **Groq** | Groq | **free** | Open models on custom hardware — the fastest first token here |

### Running it for free

Four of the eight hand out free keys with no card — Gemini, Mistral, Cohere and Groq. Get those
from the links in each provider's tab and those panes work immediately.

**ChatGPT gets a fifth free pane.** OpenAI charges for its own key but publishes open weights,
so the ChatGPT tab offers a free route: `gpt-oss-120b`, a genuine OpenAI model, served free by
Groq. OpenRouter's only free OpenAI model is the much smaller `gpt-oss-20b`, so Groq wins on
both size and speed — and reuses the Groq key you already have, on one click. Not GPT-5, and
the pane says so.

**Claude, DeepSeek and Perplexity cost money, and no trick changes that.** There is no free
Claude on any provider or aggregator. Rather than quietly swap in a lookalike and let you
compare something that isn't Claude, those panes say plainly that they need a paid key.
DeepSeek is cheap enough to be near-free in practice.

---

## How it works

**One connection, eight streams.** `POST /api/stream-compare` opens a single `ReadableStream`.
Every selected model runs concurrently and writes `start` / `telemetry` / `chunk` / `usage` /
`completion` / `error` frames tagged with its provider id into that one stream. The client
applies frames to a ref and flushes to React once per animation frame — eight models streaming
at once stays smooth instead of thrashing the reconciler.

**Latency is measured server-side**, between sending the request and the first token arriving,
so the comparison reflects the model rather than your wifi.

**Six of the eight need no SDK.** DeepSeek, Perplexity, Mistral, Cohere and Groq all speak
OpenAI's chat-completions format, so the provider registry carries an `apiStyle` and a base URL
and one client covers them. Only Anthropic and Google ship bespoke clients.

**Your keys stay yours.** They live in `localStorage`, ride along with your own request, build
the provider client, and are stripped from any error text before it comes back. Nothing is
written server-side.

---

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:3000>. No keys are needed to boot — each pane tells you what it wants.

Keys can come from either side:

1. **In the browser** — the **API keys** button in the arena. One tab per provider, each stating
   what that key costs. This is what end users do.
2. **On the server** — `.env`, as a fallback for everyone. A user-supplied key always wins.

| Provider | Env var |
|---|---|
| OpenAI | `OPENAI_API_KEY` |
| Anthropic | `ANTHROPIC_API_KEY` |
| DeepSeek | `DEEPSEEK_API_KEY` |
| Perplexity | `PERPLEXITY_API_KEY` |
| Google AI Studio | `GEMINI_API_KEY` |
| Mistral | `MISTRAL_API_KEY` |
| Cohere | `COHERE_API_KEY` |
| Groq | `GROQ_API_KEY` |

---

## Accounts (optional)

Keys live in `localStorage`, so they persist across redeploys but not across devices. With a
database configured, **Sign in** appears on the landing page and in the arena header.

There is no password stored on any server. Creating an account seals this device's keys under a
passphrase and uploads the ciphertext; signing in fetches that blob and unseals it locally.
Signing out clears the session *and* the keys, so an account left open on a shared machine does
not hand the next person working credentials.

It is end-to-end encrypted. Keys are sealed **in the browser** under a passphrase before upload
— `PBKDF2` (310k iterations) derives an AES-GCM key that never leaves the device — so the server
stores ciphertext it cannot read. A separate derivation from the same passphrase is sent as a
`verifier`, used only to prove ownership on write; it cannot decrypt anything. A dump of the
`KeyVault` table is therefore useless to whoever holds it.

The consequence is that a forgotten passphrase is unrecoverable, by anyone. The cost of that is
re-entering keys, nothing worse.

### Setting it up on Supabase

1. Create a project at [supabase.com](https://supabase.com) (free tier is enough).
2. **Connect → Session pooler**, and copy that URI. Not the `db.<ref>.supabase.co` direct one —
   it is IPv6-only and unreachable from most networks, including Vercel.
3. Put it in `.env` (already gitignored), replacing `[YOUR-PASSWORD]`. If the password contains
   `@ : / ? # &`, URL-encode it — `@` becomes `%40`.

   ```bash
   DATABASE_URL="postgresql://postgres.abc:PASSWORD@aws-0-eu-west-3.pooler.supabase.com:5432/postgres"
   ```

4. Create the tables, lock them down, and confirm they are readable through that exact URL:

   ```bash
   npm run db:setup
   ```

   The lock-down step matters on Supabase specifically. It publishes the `public`
   schema over PostgREST, reachable with the project's anon key — a key meant to be
   public. Left as Prisma creates them, these tables are readable and writable by
   anyone holding it. `db:setup` enables row-level security with no policies, which
   closes that path entirely while the app is unaffected: it connects over Postgres
   as the table owner, and owners bypass RLS. Run `npm run db:harden` alone to
   re-apply it after any `prisma db push`.

5. Add the same `DATABASE_URL` in Vercel → Settings → Environment Variables, and redeploy.

`npm run db:verify` re-runs just the check. Both name the likely cause on failure rather than
surfacing a raw Prisma error, and neither ever prints the password.

Without `DATABASE_URL` the panel hides itself and everything else works unchanged.

---

## Run history (optional)

Runs are kept in the browser by default. Set `DATABASE_URL` to persist them server-side and
share across devices — the arena works fully without it.

```bash
# .env
DATABASE_URL="postgresql://user:pass@host:5432/promptarena?schema=public"
```

```bash
npm run db:push     # create the tables
npm run db:studio   # inspect them
```

---

## Deploying

A standard Next.js App Router project; runs on any Node host.

**Vercel** — import the repo, set the variables below, deploy. `npm run build` runs
`prisma generate` first, which the bundled Prisma client requires.

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | recommended | Canonical URLs, Open Graph, `robots.txt`, `sitemap.xml`. Derived automatically on Vercel. |
| `DATABASE_URL` | no | Enables server-side run history. |
| `OPENAI_API_KEY` etc. | no | Server-side fallback keys. |

```bash
npm ci && npm run build && npm start
```

> **Streaming caveat.** `/api/stream-compare` is Server-Sent Events. Response buffering must be
> off or every answer arrives in one batch at the end. `compress: false` and
> `X-Accel-Buffering: no` are already set; behind nginx, also add `proxy_buffering off;`.

---

## Layout

```
app/
  page.tsx               Landing page (static server component)
  arena/page.tsx         The comparison UI (client)
  api/
    stream-compare/      Multiplexes every provider into one SSE stream
    refine-prompt/       Rewrites a draft prompt into a structured one
    sessions/            Run history (no-ops without DATABASE_URL)
    models/              Live model discovery, filtered to each pane's vendor
components/              UI; the glass material lives in app/globals.css
hooks/
  usePromptStream.ts     Consumes the SSE feed, rAF-batched
  useApiKeyStore.ts      Keys and endpoint overrides in localStorage
lib/telemetry.ts         Cost table, duration and token formatting
types/index.ts           The provider registry — add a model or vendor here
prisma/schema.prisma     PromptSession + ModelResponse
```

Adding a ninth provider is one entry in `PROVIDERS` (`types/index.ts`). If it speaks OpenAI's
format, that is the whole change — the stream route, model discovery, key modal, navbar and
grid all read from that registry.

---

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` | `prisma generate` + production build |
| `npm start` | Serve the build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:push` | Sync the Prisma schema |

---

## Notes

- Claude panes run with `thinking: disabled`. Claude 5 models think adaptively by default, which
  would make time-to-first-token measure a reasoning pass rather than a first token — not
  comparable with the others.
- The cost column shows `—` for any model missing from `MODEL_PRICING` (`lib/telemetry.ts`).
  Latency and tokens are still measured.
- Perplexity bills a per-request search fee on top of tokens, so its real cost runs slightly
  above what the table reports.
- Maths renders through KaTeX. Models disagree on delimiters — some emit `\(x\)`, others
  `$x$` — so bracket forms are rewritten to the dollar form before parsing, with code spans
  masked out first.
- `stream_options: { include_usage: true }` is sent only to endpoints known to accept it.
  Compatibility layers that reject an unknown streaming option can answer in one piece, which
  reads as the model being slow. Those providers fall back to estimated token counts.
- Model prices move. Sonnet 5 is on introductory pricing until 2026-08-31.
