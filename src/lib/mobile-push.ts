import { prisma } from "@/lib/prisma";

type MobilePushMessage = {
  title: string;
  body: string;
  link?: string | null;
  type?: string;
};

type ExpoPushTicket = {
  status?: string;
  details?: { error?: string };
};

function getChannelId(type?: string) {
  const normalized = (type || "").toUpperCase();
  if (normalized === "ORDER" || normalized === "DELIVERY" || normalized === "REFUND" || normalized === "RETURN") return "orders";
  if (normalized === "SUPPORT") return "support";
  if (normalized === "RESTOCK" || normalized === "RESTOCK_ALERT" || normalized === "WISHLIST") return "shopping-alerts";
  if (normalized === "OFFER" || normalized === "PROMOTION" || normalized === "COUPON") return "offers";
  return "default";
}

function chunks<T>(values: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) result.push(values.slice(index, index + size));
  return result;
}

export async function sendCustomerMobilePush(userIds: string[], message: MobilePushMessage) {
  const uniqueUserIds = Array.from(new Set(userIds.filter(Boolean)));
  if (!uniqueUserIds.length) return { sent: 0, attempted: 0, failed: 0 };

  const devices = await prisma.deviceToken.findMany({
    where: {
      userId: { in: uniqueUserIds },
      app: "CUSTOMER_APP",
      provider: "EXPO",
    },
    select: { id: true, pushToken: true },
  });
  const validDevices = devices.filter((device) => /^(ExponentPushToken|ExpoPushToken)\[.+\]$/.test(device.pushToken));
  if (!validDevices.length) return { sent: 0, attempted: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  for (const batch of chunks(validDevices, 100)) {
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { Accept: "application/json", "Accept-Encoding": "gzip, deflate", "Content-Type": "application/json" },
        body: JSON.stringify(batch.map((device) => ({
          to: device.pushToken,
          sound: "default",
          priority: "high",
          channelId: getChannelId(message.type),
          badge: 1,
          title: message.title,
          body: message.body,
          data: { link: message.link || "/notifications", type: message.type || "GENERAL" },
        }))),
      });

      if (!response.ok) {
        failed += batch.length;
        console.error("[mobile-push] Expo rejected a push batch", { status: response.status, devices: batch.length });
        continue;
      }
      const payload = (await response.json().catch(() => null)) as { data?: ExpoPushTicket[] } | null;
      const tickets = payload?.data ?? [];
      const invalidIds = batch.filter((_, index) => tickets[index]?.details?.error === "DeviceNotRegistered").map((device) => device.id);
      if (invalidIds.length) await prisma.deviceToken.deleteMany({ where: { id: { in: invalidIds } } }).catch(() => undefined);
      const batchSent = tickets.filter((ticket) => ticket.status === "ok").length;
      sent += batchSent;
      failed += batch.length - batchSent;
    } catch (error) {
      failed += batch.length;
      console.error("[mobile-push] Expo push request failed", error instanceof Error ? error.message : error);
    }
  }

  return { sent, attempted: validDevices.length, failed };
}
