import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCustomerSession } from "@/lib/server-auth";
import { sanitizeAddressInput } from "@/lib/address-input";

export const dynamic = "force-dynamic";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireCustomerSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const { id } = await params;
    const parsed = sanitizeAddressInput(await request.json().catch(() => null));
    if (!parsed.value) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const existing = await prisma.address.findFirst({
      where: { id, userId: auth.session.user.id },
      select: { id: true, isDefault: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Address not found" }, { status: 404 });
    }

    const address = await prisma.$transaction(async (tx) => {
      const userId = auth.session.user.id;
      if (parsed.value!.isDefault === true) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      const updated = await tx.address.update({ where: { id }, data: parsed.value! });
      if (parsed.value!.isDefault === false && existing.isDefault) {
        const nextDefault = await tx.address.findFirst({ where: { userId, id: { not: id } }, orderBy: { createdAt: "desc" }, select: { id: true } });
        if (nextDefault) await tx.address.update({ where: { id: nextDefault.id }, data: { isDefault: true } });
        else return tx.address.update({ where: { id }, data: { isDefault: true } });
      }
      return updated;
    });

    return NextResponse.json({ address });
  } catch (error) {
    console.error("Error updating address:", error);
    return NextResponse.json({ error: "Failed to update address" }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireCustomerSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const { id } = await params;

    const existing = await prisma.address.findFirst({
      where: { id, userId: auth.session.user.id },
      select: { id: true, isDefault: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Address not found" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id } });
      if (existing.isDefault) {
        const nextDefault = await tx.address.findFirst({ where: { userId: auth.session.user.id }, orderBy: { createdAt: "desc" }, select: { id: true } });
        if (nextDefault) await tx.address.update({ where: { id: nextDefault.id }, data: { isDefault: true } });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting address:", error);
    return NextResponse.json({ error: "Failed to delete address" }, { status: 500 });
  }
}
