export type VendorAccessInput = {
  isApproved: boolean;
  isSuspended: boolean;
  deletedAt?: Date | string | null;
};

export function getVendorAccessState(vendor: VendorAccessInput) {
  if (vendor.deletedAt) {
    return {
      canOperate: false,
      reason: "Vendor deleted" as const,
    };
  }

  if (vendor.isSuspended) {
    return {
      canOperate: false,
      reason: "Vendor suspended" as const,
    };
  }

  if (!vendor.isApproved) {
    return {
      canOperate: false,
      reason: "Vendor pending approval" as const,
    };
  }

  return {
    canOperate: true,
    reason: null,
  };
}
