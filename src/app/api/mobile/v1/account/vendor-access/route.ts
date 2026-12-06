import { NextResponse } from "next/server";
import { GET as getAccess, POST as requestAccess } from "@/app/api/account/vendor-access-request/route";
import { getBearerToken } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  if (!getBearerToken(request.headers)) return NextResponse.json({ error: "Sign in to check vendor access." }, { status: 401 });
  return getAccess(request);
}

export function POST(request: Request) {
  if (!getBearerToken(request.headers)) return NextResponse.json({ error: "Sign in to request vendor access." }, { status: 401 });
  return requestAccess(request);
}
