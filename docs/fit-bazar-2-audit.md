# Fit Bazar 2.0 implementation audit

The public shop route is already available at `/shop/[vendorSlug]`. Use it as the destination for marketplace discovery and printed shop codes. A printed code needs a stable vendor identifier so it continues to resolve after a shop changes its slug.

Vendor settings already store the shop name, logo, banner, description, category and phone. The settings API derives the vendor identifier from the authenticated session and updates the owner and vendor in a Prisma transaction. It also reads PAN and bank information for the owner. Public shop components need an explicit selection of public fields.

The WhatsApp number in site settings belongs to Fit Bazar. Product enquiries need an optional vendor-configured contact. Build product enquiry URLs from the public product URL and the selected shop contact. Validate social handles before constructing external links.

Existing vendor product, order, payout, settings and stats routes provide the starting points for bulk editing and dashboard improvements. Scope every bulk mutation to the authenticated vendor and validate the entire selection before committing.

Use the existing order-routing logic for multi-shop checkout. Verify per-vendor totals, fulfillment and customer order history during regression testing.

The December upgrade adds nullable vendor contacts in migration `20261203000100_vendor_social`. Apply it before running the updated website. Existing shops start with empty social fields.

Approved, unsuspended shops can be visited by slug. The public catalogue supports search, sorting and pagination. Marketplace discovery includes recent shops and the shared card layout uses less vertical space.

Vendor store preview provides printable QR codes and PNG/SVG downloads. Scans resolve the vendor ID to the current public slug. Vendor dashboard counts visits, QR requests and storefront social clicks using AnalyticsEvent records. QR requests can include repeated scans and link previews.

Bulk changes use the existing owner-authorized per-product operations and retain failed selections. Edited products enter the existing moderation queue. The image uploader retains completed uploads and allows retry of remaining files.

Release verification still requires a migrated test database, browser and handset testing, two vendor accounts for isolation checks, and a multi-vendor checkout exercise.

## Master Redesign Audit And Current Status (2026-12-04)

### Architecture and root causes

- The existing source of truth remains the Next.js application and its Prisma-backed APIs. The Expo customer app calls the same backend; this work adds no database, API service, auth provider, or mock catalogue.
- The website image uploader previously had a fixed 8 MB client limit and canvas-to-JPEG conversion. That path can reject large but valid images and browsers commonly cannot decode HEIC/HEIF into canvas. It also re-encoded already-good sources, which can soften product images.
- The Expo product-image picker imposed the same fixed size ceiling and a lossy quality conversion. Shop payment QR data is a separate flow from product imagery and must not be aggressively resized or compressed.
- The older order-specific QR endpoint stores bytes in the existing database, so it intentionally validates PNG/JPEG/WebP signatures and MIME consistency. Permanent shop payment QR images use the existing Cloudinary URL field and can accept additional provider-supported formats.
- The vendor settings API already persisted `paymentQr`, but the website settings form did not expose it. This has now been added to the website editor.
- Vendor product updates deliberately reset a changed product to `DRAFT` and `isActive: false` for admin review. Vendor order status transitions deliberately exclude cancellation; the API reserves that operation to admin. Those existing moderation and fulfillment rules remain unchanged.
- The product listing exposed two labels (`Recommended` and `What's new`) for the same `newest` sort value; the duplicate option is removed.

### Implemented in this pass

- Replaced fixed client upload-size rejection and browser canvas conversion with original-file uploads; Cloudinary signatures now bind the upload folder and supported format allowlist.
- Added upload progress and a concurrency cap of three for multi-photo batches in web and mobile. Successful photos are retained when other files fail, and failed files can be retried.
- Separated product and permanent shop-payment QR uploads into signed Cloudinary folders. QR delivery is converted to PNG without resizing, and the older per-order QR endpoint checks byte signatures instead of trusting MIME metadata.
- Added the permanent payment QR editor/preview/remove action to website vendor settings, matching the mobile editor.
- Added product photo reordering controls on web and mobile; the first image remains the cover.
- Added vendor WhatsApp/TikTok actions to marketplace cards, removed invalid nested-link behavior, and cleaned the duplicate sort option.
- Aligned website global surfaces and controls with the existing navy/gold/white app palette, increased delivered image quality, and added focused upload-policy/QR signature tests.
- Added a storefront QR preview and shareable stable shop link in the vendor app. This is separate from the payment QR.

### Verification

- `npm test`: passed, including upload-signature, QR byte-signature, QR delivery URL, payment allocation and cart guardrails.
- `npx tsc --noEmit --incremental false`: passed.
- `npm run mobile:typecheck`: passed after the storefront-QR addition.
- `npx expo export --platform android`: passed; Metro exported the Android JS bundle.
- `npm run build:local`: passed after the final QR-delivery changes.
- Live Cloudinary uploads, QR scans from physical screens, Android/iOS device layouts, real checkout/payment, and two-vendor authorization were not exercised in this workspace. No live-provider or handset result is claimed.
- Load capacity was not benchmarked in this pass; no 5,000/100,000 concurrent-user capacity claim is made.

### Remaining product work / policy decisions

- The requested vendor rejection gesture cannot safely be added as a client-only action: the existing API explicitly rejects vendor cancellation. It requires an approved cancellation/refund/restock policy and a backend audit trail before a reject action can be exposed.
- The mobile product editor continues to use the existing admin-approval flow. New availability toggles, order rejection, product bulk tools, preview parity and fuller analytics remain separate product work; no UI-only controls were added for backend operations that do not exist.
- Final release still needs real Cloudinary credential uploads, readable QR scan tests on Android/iPhone, responsive browser screenshots at phone/tablet/desktop widths, and end-to-end customer/vendor orders with test accounts and configured payment providers.
