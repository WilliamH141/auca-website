import { NextResponse } from "next/server";

export async function GET() {
  try {
    const res = await fetch("https://api.chess.com/pub/puzzle", {
      // Next's timed cache hands out the old copy while it refreshes, so after a
      // quiet spell visitors would get a puzzle from days ago. The CDN header
      // below does the caching instead, and never serves an expired copy.
      cache: "no-store",
      headers: {
        "User-Agent": "AucklandUniChessClub/1.0",
      },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Failed to fetch puzzle" },
        { status: 502 },
      );
    }

    const data = await res.json();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=300" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch puzzle" },
      { status: 500 },
    );
  }
}
