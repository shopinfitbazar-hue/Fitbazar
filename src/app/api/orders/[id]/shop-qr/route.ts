import { NextResponse } from "next/server";
import { allowsShopQr, bankReference, detectShopQrMime } from "@/lib/shop-payment";
import { prisma } from "@/lib/prisma";
import { requireVendorRequest, requireCustomerSession } from "@/lib/server-auth";
import { requireMobileCustomer } from "@/lib/mobile-api-auth";
import { MobileAuthError } from "@/lib/mobile-auth";

type Context = { params: Promise<{ id: string }> };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const configuredQrLimit = Number(process.env.MAX_ORDER_QR_BYTES);
const maxOrderQrBytes = Number.isSafeInteger(configuredQrLimit) && configuredQrLimit > 0
  ? Math.min(configuredQrLimit, 10 * 1024 * 1024)
  : 2 * 1024 * 1024;

async function handle(req: Request, ctx: Context) {
  const vendorView = new URL(req.url).searchParams.get("view") === "vendor";
  if (req.method !== "GET" && req.headers.get("origin") && req.headers.get("origin") !== new URL(req.url).origin) return reply({error:"Forbidden"},403);
  const { id } = await ctx.params;
  let owner: {vendorId:string} | {customerId:string};
  if (vendorView) {
    const auth = await requireVendorRequest(req);
    if ("error" in auth) return reply({error:auth.error},auth.error === "Unauthorized" ? 401 : 403);
    owner = {vendorId:auth.vendor.id};
  } else if (req.headers.has("authorization")) {
    const auth = await requireMobileCustomer(req);
    owner = {customerId:auth.user.id};
  } else {
    const auth = await requireCustomerSession();
    if ("error" in auth) return reply({error:auth.error},403);
    owner = {customerId:auth.session.user.id};
  }
  const order = await prisma.order.findFirst({where:{id,...owner},select:{status:true,paymentStatus:true,paymentMethod:true}});
  if (!order) return reply({error:"Order not found"},404);
  const eligible = allowsShopQr(order);
  if (req.method === "GET") {
    const qr = await prisma.orderShopQr.findUnique({where:{orderId:id}});
    return reply({eligible,image:eligible && qr ? "data:"+qr.mime+";base64,"+Buffer.from(qr.image).toString("base64") : null, reference:qr?.reference ?? null});
  }
  if (!eligible) return reply({error:"This order is not eligible for shop QR payment."},409);
  const max = vendorView ? maxOrderQrBytes : 96;
  const reader = req.body?.getReader();
  if (!reader) return reply({error:"Empty attachment"},400);
  let length = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    length += part.value.length;
    if (length > max) {
      await reader.cancel();
      const limit = max >= 1024 * 1024 ? `${(max / (1024 * 1024)).toFixed(max % (1024 * 1024) ? 1 : 0)} MB` : `${Math.ceil(max / 1024)} KB`;
      return reply({error:`QR attachment exceeds the configured ${limit} limit.`},413);
    }
    chunks.push(part.value);
  }
  const bytes = Buffer.concat(chunks);
  if (vendorView) {
    const mime = detectShopQrMime(bytes);
    if (!mime || mime !== req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()) return reply({error:"Choose a valid PNG, JPEG or WebP image."},400);
    // Immutable per order: a customer who has already scanned it must never see a swapped payee.
    const result = await prisma.orderShopQr.createMany({data:[{orderId:id,image:new Uint8Array(bytes),mime}],skipDuplicates:true});
    if (!result.count) return reply({error:"A QR is already attached to this order."},409);
  } else {
    if (req.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({error:"Expected a bank reference."},415);
    let reference: string | null = null;
    try { const body = JSON.parse(bytes.toString("utf8")); reference = bankReference(body.reference); } catch { /* Invalid references fail validation below. */ }
    if (!reference) return reply({error:"Enter the bank transaction reference (4-64 characters)."},400);
    const result = await prisma.orderShopQr.updateMany({where:{orderId:id,reference:null},data:{reference}});
    if (!result.count) return reply({error:"No QR available or reference already submitted."},409);
  }
  return reply({ok:true});
}
async function route(req:Request,ctx:Context) {
  try { return await handle(req,ctx); }
  catch(error) { return error instanceof MobileAuthError ? reply({error:error.message},error.status) : reply({error:"Unable to access this order attachment."},500); }
}
export { route as GET, route as POST };
