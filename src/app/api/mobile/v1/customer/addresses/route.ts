import { NextResponse } from "next/server";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { MobileAuthError } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { hasRequiredAddressFields, sanitizeAddressInput } from "@/lib/address-input";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireMobileCustomer(request);
    const addresses = await prisma.address.findMany({
      where: { userId: auth.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return NextResponse.json({ addresses });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Unable to load addresses." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireMobileCustomer(request);
    const parsed = sanitizeAddressInput(await request.json().catch(() => null));
    const addressInput = parsed.value;
    if (!addressInput) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!hasRequiredAddressFields(addressInput)) return NextResponse.json({ error: "Complete all required address fields." }, { status: 400 });

    const address = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({ where: { userId: auth.user.id } });
      const isDefault = addressInput.isDefault === true || existingCount === 0;
      if (isDefault) await tx.address.updateMany({ where: { userId: auth.user.id }, data: { isDefault: false } });
      return tx.address.create({
        data: { ...addressInput, userId: auth.user.id, label: addressInput.label || "HOME", isDefault },
      });
    });
    return NextResponse.json({ address }, { status: 201 });
  } catch (error) {
    if (error instanceof MobileAuthError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "Unable to save address." }, { status: 500 });
  }
}
