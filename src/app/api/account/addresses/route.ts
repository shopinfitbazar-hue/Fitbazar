import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCustomerSession } from "@/lib/server-auth";
import { hasRequiredAddressFields, sanitizeAddressInput } from "@/lib/address-input";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const auth = await requireCustomerSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });

    const addresses = await prisma.address.findMany({
      where: { userId: auth.session.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ addresses });
  } catch (error) {
    console.error("Error fetching addresses:", error);
    return NextResponse.json({ error: "Failed to fetch addresses" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireCustomerSession();
    if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.error === "Unauthorized" ? 401 : 403 });
    const parsed = sanitizeAddressInput(await request.json().catch(() => null));
    const addressInput = parsed.value;
    if (!addressInput) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!hasRequiredAddressFields(addressInput)) {
      return NextResponse.json({ error: "Missing required address fields" }, { status: 400 });
    }

    const address = await prisma.$transaction(async (tx) => {
      const userId = auth.session.user.id;
      const existingCount = await tx.address.count({ where: { userId } });
      const isDefault = addressInput.isDefault === true || existingCount === 0;
      if (isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return tx.address.create({ data: { ...addressInput, label: addressInput.label || "HOME", userId, isDefault } });
    });

    return NextResponse.json({ address }, { status: 201 });
  } catch (error) {
    console.error("Error creating address:", error);
    return NextResponse.json({ error: "Failed to create address" }, { status: 500 });
  }
}
