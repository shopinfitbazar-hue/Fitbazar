import { NextResponse } from "next/server";
import { findOrCreateGoogleMobileUser, verifyGoogleIdToken } from "@/lib/mobile-google-auth";
import { createMobileSessionForAccountRole, MobileAuthError } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    if (typeof body.idToken !== "string" || !body.idToken.trim()) {
      return NextResponse.json({ error: "Google ID token is required." }, { status: 400 });
    }

    const google = await verifyGoogleIdToken(body.idToken.trim());
    const user = await findOrCreateGoogleMobileUser(google, body.idToken.trim());

    return NextResponse.json(await createMobileSessionForAccountRole(user.id, body.deviceId));
  } catch (error) {
    if (error instanceof MobileAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Mobile Google sign-in error:", error);
    return NextResponse.json({ error: "Unable to sign in with Google right now." }, { status: 500 });
  }
}
