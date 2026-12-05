import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const { id } = await params;
    const report = await prisma.adminReport.findUnique({ where: { id }, select: { reportType: true, periodStart: true, pdf: true } });
    if (!report?.pdf) return NextResponse.json({ error: "Report file not found." }, { status: 404 });
    const dateParts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(report.periodStart);
    const dateValues = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
    const date = `${dateValues.year}-${dateValues.month}-${dateValues.day}`;
    const filename = `fitbazar-${report.reportType.toLowerCase()}-${date}.pdf`;
    return new NextResponse(new Uint8Array(report.pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Error downloading admin report:", error);
    return NextResponse.json({ error: "Could not download report." }, { status: 500 });
  }
}
