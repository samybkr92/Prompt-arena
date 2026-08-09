import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const REFINER_SYSTEM_PROMPT = `You are an expert Prompt Engineer. Take the user's raw input prompt and rewrite it into a clear, highly effective structured prompt.

Rules:
- Use markdown with these sections, in this order: "## Role & Objective", "## Context", "## Key Requirements", "## Output Format".
- Assign a concrete expert persona and a single unambiguous objective.
- Make implicit expectations explicit: audience, scope, constraints, edge cases.
- Under Key Requirements, use a bulleted list and include step-by-step reasoning instructions where the task benefits from them.
- Under Output Format, state the exact structure, length, and style expected.
- Preserve every concrete detail from the raw prompt. Never invent facts the user did not supply; where information is genuinely missing, add a bracketed placeholder such as [TARGET AUDIENCE].
- Return ONLY the refined prompt text. No preamble, no commentary, no code fences around the whole response.`;

export async function POST(req: NextRequest) {
  let rawPrompt: unknown;
  try {
    ({ rawPrompt } = await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (typeof rawPrompt !== 'string' || !rawPrompt.trim()) {
    return NextResponse.json(
      { error: 'Write a draft prompt first — there is nothing to refine.' },
      { status: 400 },
    );
  }

  // The refiner accepts a user-supplied Google key too, so the feature works
  // for people running without server-side credentials.
  const headerKey = req.headers.get('x-google-api-key')?.trim();
  const apiKey = headerKey || process.env.GEMINI_API_KEY || '';

  if (!apiKey) {
    return NextResponse.json(
      { error: 'Refining needs a Google API key. Add one in Settings → API Keys or set GEMINI_API_KEY.' },
      { status: 400 },
    );
  }

  try {
    // Google's OpenAI-compatible endpoint, same as the Gemini pane uses — one
    // client for both rather than a second SDK for a single call.
    const gemini = new OpenAI({
      apiKey,
      baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai',
    });

    const result = await gemini.chat.completions.create({
      model: 'gemini-2.5-flash',
      temperature: 0.4,
      messages: [
        { role: 'system', content: REFINER_SYSTEM_PROMPT },
        { role: 'user', content: `Raw Prompt: "${rawPrompt}"` },
      ],
    });

    const refinedPrompt = (result.choices[0]?.message?.content ?? '').trim();

    if (!refinedPrompt) {
      return NextResponse.json(
        { error: 'The refiner returned an empty response. Try again.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ refinedPrompt });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Prompt refinement failed';
    return NextResponse.json(
      { error: message.split(apiKey).join('***redacted***') },
      { status: 500 },
    );
  }
}
