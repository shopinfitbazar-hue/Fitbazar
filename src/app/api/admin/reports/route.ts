import { NextResponse } from "next/server";
import { ADMIN_REPORT_TYPES, generateAdminReport, parseNepalDateRange, recordAdminReportFailure } from "@/lib/admin-reports";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const reports = await prisma.adminReport.findMany({
      orderBy: [{ periodStart: "desc" }, { generatedAt: "desc" }],
      take: 100,
      select: { id: true, reportType: true, periodStart: true, periodEnd: true, status: true, generationError: true, generatedAt: true, metrics: true },
    });
    return NextResponse.json({ reports });
  } catch (error) {
    console.error("Error loading admin report archive:", error);
    return NextResponse.json({ error: "Could not load reports." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const body = (await request.json().catch(() => ({}))) as { reportType?: unknown; startDate?: unknown; endDate?: unknown };
    if (typeof body.reportType !== "string" || !ADMIN_REPORT_TYPES.includes(body.reportType as (typeof ADMIN_REPORT_TYPES)[number])) {
      return NextResponse.json({ error: "Choose a supported report type." }, { status: 400 });
    }
    const range = parseNepalDateRange(body.startDate, body.endDate);
    if (!range) return NextResponse.json({ error: "Choose a valid date range of no more than 366 days." }, { status: 400 });

    const reportType = body.reportType as (typeof ADMIN_REPORT_TYPES)[number];
    try {
      const report = await generateAdminReport({ reportType, range, generatedByUserId: auth.session.user.id });
      return NextResponse.json({ report }, { status: 201 });
    } catch (error) {
      await recordAdminReportFailure({ reportType, range, generatedByUserId: auth.session.user.id }).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    console.error("Error generating admin report:", error);
    return NextResponse.json({ error: "Report generation failed. Please retry." }, { status: 500 });
  }
}
