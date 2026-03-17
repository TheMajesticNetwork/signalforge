import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { appendHistory, GenerationResult, HistoryEntry } from "@/lib/history";

const MODEL = "claude-3-5-sonnet-20241022";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const idea = (body.idea ?? "").trim();
    const audience = (body.audience ?? "").trim();
    const tone = (body.tone ?? "").trim();

    if (!idea) {
      return NextResponse.json({ error: "Idea/topic is required." }, { status: 400 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "Missing ANTHROPIC_API_KEY environment variable." },
        { status: 500 }
      );
    }

    const anthropic = new Anthropic({ apiKey });

    const prompt = `You are SignalForge, an expert social content strategist.

Given this input:
- Idea/Topic: ${idea}
- Audience: ${audience || "General audience"}
- Tone: ${tone || "Confident and practical"}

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

    if (
      !result.longFormPost ||
      result.shortPosts?.length !== 3 ||
      result.hooks?.length !== 5 ||
      result.titles?.length !== 10 ||
      result.ctas?.length !== 3
    ) {
      return NextResponse.json(
        { error: "Model output did not match required structure.", raw: result },
        { status: 502 }
      );
    }

    const entry: HistoryEntry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      input: { idea, audience, tone },
      result,
    };

    await appendHistory(entry);

    return NextResponse.json({ result, entry });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
