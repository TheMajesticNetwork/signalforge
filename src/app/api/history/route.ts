import { NextResponse } from "next/server";
import { readHistory } from "@/lib/history";

export async function GET() {
  try {
    const history = await readHistory();
    return NextResponse.json({ history });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not load history." }, { status: 500 });
  }
}
