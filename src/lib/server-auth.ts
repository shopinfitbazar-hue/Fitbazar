import { getServerSession } from "next-auth";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getVendorAccessState } from "@/lib/vendor-access";
import { getBearerToken, loadMobileSession, MobileAuthError } from "@/lib/mobile-auth";

type AuthError =
  | { error: "Unauthorized" | "Forbidden" | "Account suspended" | "Customer account required" | "Vendor account not linked" | "Vendor not found" | "Delivery account not linked" }
  | { error: "Vendor suspended" | "Vendor deleted" }
  | { error: "Vendor pending approval" }
  | { error: "Delivery partner suspended" };
type UserSessionResult = { session: Session };
type VendorSessionResult = {
  session: Session;
  vendor: {
    id: string;
    shopName: string;
    slug: string;
    isApproved: boolean;
    isSuspended: boolean;
    deletedAt: Date | null;
    commissionPct: number;
  };
};
type DeliverySessionResult = {
  session: Session;
  deliveryPartner: {
    id: string;
    isActive: boolean;
    isSuspended: boolean;
    provider: string;
  };
};

type RequireVendorSessionOptions = {
  allowPending?: boolean;
  allowSuspended?: boolean;
};

const vendorSessionSelect = {
  id: true,
  shopName: true,
  slug: true,
  isApproved: true,
  isSuspended: true,
  deletedAt: true,
  commissionPct: true,
} as const;

async function resolveVendorForSession(session: Session) {
  const tokenVendorId = session.user.vendorId || null;

  if (tokenVendorId) {
    const vendor = await prisma.vendor.findUnique({
      where: { id: tokenVendorId },
      select: vendorSessionSelect,
    });

    if (vendor) return vendor;
  }

  return prisma.vendor.findUnique({
    where: { userId: session.user.id },
    select: vendorSessionSelect,
  });
}

export async function requireUserSession(): Promise<AuthError | UserSessionResult> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return { error: "Unauthorized" };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      role: true,
      isBanned: true,
    },
  });

  if (!user) {
    return { error: "Unauthorized" };
  }

  if (user.isBanned) {
    return { error: "Account suspended" };
  }

  session.user.role = user.role;

  return { session };
}

export async function requireCustomerSession(): Promise<AuthError | UserSessionResult> {
  const sessionResult = await requireUserSession();
  if ("error" in sessionResult) return sessionResult;

  if (sessionResult.session.user.role !== "CUSTOMER") {
    return { error: "Customer account required" };
  }

  return sessionResult;
}

export async function requireVendorSession(
  options: RequireVendorSessionOptions = {},
): Promise<AuthError | VendorSessionResult> {
  const sessionResult = await requireUserSession();
  if ("error" in sessionResult) return sessionResult;

  const { session } = sessionResult;

  if (session.user.role !== "VENDOR" && session.user.role !== "ADMIN") {
    return { error: "Forbidden" };
  }

  const vendor = await resolveVendorForSession(session);

  if (!vendor) {
    return { error: "Vendor account not linked" };
  }

  session.user.vendorId = vendor.id;

  const accessState = getVendorAccessState(vendor);
  if (!accessState.canOperate) {
    if (accessState.reason === "Vendor deleted") return { error: "Vendor deleted" };
    if (accessState.reason === "Vendor suspended" && !options.allowSuspended) {
      return { error: "Vendor suspended" };
    }

    if (accessState.reason === "Vendor pending approval" && !options.allowPending) {
      return { error: "Vendor pending approval" };
    }
  }

  return { session, vendor };
}

export async function requireVendorRequest(
  request: Request,
  options: RequireVendorSessionOptions = {},
): Promise<AuthError | VendorSessionResult> {
  if (!request.headers.has("authorization")) return requireVendorSession(options);

  try {
    const mobile = await loadMobileSession(getBearerToken(request.headers));
    if (mobile.app !== "VENDOR_APP" || mobile.user.role !== "VENDOR" || !mobile.user.vendorId) {
      return { error: "Forbidden" };
    }

    const vendor = await prisma.vendor.findUnique({
      where: { id: mobile.user.vendorId },
      select: vendorSessionSelect,
    });
    if (!vendor) return { error: "Vendor not found" };

    const accessState = getVendorAccessState(vendor);
    if (!accessState.canOperate) {
      if (accessState.reason === "Vendor deleted") return { error: "Vendor deleted" };
      if (accessState.reason === "Vendor suspended" && !options.allowSuspended) return { error: "Vendor suspended" };
      if (accessState.reason === "Vendor pending approval" && !options.allowPending) return { error: "Vendor pending approval" };
    }

    const session = {
      user: { id: mobile.user.id, role: mobile.user.role, vendorId: vendor.id },
    } as Session;
    return { session, vendor };
  } catch (error) {
    if (error instanceof MobileAuthError) {
      if (error.status === 401) return { error: "Unauthorized" };
      if (error.message.includes("suspended")) return { error: "Vendor suspended" };
      return { error: "Forbidden" };
    }
    throw error;
  }
}

export async function requireAdminSession(): Promise<AuthError | UserSessionResult> {
  const sessionResult = await requireUserSession();
  if ("error" in sessionResult) return sessionResult;

  const { session } = sessionResult;

  if (session.user.role !== "ADMIN") {
    return { error: "Forbidden" };
  }

  return { session };
}

export async function requireDeliverySession(): Promise<AuthError | DeliverySessionResult> {
  const sessionResult = await requireUserSession();
  if ("error" in sessionResult) return sessionResult;

  const { session } = sessionResult;

  if (session.user.role !== "DELIVERY" && session.user.role !== "ADMIN") {
    return { error: "Forbidden" };
  }

  const deliveryPartner = await prisma.deliveryPartner.findUnique({
    where: { userId: session.user.id },
    select: {
      id: true,
      isActive: true,
      isSuspended: true,
      provider: true,
    },
  });

  if (!deliveryPartner) {
    return { error: "Delivery account not linked" };
  }

  if (!deliveryPartner.isActive || deliveryPartner.isSuspended) {
    return { error: "Delivery partner suspended" };
  }

  return { session, deliveryPartner };
}
