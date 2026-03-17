"use client";

import { useEffect, useMemo, useState } from "react";

type GenerationResult = {
  longFormPost: string;
  shortPosts: string[];
  hooks: string[];
  titles: string[];
  ctas: string[];
};

type HistoryEntry = {
  id: string;
  createdAt: string;
  input: {
    idea: string;
    audience?: string;
    tone?: string;
  };
  result: GenerationResult;
};

function CopyButton({ text }: { text: string }) {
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
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function Section({ title, children, copyText }: { title: string; children: React.ReactNode; copyText: string }) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        <CopyButton text={copyText} />
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const [idea, setIdea] = useState("");
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea, audience, tone }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate content");
      }
      setResult(data.result);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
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

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto max-w-5xl p-6 md:p-10">
        <h1 className="text-3xl font-bold">SignalForge</h1>
        <p className="mt-2 text-zinc-400">Turn one idea into multi-platform content with Anthropic.</p>

        <form onSubmit={onGenerate} className="mt-8 space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <label className="block text-sm">
            Idea / Topic *
            <textarea
              required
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
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 p-2"
                placeholder="e.g., startup founders"
              />
            </label>
            <label className="block text-sm">
              Tone (optional)
              <input
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="mt-1 w-full rounded-md border border-zinc-700 bg-zinc-950 p-2"
                placeholder="e.g., bold, practical"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-indigo-600 px-4 py-2 font-medium hover:bg-indigo-500 disabled:opacity-50"
          >
            {loading ? "Generating..." : "Generate Content"}
          </button>

          {error && <p className="text-sm text-red-400">{error}</p>}
        </form>

        {result && (
          <div className="mt-8 space-y-4">
            <div className="flex justify-end">
              <CopyButton text={allOutput} />
            </div>

            <Section title="Long-Form Post" copyText={result.longFormPost}>
              <p className="whitespace-pre-wrap text-sm text-zinc-200">{result.longFormPost}</p>
            </Section>

            <Section title="3 Short Posts" copyText={result.shortPosts.join("\n") }>
              <ul className="list-decimal space-y-2 pl-5 text-sm text-zinc-200">
                {result.shortPosts.map((post, i) => (
                  <li key={i} className="whitespace-pre-wrap">{post}</li>
                ))}
              </ul>
            </Section>

            <Section title="5 Hooks" copyText={result.hooks.join("\n") }>
              <ul className="list-decimal space-y-1 pl-5 text-sm text-zinc-200">
                {result.hooks.map((hook, i) => (
                  <li key={i}>{hook}</li>
                ))}
              </ul>
            </Section>

            <Section title="10 Title Ideas" copyText={result.titles.join("\n") }>
              <ul className="list-decimal space-y-1 pl-5 text-sm text-zinc-200">
                {result.titles.map((title, i) => (
                  <li key={i}>{title}</li>
                ))}
              </ul>
            </Section>

            <Section title="CTA Set (3)" copyText={result.ctas.join("\n") }>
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
                <p className="mt-1 text-sm"><span className="font-semibold">Idea:</span> {entry.input.idea}</p>
                <p className="mt-1 text-xs text-zinc-400">
                  {entry.input.audience ? `Audience: ${entry.input.audience} · ` : ""}
                  {entry.input.tone ? `Tone: ${entry.input.tone}` : ""}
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
