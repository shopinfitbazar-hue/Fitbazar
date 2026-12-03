import { verifyPaymentFormLaunch } from "@/lib/payment-form-launch";

export const dynamic = "force-dynamic";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] || character);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const payload = url.searchParams.get("payload") || "";
  const signature = url.searchParams.get("signature") || "";
  const launch = verifyPaymentFormLaunch(payload, signature);

  if (!launch) {
    return new Response("Payment link is invalid or expired.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }

  const actionOrigin = new URL(launch.action).origin;
  const fields = Object.entries(launch.fields)
    .map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(String(value))}">`)
    .join("");
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>FitBazar Secure Payment</title></head><body><p>Opening secure payment...</p><form id="payment" method="post" action="${escapeHtml(launch.action)}">${fields}<noscript><button type="submit">Continue to payment</button></noscript></form><script>document.getElementById("payment").submit()</script></body></html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Content-Security-Policy": `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action ${actionOrigin}; base-uri 'none'; frame-ancestors 'none'`,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}
