import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    const { searchParams } = new URL(request.url);
    const take = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 100);
    const logs = await prisma.adminActionLog.findMany({
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        details: true,
        createdAt: true,
        actor: { select: { name: true, email: true } },
      },
    });
    return NextResponse.json({ logs });
  } catch (error) {
    console.error("Error loading admin audit log:", error);
    return NextResponse.json({ error: "Could not load admin activity." }, { status: 500 });
  }
}
