import { NextResponse } from "next/server";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { MobileAuthError } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { sanitizeAddressInput } from "@/lib/address-input";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireMobileCustomer(request);
    const { id } = await params;
    const parsed = sanitizeAddressInput(await request.json().catch(() => null));
    if (!parsed.value) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const existing = await prisma.address.findFirst({ where: { id, userId: auth.user.id }, select: { id: true, isDefault: true } });
    if (!existing) return NextResponse.json({ error: "Address not found." }, { status: 404 });

    const address = await prisma.$transaction(async (tx) => {
      if (parsed.value!.isDefault === true) await tx.address.updateMany({ where: { userId: auth.user.id }, data: { isDefault: false } });
      const updated = await tx.address.update({ where: { id }, data: parsed.value! });
      if (parsed.value!.isDefault === false && existing.isDefault) {
        const nextDefault = await tx.address.findFirst({ where: { userId: auth.user.id, id: { not: id } }, orderBy: { createdAt: "desc" }, select: { id: true } });
        if (nextDefault) await tx.address.update({ where: { id: nextDefault.id }, data: { isDefault: true } });
        else return tx.address.update({ where: { id }, data: { isDefault: true } });
      }
      return updated;
    });
    return NextResponse.json({ address });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Unable to update address." }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireMobileCustomer(request);
    const { id } = await params;
    const existing = await prisma.address.findFirst({ where: { id, userId: auth.user.id }, select: { id: true, isDefault: true } });
    if (!existing) return NextResponse.json({ error: "Address not found." }, { status: 404 });
    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id } });
      if (existing.isDefault) {
        const nextDefault = await tx.address.findFirst({ where: { userId: auth.user.id }, orderBy: { createdAt: "desc" }, select: { id: true } });
        if (nextDefault) await tx.address.update({ where: { id: nextDefault.id }, data: { isDefault: true } });
      }
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Unable to delete address." }, { status: 500 });
  }
}
