export type MobileAppName = "CUSTOMER_APP" | "VENDOR_APP" | "DELIVERY_APP";
export type AccountRoleName = "CUSTOMER" | "VENDOR" | "DELIVERY" | "ADMIN";

export function resolveCredentialMobileApp(requestedApp: MobileAppName, role: AccountRoleName): MobileAppName {
  return requestedApp === "CUSTOMER_APP" && role === "VENDOR" ? "VENDOR_APP" : requestedApp;
}
