import { NextResponse } from "next/server";

// Keep the health endpoint compatible with static export.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "ilp-web",
      timestamp: new Date().toISOString(),
    },
    { status: 200 },
  );
}
