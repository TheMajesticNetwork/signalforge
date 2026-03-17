import { promises as fs } from "fs";
import path from "path";
import { GenerationResult, SectionTarget, TonePreset } from "@/lib/generation";

export type HistoryEntry = {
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

const dataDir = path.join(process.cwd(), "data");
const historyFile = path.join(dataDir, "history.json");

async function ensureHistoryFile() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    await fs.access(historyFile);
  } catch {
    await fs.writeFile(historyFile, "[]", "utf8");
  }
}

export async function readHistory(): Promise<HistoryEntry[]> {
  await ensureHistoryFile();
  const raw = await fs.readFile(historyFile, "utf8");
  const parsed = JSON.parse(raw) as HistoryEntry[];
  return parsed.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export async function appendHistory(entry: HistoryEntry): Promise<void> {
  const history = await readHistory();
  history.unshift(entry);
  const trimmed = history.slice(0, 50);
  await fs.writeFile(historyFile, JSON.stringify(trimmed, null, 2), "utf8");
}
