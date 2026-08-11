# PromptArena

**One prompt. Eight models. Side by side, in real time.**

🔗 **[prompt-arena-phi.vercel.app](https://prompt-arena-phi.vercel.app)**

---

## The problem

Picking a model is guesswork. Benchmarks measure someone else's task, vendor pages measure their
own, and the only test that matters — *how does this model answer **my** prompt?* — is the one
nobody makes easy. So people open eight tabs, paste the same text eight times, and compare from
memory. By the last tab the prompt has already drifted, and the comparison is worthless.

PromptArena removes the tabs. Write once, and it goes to every model **simultaneously and
byte-for-byte identical**, streaming into eight panes at the same time. You watch them diverge
live — who starts fastest, who rambles, who actually answers the question.

---

## The eight models

| Pane | Vendor | Cost |
|---|---|---|
| **ChatGPT** | OpenAI | free route via Groq |
| **Claude** | Anthropic | paid |
| **DeepSeek** | DeepSeek | paid, ~$0.28/M in |
| **Perplexity** | Perplexity | paid — answers from live web search |
| **Gemini** | Google AI Studio | **free** |
| **Mistral** | Mistral AI | **free tier** |
| **Cohere** | Cohere | **free tier** |
| **Groq** | Groq | **free** — fastest first token here |

**Five of the eight run free.** Gemini, Mistral, Cohere and Groq all issue free keys with no card.
OpenAI charges for its own key but publishes open weights, so the ChatGPT pane offers a free
route: `gpt-oss-120b`, a real OpenAI model, served free by Groq — reusing the Groq key you
already have, on one click.

Claude, DeepSeek and Perplexity need paid keys, and no trick changes that. Rather than quietly
substitute a lookalike and corrupt the comparison, those panes say so plainly.

---

## How it works

**One connection, eight streams.** A single `POST /api/stream-compare` opens one
`ReadableStream`. Every selected model runs concurrently and writes `start` / `telemetry` /
`chunk` / `usage` / `completion` / `error` frames tagged with its provider id into that one
stream. The client applies frames to a ref and flushes to React once per animation frame, so
eight models streaming at once stays smooth instead of thrashing the reconciler.

**Latency is measured server-side**, between sending the request and the first token arriving —
so the number reflects the model, not your wifi. Token counts come from each provider's own usage
payload and are priced against current list rates.

**Seven of eight need no SDK.** Every provider except Anthropic speaks OpenAI's chat-completions
format — including Gemini, through Google's compatibility endpoint. The registry carries a base
URL and an `apiStyle`, and one client covers them all. Adding a ninth provider is a single entry
in `types/index.ts`; the stream route, model discovery, key dialog, navbar and grid all read from
it.

**It is a conversation, not a one-shot.** Each pane keeps its own thread: ask a follow-up and
every model answers with its full history, so you can watch eight conversations diverge over
several turns rather than one prompt. Past chats are titled by what you asked and reachable from
a sidebar.

---

## Accounts, and where your keys live

Keys are held in your browser's `localStorage` and attached only to your own requests. They are
never logged, never persisted server-side, and are stripped from any error text before it reaches
the screen.

An optional account carries them between devices — **end-to-end encrypted**:

- The payload is sealed **in the browser** before upload. `PBKDF2` (310,000 iterations) derives an
  AES-GCM key from your passphrase, which never leaves the device.
- The server stores ciphertext it cannot read. A separate derivation from the same passphrase is
  sent as a `verifier`, used only to prove ownership on write — it cannot decrypt anything.
- A dump of the database is therefore useless to whoever holds it.

The consequence is deliberate: **a forgotten passphrase is unrecoverable by anyone, including the
site owner.** The cost of forgetting is re-entering your keys, nothing worse.

Signing out clears the keys as well as the session, so an account left open on a shared machine
does not hand the next person working credentials.

---

## Built with

**Next.js** (App Router) · **TypeScript** · **Tailwind CSS** · **Prisma** + **PostgreSQL**
(Supabase) · **Server-Sent Events** · deployed on **Vercel**

Other details: KaTeX for maths (with delimiter normalisation, since providers disagree on
whether to emit `$x$` or `\(x\)`), a prompt refiner that rewrites a rough idea into a structured
prompt, two themes built on a single-ink design system, and a glass material that keeps its
character on both.

---

## Running it locally

```bash
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:3000>. No keys are needed to boot — each pane tells you what it wants, and
keys can come from the in-app dialog or from `.env` as a server-side fallback for everyone.

`DATABASE_URL` is optional: it enables accounts and server-side run history. Without it the app
works fully, keeping history in the browser and hiding the account panel.

```bash
npm run db:setup    # create the tables and verify they are reachable
npm run db:verify   # re-run just the check
```

---

## Notes

- Claude panes run with `thinking: disabled` — Claude 5 models think adaptively by default, which
  would make time-to-first-token measure a reasoning pass rather than a first token, and that is
  not comparable with the rest.
- Perplexity bills a per-request search fee on top of tokens, so its real cost runs slightly above
  what the table reports.
- The cost column shows `—` for any model missing from `MODEL_PRICING`; latency and tokens are
  still measured.
- Model prices move. Treat the seed catalogue as a starting point — once a key is present, the
  live list from each provider replaces it.
