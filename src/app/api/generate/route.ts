import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { appendHistory, HistoryEntry } from "@/lib/history";
import {
  COOLDOWN_MS,
  DEDUPE_TTL_MS,
  GenerationResult,
  MAX_AUDIENCE_LENGTH,
  MAX_IDEA_LENGTH,
  MAX_TONE_LENGTH,
  PRESET_GUIDANCE,
  SECTION_TARGETS,
  SectionTarget,
  TonePreset,
  TONE_PRESETS,
  estimateTokensFromText,
  normalizeWhitespace,
} from "@/lib/generation";
import { createHash } from "crypto";

const MODEL = "claude-3-5-sonnet-20241022";

type GenerateBody = {
  idea?: string;
  audience?: string;
  tone?: string;
  preset?: TonePreset;
  action?: "generate" | "remix";
  sectionTarget?: SectionTarget;
  currentResult?: GenerationResult;
};

type CacheValue = {
  at: number;
  result: GenerationResult;
};

const dedupeCache = new Map<string, CacheValue>();
const cooldownMap = new Map<string, number>();

function isTonePreset(value: string): value is TonePreset {
  return (TONE_PRESETS as readonly string[]).includes(value);
}

function isSectionTarget(value: string): value is SectionTarget {
  return (SECTION_TARGETS as readonly string[]).includes(value);
}

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for") ?? "";
  const ip = forwarded.split(",")[0]?.trim() || "unknown-ip";
  const ua = req.headers.get("user-agent") ?? "unknown-ua";
  return `${ip}::${ua.slice(0, 120)}`;
}

function checkCooldown(clientKey: string): number {
  const now = Date.now();
  const previous = cooldownMap.get(clientKey) ?? 0;
  const waitMs = COOLDOWN_MS - (now - previous);
  if (waitMs > 0) return waitMs;
  cooldownMap.set(clientKey, now);
  return 0;
}

function cleanupMaps() {
  const now = Date.now();
  for (const [key, value] of dedupeCache.entries()) {
    if (now - value.at > DEDUPE_TTL_MS) dedupeCache.delete(key);
  }
  for (const [key, value] of cooldownMap.entries()) {
    if (now - value > DEDUPE_TTL_MS) cooldownMap.delete(key);
  }
}

function validateInput(body: GenerateBody) {
  const idea = normalizeWhitespace(String(body.idea ?? ""));
  const audience = normalizeWhitespace(String(body.audience ?? ""));
  const tone = normalizeWhitespace(String(body.tone ?? ""));
  const presetRaw = String(body.preset ?? "Founder");
  const action = body.action === "remix" ? "remix" : "generate";
  const sectionTargetRaw = String(body.sectionTarget ?? "");

  if (!idea) return { error: "Idea/topic is required." };
  if (idea.length > MAX_IDEA_LENGTH) return { error: `Idea/topic max length is ${MAX_IDEA_LENGTH} characters.` };
  if (audience.length > MAX_AUDIENCE_LENGTH) return { error: `Audience max length is ${MAX_AUDIENCE_LENGTH} characters.` };
  if (tone.length > MAX_TONE_LENGTH) return { error: `Tone max length is ${MAX_TONE_LENGTH} characters.` };
  if (!isTonePreset(presetRaw)) return { error: "Invalid tone preset." };

  let sectionTarget: SectionTarget | undefined;
  let currentResult: GenerationResult | undefined;

  if (action === "remix") {
    if (!isSectionTarget(sectionTargetRaw)) return { error: "Invalid section target for remix." };
    sectionTarget = sectionTargetRaw;
    if (!body.currentResult) return { error: "Current result is required for section remix." };
    currentResult = body.currentResult;
  }

  return {
    idea,
    audience,
    tone,
    preset: presetRaw,
    action,
    sectionTarget,
    currentResult,
  } as const;
}

function buildPrompt(params: {
  idea: string;
  audience: string;
  tone: string;
  preset: TonePreset;
  action: "generate" | "remix";
  sectionTarget?: SectionTarget;
  currentResult?: GenerationResult;
}) {
  const baseContext = `You are SignalForge, an expert social content strategist.

Input:
- Idea/Topic: ${params.idea}
- Audience: ${params.audience || "General audience"}
- User tone notes: ${params.tone || "None provided"}
- Preset: ${params.preset}
- Preset guidance: ${PRESET_GUIDANCE[params.preset]}`;

  if (params.action === "remix" && params.sectionTarget && params.currentResult) {
    return `${baseContext}

Task: Remix only the section "${params.sectionTarget}".
Keep all other sections exactly the same.

Current full pack JSON:
${JSON.stringify(params.currentResult, null, 2)}

Return ONLY strict JSON matching this schema:
{
  "longFormPost": "string",
  "shortPosts": ["string", "string", "string"],
  "hooks": ["string", "string", "string", "string", "string"],
  "titles": ["string", "string", "string", "string", "string", "string", "string", "string", "string", "string"],
  "ctas": ["string", "string", "string"]
}

Rules:
- Only improve/regenerate ${params.sectionTarget}; keep all other sections unchanged.
- No markdown code fences. JSON only.`;
  }

  return `${baseContext}

Task: Generate a full content pack.

Return ONLY strict JSON matching this schema:
{
  "longFormPost": "string",
  "shortPosts": ["string", "string", "string"],
  "hooks": ["string", "string", "string", "string", "string"],
  "titles": ["string", "string", "string", "string", "string", "string", "string", "string", "string", "string"],
  "ctas": ["string", "string", "string"]
}

Rules:
- longFormPost should be a LinkedIn-style post.
- shortPosts should be concise X/Threads-style posts.
- hooks should be catchy opening lines.
- titles should be scroll-stopping title ideas.
- ctas should be clear calls-to-action.
- No markdown code fences. JSON only.`;
}

function isValidResult(result: GenerationResult): boolean {
  return Boolean(
    result.longFormPost &&
      result.shortPosts?.length === 3 &&
      result.hooks?.length === 5 &&
      result.titles?.length === 10 &&
      result.ctas?.length === 3
  );
}

function makeDedupeKey(params: {
  idea: string;
  audience: string;
  tone: string;
  preset: TonePreset;
  action: "generate" | "remix";
  sectionTarget?: SectionTarget;
}) {
  const normalized = {
    idea: normalizeWhitespace(params.idea).toLowerCase(),
    audience: normalizeWhitespace(params.audience).toLowerCase(),
    tone: normalizeWhitespace(params.tone).toLowerCase(),
    preset: params.preset,
    action: params.action,
    sectionTarget: params.sectionTarget ?? "all",
  };
  return createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
}

export async function POST(req: NextRequest) {
  cleanupMaps();

  try {
    const body = (await req.json()) as GenerateBody;
    const validated = validateInput(body);

    if ("error" in validated) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const clientKey = getClientKey(req);
    const waitMs = checkCooldown(clientKey);
    if (waitMs > 0) {
      return NextResponse.json(
        { error: `You're going a bit fast. Please wait ${Math.ceil(waitMs / 1000)}s and try again.` },
        { status: 429 }
      );
    }

    const dedupeKey = makeDedupeKey(validated);
    const cached = dedupeCache.get(dedupeKey);
    const now = Date.now();

    if (cached && now - cached.at <= DEDUPE_TTL_MS) {
      return NextResponse.json({ result: cached.result, cached: true, dedupeTtlMs: DEDUPE_TTL_MS });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing ANTHROPIC_API_KEY environment variable." },
        { status: 500 }
      );
    }

    const anthropic = new Anthropic({ apiKey });
    const prompt = buildPrompt(validated);

    const msg = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 1800,
      messages: [{ role: "user", content: prompt }],
    });

    const text = msg.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    let result: GenerationResult;
    try {
      result = JSON.parse(text) as GenerationResult;
    } catch {
      return NextResponse.json(
        { error: "Model returned invalid JSON.", raw: text },
        { status: 502 }
      );
    }

    if (!isValidResult(result)) {
      return NextResponse.json(
        { error: "Model output did not match required structure.", raw: result },
        { status: 502 }
      );
    }

    dedupeCache.set(dedupeKey, { at: Date.now(), result });

    const entry: HistoryEntry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      input: {
        idea: validated.idea,
        audience: validated.audience,
        tone: validated.tone,
        preset: validated.preset,
        action: validated.action,
        sectionTarget: validated.sectionTarget,
      },
      result,
    };

    await appendHistory(entry);

    return NextResponse.json({
      result,
      entry,
      cached: false,
      dedupeTtlMs: DEDUPE_TTL_MS,
      estimatedInputTokens: estimateTokensFromText(
        validated.idea,
        validated.audience,
        validated.tone,
        validated.preset,
        validated.sectionTarget ?? "full"
      ),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
