import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { generateAdminReport, getPreviousNepalDayRange, recordAdminReportFailure } from "@/lib/admin-reports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isAuthorized(request: Request, secret: string) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  const expectedBytes = Buffer.from(secret);
  const suppliedBytes = Buffer.from(supplied);
  return suppliedBytes.length === expectedBytes.length && timingSafeEqual(suppliedBytes, expectedBytes);
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not configured." }, { status: 503 });
  if (!isAuthorized(request, secret)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const range = getPreviousNepalDayRange();
    try {
      const report = await generateAdminReport({ reportType: "DAILY", range });
      return NextResponse.json({ success: true, report });
    } catch (error) {
      await recordAdminReportFailure({ reportType: "DAILY", range }).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    console.error("Scheduled Fit Bazar report failed:", error);
    return NextResponse.json({ error: "Scheduled report generation failed." }, { status: 500 });
  }
}
