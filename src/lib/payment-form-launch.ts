import crypto from "node:crypto";
import { buildAppUrl } from "@/lib/tokens";

type PaymentFormPayload = {
  action: string;
  fields: Record<string, string | number>;
  expiresAt: number;
};

function launchSecret() {
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || process.env.ESEWA_SECRET_KEY;
  if (!secret) throw new Error("Payment launch signing secret is not configured.");
  return secret;
}

function sign(payload: string) {
  return crypto.createHmac("sha256", launchSecret()).update(payload).digest("base64url");
}

export function createPaymentFormLaunchUrl(action: string, fields: Record<string, string | number>) {
  const payload = Buffer.from(JSON.stringify({ action, fields, expiresAt: Date.now() + 10 * 60_000 } satisfies PaymentFormPayload)).toString("base64url");
  return buildAppUrl(`/api/payments/form?payload=${encodeURIComponent(payload)}&signature=${encodeURIComponent(sign(payload))}`);
}

export function verifyPaymentFormLaunch(payload: string, signature: string): PaymentFormPayload | null {
  const expected = sign(payload);
  if (expected.length !== signature.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as PaymentFormPayload;
    const action = new URL(decoded.action);
    const isEsewa = action.protocol === "https:" && (action.hostname === "esewa.com.np" || action.hostname.endsWith(".esewa.com.np"));
    if (!isEsewa || decoded.expiresAt < Date.now() || !decoded.fields || typeof decoded.fields !== "object") return null;
    return decoded;
  } catch {
    return null;
  }
}
