"use client";

import { useEffect, useMemo, useState } from "react";
import {
  estimateTokensFromText,
  GenerationResult,
  SectionTarget,
  TONE_PRESETS,
  TonePreset,
} from "@/lib/generation";

type HistoryEntry = {
  id: string;
  createdAt: string;
  input: {
    idea: string;
    audience?: string;
    tone?: string;
    preset?: TonePreset;
    action?: "generate" | "remix";
    sectionTarget?: SectionTarget;
  };
  result: GenerationResult;
};

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <button
      onClick={onCopy}
      className="rounded-md border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
      type="button"
    >
      {copied ? "Copied" : label}
    </button>
  );
}

function Section({
  title,
  children,
  copyText,
  onRemix,
  remixing,
}: {
  title: string;
  children: React.ReactNode;
  copyText: string;
  onRemix: () => void;
  remixing: boolean;
}) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRemix}
            disabled={remixing}
            className="rounded-md border border-indigo-500/60 px-3 py-1 text-xs text-indigo-200 hover:bg-indigo-900/30 disabled:opacity-50"
          >
            {remixing ? "Remixing..." : "Remix section"}
          </button>
          <CopyButton text={copyText} />
        </div>
      </div>
      {children}
    </section>
  );
}

function toMarkdown(result: GenerationResult): string {
  return [
    "# SignalForge Content Pack",
    "",
    "## Long-Form Post",
    result.longFormPost,
    "",
    "## Short Posts",
    ...result.shortPosts.map((p, i) => `${i + 1}. ${p}`),
    "",
    "## Hooks",
    ...result.hooks.map((h, i) => `${i + 1}. ${h}`),
    "",
    "## Titles",
    ...result.titles.map((t, i) => `${i + 1}. ${t}`),
    "",
    "## CTAs",
    ...result.ctas.map((c, i) => `${i + 1}. ${c}`),
  ].join("\n");
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [idea, setIdea] = useState("");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState("");
  const [preset, setPreset] = useState<TonePreset>("Founder");

  const [loading, setLoading] = useState(false);
  const [remixingSection, setRemixingSection] = useState<SectionTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [metaMessage, setMetaMessage] = useState<string | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  async function loadHistory() {
    const res = await fetch("/api/history", { cache: "no-store" });
    const data = await res.json();
    setHistory(data.history ?? []);
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function requestGenerate(payload: {
    action: "generate" | "remix";
    sectionTarget?: SectionTarget;
    currentResult?: GenerationResult;
  }) {
    setError(null);
    setMetaMessage(null);

    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idea,
        audience,
        tone,
        preset,
        action: payload.action,
        sectionTarget: payload.sectionTarget,
        currentResult: payload.currentResult,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to generate content");
    }

    if (data.cached) {
      setMetaMessage("Returned cached result (dedupe buffer hit).");
    } else if (payload.action === "remix") {
      setMetaMessage(`Remixed ${payload.sectionTarget} successfully.`);
    } else {
      setMetaMessage("Generated fresh content pack.");
    }

    setResult(data.result);
    await loadHistory();
  }

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await requestGenerate({ action: "generate" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  async function onRemix(sectionTarget: SectionTarget) {
    if (!result) return;
    setRemixingSection(sectionTarget);
    try {
      await requestGenerate({ action: "remix", sectionTarget, currentResult: result });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setRemixingSection(null);
    }
  }

  const allOutput = useMemo(() => {
    if (!result) return "";
    return [
      "Long-Form Post:\n" + result.longFormPost,
      "Short Posts:\n" + result.shortPosts.map((p, i) => `${i + 1}. ${p}`).join("\n"),
      "Hooks:\n" + result.hooks.map((h, i) => `${i + 1}. ${h}`).join("\n"),
      "Titles:\n" + result.titles.map((t, i) => `${i + 1}. ${t}`).join("\n"),
      "CTAs:\n" + result.ctas.map((c, i) => `${i + 1}. ${c}`).join("\n"),
    ].join("\n\n");
  }, [result]);

  const tokenEstimate = useMemo(
    () => estimateTokensFromText(idea, audience, tone, preset),
    [idea, audience, tone, preset]
  );

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl p-6 md:p-10">
        <h1 className="text-3xl font-bold">SignalForge v1.1</h1>
        <p className="mt-2 text-zinc-400">Turn one idea into multi-platform content with Anthropic.</p>

        <form onSubmit={onGenerate} className="mt-8 space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <label className="block text-sm">
            Idea / Topic *
            <textarea
              required
              maxLength={800}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 p-2"
              rows={3}
              placeholder="e.g., Why small teams should automate repetitive reporting"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block text-sm">
              Audience (optional)
              <input
                maxLength={240}
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 p-2"
                placeholder="e.g., startup founders"
              />
            </label>
            <label className="block text-sm">
              Tone notes (optional)
              <input
                maxLength={180}
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 p-2"
                placeholder="e.g., bold, practical"
              />
            </label>
          </div>

          <label className="block text-sm">
            Tone preset
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as TonePreset)}
              className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 p-2"
            >
              {TONE_PRESETS.map((presetName) => (
                <option key={presetName} value={presetName}>
                  {presetName}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-md border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs text-zinc-400">
            Estimated request size: ~{tokenEstimate} tokens
          </div>

          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50"
          >
            {loading ? "Generating..." : "Generate Content"}
          </button>

          {error && <p className="text-sm text-red-400">{error}</p>}
          {metaMessage && <p className="text-sm text-emerald-400">{metaMessage}</p>}
        </form>

        {result && (
          <div className="mt-8 space-y-4">
            <div className="flex flex-wrap justify-end gap-2">
              <CopyButton text={allOutput} label="Copy all" />
              <button
                type="button"
                onClick={() => downloadFile("signalforge-pack.md", toMarkdown(result), "text/markdown")}
                className="rounded-md border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                Export Markdown
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile("signalforge-pack.json", JSON.stringify(result, null, 2), "application/json")
                }
                className="rounded-md border border-zinc-700 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                Export JSON
              </button>
            </div>

            <Section
              title="Long-Form Post"
              copyText={result.longFormPost}
              onRemix={() => onRemix("longFormPost")}
              remixing={remixingSection === "longFormPost"}
            >
              <p className="whitespace-pre-wrap text-sm text-zinc-200">{result.longFormPost}</p>
            </Section>

            <Section
              title="3 Short Posts"
              copyText={result.shortPosts.join("\n")}
              onRemix={() => onRemix("shortPosts")}
              remixing={remixingSection === "shortPosts"}
            >
              <ul className="list-decimal space-y-2 pl-5 text-sm text-zinc-200">
                {result.shortPosts.map((post, i) => (
                  <li key={i} className="whitespace-pre-wrap">
                    {post}
                  </li>
                ))}
              </ul>
            </Section>

            <Section
              title="5 Hooks"
              copyText={result.hooks.join("\n")}
              onRemix={() => onRemix("hooks")}
              remixing={remixingSection === "hooks"}
            >
              <ul className="list-decimal space-y-1 pl-5 text-sm text-zinc-200">
                {result.hooks.map((hook, i) => (
                  <li key={i}>{hook}</li>
                ))}
              </ul>
            </Section>

            <Section
              title="10 Title Ideas"
              copyText={result.titles.join("\n")}
              onRemix={() => onRemix("titles")}
              remixing={remixingSection === "titles"}
            >
              <ul className="list-decimal space-y-1 pl-5 text-sm text-zinc-200">
                {result.titles.map((title, i) => (
                  <li key={i}>{title}</li>
                ))}
              </ul>
            </Section>

            <Section
              title="CTA Set (3)"
              copyText={result.ctas.join("\n")}
              onRemix={() => onRemix("ctas")}
              remixing={remixingSection === "ctas"}
            >
              <ul className="list-decimal space-y-1 pl-5 text-sm text-zinc-200">
                {result.ctas.map((cta, i) => (
                  <li key={i}>{cta}</li>
                ))}
              </ul>
            </Section>
          </div>
        )}

        <section className="mt-10 rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <h2 className="text-lg font-semibold">Recent History</h2>
          <p className="mb-3 mt-1 text-xs text-zinc-400">Stored locally in data/history.json</p>
          <div className="space-y-3">
            {history.slice(0, 8).map((entry) => (
              <article key={entry.id} className="rounded-md border border-zinc-800 bg-zinc-950/70 p-3">
                <p className="text-xs text-zinc-500">{new Date(entry.createdAt).toLocaleString()}</p>
                <p className="mt-1 text-sm">
                  <span className="font-semibold">Idea:</span> {entry.input.idea}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  {entry.input.audience ? `Audience: ${entry.input.audience} · ` : ""}
                  {entry.input.tone ? `Tone: ${entry.input.tone} · ` : ""}
                  {entry.input.preset ? `Preset: ${entry.input.preset}` : ""}
                  {entry.input.action === "remix" && entry.input.sectionTarget
                    ? ` · Remixed: ${entry.input.sectionTarget}`
                    : ""}
                </p>
              </article>
            ))}
            {!history.length && <p className="text-sm text-zinc-400">No history yet.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
