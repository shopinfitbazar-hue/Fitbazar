import { allowsShopQr, bankReference, detectShopQrMime, isVendorPaymentQrUrl, normalizeShopQrPaymentReferences } from "../src/lib/shop-payment";
import { buildSignedUploadParams, parseUploadPurpose } from "../src/lib/upload-policy";
import assert from "node:assert/strict";
import { approximateDeliveryArea, deliveryAreaDetails, deliveryAreaSuggestions, normalizeDeliveryComponents } from "../src/lib/delivery-places";
import { productSocialLinks, shopWhatsAppUrl } from "../packages/shared-utils/src";
import { acceptsMobileSession } from "../src/lib/mobile-route-access";
import { createFitBazarApiClient } from "../packages/shared-api/src";
import { normalizeTikTokUrl, vendorTikTokUrl } from "../src/lib/tiktok-url";
import {
  buildBroadcastRecipientReport,
  escapeHtml,
  getRecipientNotificationLink,
  normalizeBroadcastAudience,
  normalizeBroadcastLink,
  validateBroadcastContent,
} from "../src/lib/admin-notifications";
import { categoryQueryValue, normalizeCategory } from "../src/lib/categories";
import { runCartStateTests } from "./cart-state.test";
import { runMobileCartStateTests } from "./mobile-cart-state.test";
import { isPrivateNoStorePath, privateNoStoreHeaders, publicCacheHeaders } from "../src/lib/cache-control";
import { getGoogleOAuthCallbackUrls, hasConfiguredGoogleOAuth } from "../src/lib/google-auth";
import { redactSensitiveValue, safeErrorMessage } from "../src/lib/log-redaction";
import { hasConfiguredMailTransport } from "../src/lib/mailer";
import { getQrImageUrl, getSafeImageUrl } from "../src/lib/media";
import { hasConfiguredConnectIps, hasConfiguredEsewa, hasConfiguredFonepay, hasConfiguredKhalti, hasConfiguredLocalCards } from "../src/lib/payment-config";
import { allocateAmountAcrossSubtotals, buildVendorOrderBreakdown, calculateOrderAmounts, groupItemsByVendor } from "../src/lib/order-routing";
import { isSupportedPaymentMethod, mapProviderMethod } from "../src/lib/payment-types";
import {
  normalizeProductLookupTerm,
  pickBestProductLookupCandidate,
  productAliasTerms,
  publicProductAliasWhere,
  publicProductIdentityWhere,
  scoreProductLookupCandidate,
} from "../src/lib/product-lookup";
import { deriveProductStatus } from "../src/lib/product-status";
import { getDeliveryMessage, isValidNepalPincode, resolvePincode } from "../src/lib/pincode";
import { searchSuggestions, suggestionHref } from "../src/lib/search-suggestions";
import { buildSearchVocabulary, correctCatalogSearchQuery, searchEditDistance } from "../src/lib/search-matching";
import { getShippingAmount } from "../src/lib/shipping";
import { buildAppUrl, hashOpaqueToken } from "../src/lib/tokens";
import { t } from "../src/lib/translations";
import { getVendorAccessState } from "../src/lib/vendor-access";
import { normalizeVendorAccessRequestInput } from "../src/lib/vendor-access-request";
import { resolvePostLoginPath } from "../src/lib/auth-redirect";
import { getPreviousNepalDayRange, parseNepalDateRange } from "../src/lib/report-period";
import { buildAdminReportPdf, buildOrderScopePdf } from "../src/lib/report-pdf";
import { resolveCredentialMobileApp } from "../src/lib/mobile-app-role";
import { isAdminOrderTransitionAllowed } from "../src/lib/order-transitions";
import { formatPriceNpr as formatSharedPriceNpr, toQueryString } from "../packages/shared-utils/src";

assert.equal(normalizeTikTokUrl("https://www.tiktok.com/@shop/video/123"), "https://www.tiktok.com/@shop/video/123");
assert.equal(normalizeTikTokUrl("https://tiktok.com.example.com/video/123"), undefined);
assert.equal(normalizeTikTokUrl("http://www.tiktok.com/@shop"), undefined);
assert.equal(normalizeTikTokUrl(null), null);
assert.equal(vendorTikTokUrl("@shop"), "https://www.tiktok.com/@shop");
console.log("PASS TikTok product links require HTTPS and a TikTok host");

function run(name: string, fn: () => void) {
  fn();
  console.log(`PASS ${name}`);
}

function runAsync(name: string, fn: () => Promise<void>) {
  void fn().then(() => console.log(`PASS ${name}`)).catch((error) => {
    console.error(`FAIL ${name}`, error);
    process.exitCode = 1;
  });
}

function restoreEnv(previous: Record<string, string | undefined>) {
  Object.entries(previous).forEach(([key, value]) => {
    if (value === undefined) {
      delete process.env[key];
      return;
    }

    process.env[key] = value;
  });
}

runCartStateTests(run);
runMobileCartStateTests(run);

run("mobile token handoff is limited to routes with their own mobile authorization", () => {
  assert.equal(acceptsMobileSession("/api/account/vendor-access-request", "POST", "Bearer test"), true);
  assert.equal(acceptsMobileSession("/api/vendor/orders/id/status", "PATCH", "Bearer test"), true);
  assert.equal(acceptsMobileSession("/api/vendor/orders/id/status", "PATCH", null), false);
  assert.equal(acceptsMobileSession("/api/admin/orders", "GET", "Bearer test"), false);
  assert.equal(acceptsMobileSession("/api/vendor/payouts", "GET", "Bearer test"), false);
  assert.equal(acceptsMobileSession("/api/account/vendor-access-request", "DELETE", "Bearer test"), false);
});

run("known delivery areas fill checkout fields without requiring a pin", () => {
  assert.ok(deliveryAreaSuggestions("").length > 0);
  assert.equal(deliveryAreaSuggestions("New Baneshwor")[0]?.placeId, "area:baneshwor");
  assert.equal(deliveryAreaSuggestions("बौद्ध")[0]?.placeId, "area:boudha");
  const boudha = deliveryAreaSuggestions("Boudhanath, Kathmandu")[0];
  assert.deepEqual(deliveryAreaDetails(boudha.placeId), {
    formattedAddress: "Boudha / Boudhanath, Kathmandu", district: "Kathmandu", zone: "Kathmandu", pincode: "44600",
  });
  assert.deepEqual(normalizeDeliveryComponents("Kathmandu District", "Kathmandu", "Bagmati", ""), {
    district: "Kathmandu", zone: "Kathmandu", pincode: "44600",
  });
  assert.equal(normalizeDeliveryComponents("Lalitpur District", "Kathmandu", "Bagmati", "44700").district, "Lalitpur District");
  assert.equal(approximateDeliveryArea(27.7225, 85.3608)?.approximate, true);
  assert.equal(approximateDeliveryArea(28.2, 83.9), null);
});

run("shop links open an empty WhatsApp chat and prioritize the product TikTok", () => {
  assert.equal(shopWhatsAppUrl("9841234567"), "https://wa.me/9779841234567");
  assert.equal(shopWhatsAppUrl("https://example.com/9841234567"), null);
  assert.deepEqual(productSocialLinks("+977 9841234567", "https://vt.tiktok.com/sample/", "@shop"), {
    whatsapp: "https://wa.me/9779841234567", tiktok: "https://vt.tiktok.com/sample/",
  });
  assert.equal(productSocialLinks(null, "https://tiktok.com.example.com/", "@shop").tiktok, "https://www.tiktok.com/@shop");
});

run("admin cannot bypass vendor acceptance or cancel after delivery", () => {
  assert.equal(isAdminOrderTransitionAllowed("PENDING", "RECEIVED"), false);
  assert.equal(isAdminOrderTransitionAllowed("PENDING", "CANCELLED"), true);
  assert.equal(isAdminOrderTransitionAllowed("RECEIVED", "PACKED"), true);
  assert.equal(isAdminOrderTransitionAllowed("PACKED", "PENDING"), false);
  assert.equal(isAdminOrderTransitionAllowed("DELIVERED", "CANCELLED"), false);
  assert.equal(isAdminOrderTransitionAllowed("CANCELLATION_REVIEW", "CANCELLED"), false);
});

run("shop QR references are validated and scoped to each vendor order", () => {
  assert.deepEqual(normalizeShopQrPaymentReferences({ shopA: "ABCD-1234", shopB: "EFGH5678", extra: "IGNORED" }, ["shopA", "shopB", "shopA"]), {
    shopA: "ABCD-1234",
    shopB: "EFGH5678",
  });
  assert.equal(normalizeShopQrPaymentReferences({ shopA: "ABCD" }, ["shopA", "shopB"]), null);
  assert.equal(normalizeShopQrPaymentReferences(null, ["shopA"]), null);
});

run("catalog search corrects common customer spelling without a hardcoded alias", () => {
  const vocabulary = buildSearchVocabulary([
    { name: "Silk Embroidered Saree", category: "Ethnic Wear", tags: ["wedding"] },
    { name: "Classic Oxford Shirt", category: "Men" },
  ]);

  assert.equal(correctCatalogSearchQuery("sari", vocabulary), "saree");
  assert.equal(correctCatalogSearchQuery("shrit", vocabulary), "shirt");
  assert.equal(correctCatalogSearchQuery("silk sari", vocabulary), "silk saree");
  assert.equal(searchEditDistance("sari", "saree"), 2);
});

run("vendor access requests validate business details and trim user input", () => {
  assert.deepEqual(normalizeVendorAccessRequestInput({ shopName: "  Silk House  ", category: " Sarees ", phone: " 9800000000 " }), {
    shopName: "Silk House",
    category: "Sarees",
    phone: "9800000000",
  });
  assert.equal(normalizeVendorAccessRequestInput({ shopName: " " }), null);
  assert.equal(normalizeVendorAccessRequestInput({ shopName: "x".repeat(121) }), null);
  assert.equal(normalizeVendorAccessRequestInput(null), null);
});

run("approved vendors are sent to their dashboard after login", () => {
  assert.equal(resolvePostLoginPath("/account/dashboard", "VENDOR"), "/vendor/dashboard");
  assert.equal(resolvePostLoginPath("/products?sort=newest", "VENDOR"), "/vendor/dashboard");
  assert.equal(resolvePostLoginPath("/vendor/dashboard", "VENDOR", false), "/account/vendor-access");
  assert.equal(resolvePostLoginPath("/vendor/products", "VENDOR"), "/vendor/products");
  assert.equal(resolvePostLoginPath("/products", "CUSTOMER"), "/products");
});

run("cache headers keep public CDN cache and private no-store separate", () => {
  assert.deepEqual(publicCacheHeaders(120), {
    "Cache-Control": "public, s-maxage=120, stale-while-revalidate=1440",
    "CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=1440",
    "Vercel-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=1440",
  });
  assert.deepEqual(privateNoStoreHeaders(), {
    "Cache-Control": "private, no-store, max-age=0, must-revalidate",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
  });
  assert.equal(isPrivateNoStorePath("/api/payments/initiate"), true);
  assert.equal(isPrivateNoStorePath("/api/mobile/v1/customer/orders"), true);
  assert.equal(isPrivateNoStorePath("/api/products"), false);
});

run("log redaction masks secrets, tokens, and database urls", () => {
  const redacted = redactSensitiveValue({
    DATABASE_URL: "postgresql://user:password@host/db?schema=public",
    headers: { authorization: "Bearer abc.def.ghi" },
    redirectUrl: "https://example.com/callback?token=raw-token&pidx=visible",
    message: "password=secret token=abc",
  }) as Record<string, unknown>;

  assert.equal(redacted.DATABASE_URL, "[REDACTED]");
  assert.deepEqual(redacted.headers, { authorization: "[REDACTED]" });
  assert.equal(redacted.redirectUrl, "https://example.com/callback?token=***&pidx=***");
  assert.equal(redacted.message, "password=*** token=***");
  assert.equal(safeErrorMessage(new Error("postgresql://user:password@host/db failed")), "postgresql://user:***@host/db failed");
});

run("category aliases normalize to canonical values", () => {
  assert.equal(normalizeCategory("men"), "Men");
  assert.equal(normalizeCategory("sports"), "Sportswear");
  assert.equal(categoryQueryValue("ethnic"), "Ethnic Wear");
});

run("translation fallback stays safe", () => {
  assert.equal(t("home", "ne"), "गृहपृष्ठ");
  assert.equal(t("missing_key", "en"), "missing_key");
});

run("vendor access state blocks pending and suspended vendors", () => {
  assert.deepEqual(getVendorAccessState({ isApproved: true, isSuspended: false }), { canOperate: true, reason: null });
  assert.equal(getVendorAccessState({ isApproved: false, isSuspended: false }).reason, "Vendor pending approval");
  assert.equal(getVendorAccessState({ isApproved: true, isSuspended: true }).reason, "Vendor suspended");
  assert.equal(getVendorAccessState({ isApproved: true, isSuspended: true, deletedAt: new Date() }).reason, "Vendor deleted");
});

run("admin report dates use Nepal midnight boundaries and reject invalid ranges", () => {
  const day = parseNepalDateRange("2026-12-04", "2026-12-04");
  assert.equal(day?.periodStart.toISOString(), "2026-12-03T18:15:00.000Z");
  assert.equal(day?.periodEnd.toISOString(), "2026-12-04T18:15:00.000Z");
  assert.equal(parseNepalDateRange("2026-12-05", "2026-12-04"), null);
  assert.equal(parseNepalDateRange("2026-01-01", "2027-01-02"), null);
  const previous = getPreviousNepalDayRange(new Date("2026-12-04T18:30:00.000Z"));
  assert.equal(previous.startDate, "2026-12-04");
  assert.equal(getPreviousNepalDayRange(new Date("2026-12-04T18:14:59.999Z")).startDate, "2026-12-03");
});

runAsync("admin PDF renderer emits a valid PDF document", async () => {
  const range = parseNepalDateRange("2026-12-04", "2026-12-04")!;
  const pdf = await buildAdminReportPdf("Daily platform report", range, {
    vendors: { total: 12, new: 1, active: 10, suspended: 1, deleted: 0 },
    customers: { total: 20, new: 2 },
    products: { total: 40, active: 35, new: 3 },
    orders: { total: 4, pending: 1, accepted: 1, cancelled: 0, completed: 2, verifiedSalesNpr: 1200, verifiedPaymentsNpr: 1200, pendingPaymentsNpr: 0, paymentMethods: { COD: 3, SHOP_QR: 1 } },
    activity: { shopVisits: 2, productViews: 5, whatsappClicks: 1, tiktokClicks: 1, adminActions: 2, systemErrors: "Unavailable" },
  });
  assert.equal(pdf.subarray(0, 5).toString("ascii"), "%PDF-");
  assert.ok(pdf.byteLength > 500);
});

run("shared mobile sign-in routes vendor accounts to vendor-scoped access", () => {
  assert.equal(resolveCredentialMobileApp("CUSTOMER_APP", "VENDOR"), "VENDOR_APP");
  assert.equal(resolveCredentialMobileApp("CUSTOMER_APP", "CUSTOMER"), "CUSTOMER_APP");
  assert.equal(resolveCredentialMobileApp("VENDOR_APP", "VENDOR"), "VENDOR_APP");
  assert.equal(resolveCredentialMobileApp("CUSTOMER_APP", "DELIVERY"), "CUSTOMER_APP");
});

run("order routing groups items by vendor and preserves totals", () => {
  const grouped = groupItemsByVendor([
    { productId: "p1", vendorId: "v1", price: 1000, quantity: 1 },
    { productId: "p2", vendorId: "v2", price: 1500, quantity: 2 },
    { productId: "p3", vendorId: "v1", price: 800, quantity: 1 },
  ]);
  assert.equal(grouped.v1.length, 2);
  assert.equal(grouped.v2.length, 1);

  const amounts = calculateOrderAmounts({
    items: grouped.v1,
    commissionPct: 8,
    couponDiscountPct: 10,
    shippingAmount: 100,
  });
  assert.equal(amounts.subtotal, 1800);
  assert.equal(amounts.totalAmount, 1720);
  assert.equal(amounts.commissionAmt, 144);
});

run("order routing allocations stay balanced across vendors", () => {
  const allocations = allocateAmountAcrossSubtotals(350, [1000, 2000, 500]);
  assert.equal(allocations.length, 3);
  assert.equal(allocations.reduce((sum, value) => sum + value, 0), 350);
});

run("pincode validation resolves Nepal delivery messaging", () => {
  assert.equal(isValidNepalPincode("44600"), true);
  assert.equal(isValidNepalPincode("1234"), false);
  const delivery = getDeliveryMessage("44600", new Date("2026-03-20T00:00:00Z"));
  assert.equal(delivery.ok, true);
  assert.match(delivery.message, /Kathmandu/);
});

run("non-Kathmandu pincodes are recognized but not serviceable yet", () => {
  const resolved = resolvePincode("44900");
  assert.equal(resolved?.district, "Other Nepal");
  assert.equal(resolved?.zone, "Other Nepal");
  assert.equal(resolved?.serviceable, false);
  const delivery = getDeliveryMessage("44700");
  assert.equal(delivery.ok, false);
  assert.match(delivery.message, /Kathmandu only/);
});

run("google oauth config detection rejects placeholders", () => {
  assert.equal(
    hasConfiguredGoogleOAuth({ clientId: "your-google-client-id", clientSecret: "your-google-client-secret" }),
    false,
  );
  assert.equal(
    hasConfiguredGoogleOAuth({ clientId: "your_google_client_id", clientSecret: "your_google_client_secret" }),
    false,
  );
  assert.equal(
    hasConfiguredGoogleOAuth({ clientId: "real-client-id.apps.googleusercontent.com", clientSecret: "real-secret" }),
    true,
  );
});

run("google callback urls are derived from NEXTAUTH_URL safely", () => {
  const urls = getGoogleOAuthCallbackUrls("http://localhost:3002/");
  assert.equal(urls.nextAuthCallback, "http://localhost:3002/api/auth/callback/google");
  assert.equal(urls.loginPage, "http://localhost:3002/login");
});

run("absolute app urls fall back to Vercel envs safely", () => {
  const previous = {
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    SITE_URL: process.env.SITE_URL,
    APP_URL: process.env.APP_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL_URL: process.env.VERCEL_URL,
  };

  delete process.env.NEXTAUTH_URL;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.SITE_URL;
  delete process.env.APP_URL;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  process.env.VERCEL_URL = "fitbazar.vercel.app";
  assert.equal(buildAppUrl("/verify-email"), "https://fitbazar.vercel.app/verify-email");

  restoreEnv(previous);
});

run("absolute app urls prefer canonical site url over local NextAuth in production", () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    SITE_URL: process.env.SITE_URL,
    APP_URL: process.env.APP_URL,
    VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL: process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL_URL: process.env.VERCEL_URL,
    NEXT_PUBLIC_VERCEL_URL: process.env.NEXT_PUBLIC_VERCEL_URL,
  };

  Object.assign(process.env, { NODE_ENV: "production" });
  process.env.NEXTAUTH_URL = "http://localhost:3002";
  process.env.NEXT_PUBLIC_SITE_URL = "https://fit-bazar.com";
  delete process.env.SITE_URL;
  delete process.env.APP_URL;
  delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
  delete process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  delete process.env.VERCEL_URL;
  delete process.env.NEXT_PUBLIC_VERCEL_URL;

  assert.equal(buildAppUrl("/reset-password"), "https://fit-bazar.com/reset-password");

  restoreEnv(previous);
});

run("mail transport config rejects missing and placeholder Resend keys", () => {
  const previous = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
  };

  delete process.env.RESEND_API_KEY;
  assert.equal(hasConfiguredMailTransport(), false);

  process.env.RESEND_API_KEY = "your-resend-api-key";
  assert.equal(hasConfiguredMailTransport(), false);

  process.env.RESEND_API_KEY = "re_real_secret";
  assert.equal(hasConfiguredMailTransport(), true);

  restoreEnv(previous);
});

run("safe image urls reject local machine hosts and malformed values", () => {
  const fallback = "https://picsum.photos/seed/fallback/900/1200";
  assert.equal(getSafeImageUrl("http://localhost:3000/uploads/demo.jpg", fallback), fallback);
  assert.equal(getSafeImageUrl("not-a-url", fallback), fallback);
  assert.equal(getSafeImageUrl("/images/local-banner.jpg", fallback), "/images/local-banner.jpg");
  assert.equal(getSafeImageUrl("https://images.example.com/banner.jpg", fallback), "https://images.example.com/banner.jpg");
});

run("shop QR delivery changes to PNG without resizing the uploaded code", () => {
  assert.equal(
    getQrImageUrl("https://res.cloudinary.com/fitbazar/image/upload/shop-qr.heic"),
    "https://res.cloudinary.com/fitbazar/image/upload/f_png/shop-qr.heic",
  );
  assert.equal(getQrImageUrl("https://example.com/qr.png"), "https://example.com/qr.png");
});

run("admin broadcast notifications keep links local and content bounded", () => {
  assert.equal(normalizeBroadcastAudience("VENDORS"), "VENDORS");
  assert.equal(normalizeBroadcastAudience("bad-value"), "CUSTOMERS");
  assert.equal(normalizeBroadcastLink("https://evil.example/phish"), "/account/notifications");
  assert.equal(normalizeBroadcastLink("//evil.example/phish"), "/account/notifications");
  assert.equal(normalizeBroadcastLink("/products?tag=sale"), "/products?tag=sale");
  assert.equal(getRecipientNotificationLink("VENDOR", "/account/notifications"), "/vendor/dashboard");
  assert.equal(getRecipientNotificationLink("CUSTOMER", "/account/notifications"), "/account/notifications");
  assert.equal(escapeHtml("<script>alert('x')</script>"), "&lt;script&gt;alert(&#039;x&#039;)&lt;/script&gt;");
  assert.deepEqual(validateBroadcastContent({ title: "", message: "hello" }), { ok: false, error: "Title and message are required." });
  assert.equal(validateBroadcastContent({ title: "Sale", message: "hello" }).ok, true);
});

run("admin broadcast recipient report is admin-only and starts without email leakage", () => {
  const report = buildBroadcastRecipientReport([
    { id: "u1", name: "Asha", email: "asha@example.com", role: "CUSTOMER" },
    { id: "u2", name: null, email: "vendor@example.com", role: "VENDOR" },
  ]);

  assert.equal(report.length, 2);
  assert.equal(report[0].notificationSent, true);
  assert.equal(report[0].emailSent, false);
  assert.equal(report[1].role, "VENDOR");
});

run("token hashing is deterministic and opaque", () => {
  const token = "sample-reset-token";
  const first = hashOpaqueToken(token);
  const second = hashOpaqueToken(token);
  assert.equal(first, second);
  assert.notEqual(first, token);
});

run("shipping logic respects delivery type and free-delivery threshold", () => {
  assert.equal(getShippingAmount({ subtotal: 2500, deliveryMethod: "standard", freeDeliveryThreshold: 2000 }), 0);
  assert.equal(getShippingAmount({ subtotal: 900, deliveryMethod: "express", freeDeliveryThreshold: 2000 }), 250);
  assert.equal(getShippingAmount({ subtotal: 900, deliveryMethod: "pickup", freeDeliveryThreshold: 2000 }), 0);
});

run("shared utilities format NPR and build stable query strings", () => {
  assert.equal(formatSharedPriceNpr(1299), "NPR\u00a01,299");
  assert.equal(toQueryString({ q: "shirt", page: 2, empty: "", color: ["Black", "Gold"] }), "?q=shirt&page=2&color=Black&color=Gold");
});

run("product status derivation keeps hidden, draft, and stock rules deterministic", () => {
  assert.equal(deriveProductStatus({ requestedStatus: "ACTIVE", stock: 8 }), "ACTIVE");
  assert.equal(deriveProductStatus({ requestedStatus: "ACTIVE", stock: 0 }), "OUT_OF_STOCK");
  assert.equal(deriveProductStatus({ requestedStatus: "HIDDEN", stock: 12 }), "HIDDEN");
  assert.equal(deriveProductStatus({ requestedStatus: "DRAFT", stock: 12 }), "DRAFT");
  assert.equal(deriveProductStatus({ stock: 0, isActive: true }), "OUT_OF_STOCK");
});

run("product detail links tolerate ids, copied names, and old short aliases", () => {
  assert.deepEqual(productAliasTerms("silk-kurta"), ["silk", "kurta"]);
  assert.deepEqual(productAliasTerms("Silk Embroidered Kurta"), ["Silk", "Embroidered", "Kurta"]);
  assert.deepEqual(productAliasTerms("x-y"), []);
  assert.equal(normalizeProductLookupTerm("kurtaaaa"), "kurta");

  const identityWhere = publicProductIdentityWhere("Silk Embroidered Kurta");
  const identityAnd = identityWhere.AND as unknown[];
  assert.ok(Array.isArray(identityAnd));
  assert.deepEqual((identityAnd[1] as { OR: unknown }).OR, [
    { slug: "Silk Embroidered Kurta" },
    { slug: "silk-embroidered-kurta" },
    { id: "Silk Embroidered Kurta" },
  ]);

  const aliasWhere = publicProductAliasWhere("silk-kurta");
  assert.ok(aliasWhere);
  const aliasAnd = aliasWhere.AND as unknown[];
  assert.ok(Array.isArray(aliasAnd));
  assert.deepEqual(aliasAnd.slice(1), [
    { name: { contains: "silk", mode: "insensitive" } },
    { name: { contains: "kurta", mode: "insensitive" } },
  ]);

  const silkKurta = {
    id: "p1",
    slug: "silk-embroidered-kurta",
    name: "Silk Embroidered Kurta",
    category: "Men",
    tags: ["kurta", "silk"],
    totalSold: 80,
  };

  assert.ok(scoreProductLookupCandidate("silk-ebroderry-kurtaaaa", silkKurta) >= 3.2);
  assert.equal(
    pickBestProductLookupCandidate("silk-ebroderry-kurtaaaa", [
      {
        id: "p2",
        slug: "woolen-jacket-nepal",
        name: "Woolen Jacket Nepal",
        category: "Men",
        tags: ["jacket"],
        totalSold: 200,
      },
      silkKurta,
    ])?.slug,
    "silk-embroidered-kurta",
  );
});

run("search product suggestions cannot create fake product detail links", () => {
  const productSuggestions = searchSuggestions.filter((item) => item.type === "product");
  assert.ok(productSuggestions.length > 0);

  for (const suggestion of productSuggestions) {
    const href = suggestionHref(suggestion);
    assert.match(href, /^\/products\?q=/);
    assert.doesNotMatch(href, /^\/products\/[^?]+$/);
  }
});

run("payment methods hide cleanly when env vars are missing", () => {
  const env = {
    KHALTI_SECRET_KEY: "",
    ESEWA_PRODUCT_CODE: "",
    ESEWA_SECRET_KEY: "",
    CONNECTIPS_MERCHANT_ID: "",
    CONNECTIPS_APP_ID: "",
    CONNECTIPS_GATEWAY_URL: "",
    CONNECTIPS_VERIFY_URL: "",
    FONEPAY_MERCHANT_CODE: "",
    FONEPAY_GATEWAY_URL: "",
    FONEPAY_VERIFY_URL: "",
    KHALTI_ENABLE_LOCAL_CARD: "false",
  };

  assert.equal(hasConfiguredKhalti(env), false);
  assert.equal(hasConfiguredEsewa(env), false);
  assert.equal(hasConfiguredConnectIps(env), false);
  assert.equal(hasConfiguredFonepay(env), false);
  assert.equal(hasConfiguredLocalCards(env), false);
});

run("local cards only show when Khalti and card flag are both enabled", () => {
  const env = {
    KHALTI_SECRET_KEY: "live-secret",
    KHALTI_ENABLE_LOCAL_CARD: "true",
  };

  assert.equal(hasConfiguredLocalCards(env), true);
});

run("supported payment methods stay constrained and human-readable", () => {
  assert.equal(isSupportedPaymentMethod("COD"), true);
  assert.equal(isSupportedPaymentMethod("SHOP_QR"), true);
  assert.equal(isSupportedPaymentMethod("BANK_TRANSFER"), false);
  assert.equal(mapProviderMethod("LOCAL_CARD"), "Local Cards");
  assert.equal(mapProviderMethod("CONNECTIPS"), "connectIPS");
  assert.equal(mapProviderMethod("KHALTI"), "KHALTI");
});

run("shop QR is only available for accepted, unpaid COD orders", () => {
  const order = {paymentMethod:"COD",paymentStatus:"PENDING",status:"RECEIVED"};
  assert.ok(allowsShopQr(order));
  for (const status of ["PENDING","DELIVERED","CANCELLED","DISPUTED"]) assert.ok(!allowsShopQr({...order,status}));
  assert.ok(!allowsShopQr({...order,paymentStatus:"PAID"}));
  assert.ok(!allowsShopQr({...order,paymentMethod:"KHALTI"}));
  assert.equal(bankReference("  TX-1234 "), "TX-1234");
  assert.equal(isVendorPaymentQrUrl("https://res.cloudinary.com/fitbazar/image/upload/pay-qr.png"), true);
  assert.equal(isVendorPaymentQrUrl("http://res.cloudinary.com/fitbazar/image/upload/pay-qr.png"), false);
  assert.equal(isVendorPaymentQrUrl("https://example.com/pay-qr.png"), false);
  for (const value of [null, {}, "", "A".repeat(65), "<html>"]) assert.equal(bankReference(value), null);
  assert.equal(detectShopQrMime(Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a])), "image/png");
  assert.equal(detectShopQrMime(Uint8Array.from([0xff,0xd8,0xff,0x00])), "image/jpeg");
  assert.equal(detectShopQrMime(Uint8Array.from([0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50])), "image/webp");
  assert.equal(detectShopQrMime(Uint8Array.from(Buffer.from("not a png"))), null);
});

run("signed image uploads only allow supported formats and isolated purpose folders", () => {
  assert.equal(parseUploadPurpose(undefined), "product");
  assert.equal(parseUploadPurpose("shop-qr"), "shop-qr");
  assert.equal(parseUploadPurpose("admin"), null);
  assert.deepEqual(buildSignedUploadParams("product", 123), {
    timestamp: 123,
    folder: "fit-bazar-products",
    allowed_formats: "jpg,jpeg,png,webp,heic,heif,avif",
  });
  assert.equal(buildSignedUploadParams("shop-qr", 123).folder, "fit-bazar-shop-qr");
});

run("shop QR checkout preview matches vendor order totals after coupon and shipping allocations", () => {
  const breakdown = buildVendorOrderBreakdown({
    items: [
      { productId: "p1", vendorId: "v1", price: 100, quantity: 2 },
      { productId: "p2", vendorId: "v2", price: 300, quantity: 1 },
    ],
    couponDiscountTotal: 25,
    shippingAmount: 10,
    vendorById: {
      v1: { vendorName: "Shop One", paymentQr: "https://res.cloudinary.com/fitbazar/image/upload/qr-1.png" },
      v2: { vendorName: "Shop Two", paymentQr: "https://res.cloudinary.com/fitbazar/image/upload/qr-2.png" },
    },
  });
  assert.deepEqual(breakdown.map((vendor) => vendor.totalAmount), [194, 291]);
  assert.equal(breakdown.reduce((sum, vendor) => sum + vendor.totalAmount, 0), 485);
});

async function testInvoiceDownload() {
  const headersSeen: Array<string | null> = [];
  const client = createFitBazarApiClient({
    baseUrl: "https://fitbazar.example",
    getAccessToken: "expired-token",
    refreshAccessToken: async () => "refreshed-token",
    fetchImpl: async (url, options) => {
      assert.equal(String(url), "https://fitbazar.example/api/orders/order%2F123/invoice");
      const headers = new Headers(options?.headers);
      assert.equal(headers.get("Accept"), "application/pdf");
      headersSeen.push(headers.get("Authorization"));
      return headersSeen.length === 1
        ? new Response(null, { status: 401 })
        : new Response("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } });
    },
  });
  assert.equal(Buffer.from(await client.downloadOrderInvoice("order/123")).toString(), "%PDF-1.4");
  assert.deepEqual(headersSeen, ["Bearer expired-token", "Bearer refreshed-token"]);

  const notPdf = createFitBazarApiClient({
    baseUrl: "https://fitbazar.example",
    fetchImpl: async () => new Response("<html>Login</html>", { headers: { "Content-Type": "text/html" } }),
  });
  await assert.rejects(notPdf.downloadOrderInvoice("order-123"), /not a PDF/);
}

void testInvoiceDownload().then(
  () => console.log("PASS invoice download refreshes authentication and rejects non-PDF responses"),
  (error: unknown) => { console.error(error); process.exitCode = 1; },
);

async function testScopedReportPdf() {
  const range = parseNepalDateRange("2026-12-06", "2026-12-06");
  assert.ok(range);
  const orders = Array.from({ length: 25 }, (_, index) => ({
    orderNumber: `FB-${index + 1}`,
    createdAt: range.periodStart,
    status: index === 0 ? "PENDING" : "DELIVERED",
    paymentMethod: "COD",
    paymentStatus: index === 0 ? "PENDING" : "PAID",
    totalAmount: 125.5,
    vendor: { shopName: "Test Shop" },
    invoice: index === 0 ? null : { invoiceNumber: `INV-${index + 1}`, emailStatus: "SENT" },
  }));
  const [empty, multiple] = await Promise.all([
    buildOrderScopePdf("Empty shop report", range, []),
    buildOrderScopePdf("Multi-page shop report", range, orders),
  ]);
  assert.equal(empty.subarray(0, 5).toString(), "%PDF-");
  assert.equal(multiple.subarray(0, 5).toString(), "%PDF-");
  assert.ok((multiple.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length > 1);
}

void testScopedReportPdf().then(
  () => console.log("PASS scoped order report renders empty and multi-page PDFs"),
  (error: unknown) => { console.error(error); process.exitCode = 1; },
);
