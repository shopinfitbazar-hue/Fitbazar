import { NextResponse } from "next/server";
import { MobileAuthError } from "@/lib/mobile-auth";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { buildMobileSavingsNudge } from "@/lib/mobile-savings-nudge";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireMobileCustomer(request);
    const nudge = await buildMobileSavingsNudge(auth.user.id);
    return NextResponse.json({ nudge });
  } catch (error) {
    if (error instanceof MobileAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Error building mobile savings nudge:", error);
    return NextResponse.json({ error: "Failed to build savings nudge." }, { status: 500 });
  }
}
