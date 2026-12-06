import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    error: "Separate vendor accounts are no longer created. Sign in to your Fit Bazar customer account and request vendor access.",
    requestUrl: "/account/vendor-access",
  }, { status: 410 });
}
