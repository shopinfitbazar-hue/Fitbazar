import type { Prisma } from "@prisma/client";
import { ProductStatus } from "@prisma/client";

export const publicVendorVisibilityFilter: Prisma.VendorWhereInput = {
  isApproved: true,
  isSuspended: false,

};

export const publicProductVendorFilter: Prisma.VendorWhereInput = {
  isApproved: true,
  isSuspended: false,
};

export const publicProductVisibilityFilter: Prisma.ProductWhereInput = {
  OR: [
    { status: ProductStatus.ACTIVE, isActive: true },
    { status: ProductStatus.OUT_OF_STOCK },
  ],
  vendor: publicProductVendorFilter,
};
