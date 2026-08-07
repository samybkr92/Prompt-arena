# PromptArena

Run one prompt against **ChatGPT, Claude, Gemini and Groq simultaneously** and watch every
answer stream in side by side, with measured time-to-first-token, throughput, token counts and
cost per provider.

- **Landing page** — `/`
- **Arena** — `/arena`

---

## Requirements

| | Version |
|---|---|
| Node | 20+ (built on 25) |
| PostgreSQL | optional — only for run history |

---

## Quick start

```bash
npm install
cp .env.example .env
npm run dev
```

Open <http://localhost:3000>. No keys are needed to boot — each pane reports that it needs one.

### Adding provider keys

Keys can come from either side:

1. **In the browser** — click **API keys** in the arena. Stored in `localStorage`, sent only with
   your own requests. This is what end users do.
2. **On the server** — set them in `.env` as a fallback for everyone. A user-supplied key always
   wins over the server one.

| Provider | Env var | Free tier |
|---|---|---|
| OpenAI | `OPENAI_API_KEY` | no |
| Anthropic | `ANTHROPIC_API_KEY` | no |
| Google AI Studio | `GEMINI_API_KEY` | **yes** |
| Groq | `GROQ_API_KEY` | **yes** |

### Running with no paid keys

Any pane can be pointed at an OpenAI-compatible endpoint instead of its native SDK, via
**API keys → Custom endpoint**:

- **OpenRouter** — free API key; any model id ending `:free` costs nothing.
- **Ollama** (`http://localhost:11434/v1`) — fully local, **no key required**; the key check is
  skipped whenever a base URL is set.
- **LM Studio** (`http://localhost:1234/v1`) — same.

---

## Run history (optional)

History is disabled unless `DATABASE_URL` is set — the arena works fully without it.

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

The app is a standard Next.js 16 App Router project and runs on any Node host.

### Vercel

1. Push to GitHub and import the repo.
2. Set environment variables (below).
3. Deploy. `npm run build` runs `prisma generate` first, which is required for the Prisma client
   to exist in the bundle.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | recommended | Absolute origin for canonical URLs, Open Graph, `robots.txt` and `sitemap.xml`. On Vercel this is derived automatically; set it explicitly anywhere else. |
| `DATABASE_URL` | no | Enables run history. |
| `OPENAI_API_KEY` etc. | no | Server-side fallback keys. |

### Any other Node host

```bash
npm ci
npm run build
npm start
```

> **Streaming caveat.** `/api/stream-compare` is Server-Sent Events. Response buffering must be
> off or answers arrive in one batch at the end. `compress: false` and `X-Accel-Buffering: no`
> are already set; if you front the app with nginx, also add `proxy_buffering off;`.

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

## Architecture

```
app/
  page.tsx               Landing page (static server component)
  arena/page.tsx         The comparison UI (client)
  api/
    stream-compare/      Multiplexes 4 providers into one SSE stream
    refine-prompt/       Rewrites a draft prompt into a structured one
    sessions/            Run history (no-ops without DATABASE_URL)
    models/              Live model discovery per provider
components/              UI, incl. the glass material in globals.css
hooks/
  usePromptStream.ts     Consumes the SSE feed, rAF-batched
  useApiKeyStore.ts      Keys + custom endpoints in localStorage
lib/telemetry.ts         Cost table and duration/token formatting
prisma/schema.prisma     PromptSession + ModelResponse
```

**How the streaming works.** One `POST /api/stream-compare` opens a `ReadableStream`. Each
selected provider runs concurrently and writes `start` / `telemetry` / `chunk` / `usage` /
`completion` / `error` events tagged with its provider id into that single stream. The client
parses the frames and applies them to a ref, flushing to React once per animation frame — four
models streaming at once stays smooth instead of thrashing the reconciler.

**Keys are never persisted server-side.** They arrive in the request body, are used to construct
the provider client, and are stripped from any error text before it is sent back.

---

## Notes

- Anthropic panes run with `thinking: disabled`. Claude 5 models think adaptively by default,
  which would make time-to-first-token measure a reasoning pass rather than the first token —
  not comparable with the other three.
- The cost column shows `—` for any model not in `MODEL_PRICING` (`lib/telemetry.ts`), including
  custom-endpoint models. Latency and tokens are still measured.
- Model prices change. Sonnet 5 is on introductory pricing until 2026-08-31.
