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
