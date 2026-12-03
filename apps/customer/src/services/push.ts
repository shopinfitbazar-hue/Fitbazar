import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { router } from "expo-router";
import { api, getDeviceId } from "@/api/client";

const DEFAULT_CHANNEL_ID = "default";
const ORDER_CHANNEL_ID = "orders";
const OFFER_CHANNEL_ID = "offers";
const SUPPORT_CHANNEL_ID = "support";
const SHOPPING_ALERT_CHANNEL_ID = "shopping-alerts";
const STYLE_REMINDER_CHANNEL_ID = "style-reminders";
const DAILY_STYLE_REMINDER_ID = "fitbazar.daily-style-reminder";
const PUSH_TOKEN_TIMEOUT_MS = 15_000;

export type PushRegistrationResult = {
  status: "registered" | "permission-denied" | "failed";
  message: string;
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const dailyReminderMessages = [
  "New styles are waiting. Open FitBazar and find something premium today.",
  "Your next Nepal-ready look is waiting on FitBazar.",
  "Fresh picks, better prices, premium style. Take a quick look.",
  "FitBazar has something new for your wardrobe today.",
];

function platform() {
  if (Platform.OS === "ios") return "ios";
  if (Platform.OS === "android") return "android";
  return "web";
}

async function ensureAndroidChannels() {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: "FitBazar updates",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      sound: "default",
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync(ORDER_CHANNEL_ID, {
      name: "Orders and delivery",
      description: "Order confirmations, status changes, delivery, returns, and refunds.",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 150, 250],
      sound: "default",
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync(OFFER_CHANNEL_ID, {
      name: "Offers and new drops",
      description: "FitBazar promotions, coupons, launches, and curated collections.",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      sound: "default",
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync(SUPPORT_CHANNEL_ID, {
      name: "Customer support",
      description: "Replies and important updates from FitBazar support.",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      sound: "default",
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync(SHOPPING_ALERT_CHANNEL_ID, {
      name: "Wishlist and stock alerts",
      description: "Back-in-stock updates and saved-item activity.",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      sound: "default",
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync(STYLE_REMINDER_CHANNEL_ID, {
      name: "FitBazar style reminders",
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180, 120, 180],
      sound: "default",
      showBadge: true,
    });
  }
}

async function requestNotificationPermission() {
  await ensureAndroidChannels();
  const current = await Notifications.getPermissionsAsync();
  const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
  return permission.granted;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Push registration timed out.")), timeoutMs);
    }),
  ]);
}

function pushRegistrationError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || "");
  if (/firebaseapp|firebase app|fcm|google-services/i.test(message)) {
    return "Push service is not configured in this app build. Install the latest FitBazar update.";
  }
  if (/network|fetch|timeout|timed out/i.test(message)) {
    return "Could not connect to the notification service. FitBazar will retry automatically.";
  }
  return "Could not connect this phone to FitBazar notifications. FitBazar will retry automatically.";
}

export async function registerPushToken(): Promise<PushRegistrationResult> {
  try {
    const granted = await requestNotificationPermission();
    if (!granted) {
      return {
        status: "permission-denied",
        message: "Notifications are disabled for FitBazar in your phone settings.",
      };
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
    if (!projectId) {
      return {
        status: "failed",
        message: "This FitBazar build is missing its notification project configuration.",
      };
    }

    const token = await withTimeout(
      Notifications.getExpoPushTokenAsync({ projectId }),
      PUSH_TOKEN_TIMEOUT_MS,
    );
    if (!token.data) {
      return {
        status: "failed",
        message: "The notification service did not return a device token.",
      };
    }

    await withTimeout(
      api.registerDevice({
        app: "CUSTOMER_APP",
        platform: platform(),
        deviceId: await getDeviceId(),
        pushToken: token.data,
        provider: "EXPO",
      }),
      PUSH_TOKEN_TIMEOUT_MS,
    );

    return {
      status: "registered",
      message: "This phone is connected for FitBazar notifications.",
    };
  } catch (error) {
    return {
      status: "failed",
      message: pushRegistrationError(error),
    };
  }
}

export async function ensureDailyStyleReminder() {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  const message = dailyReminderMessages[new Date().getDate() % dailyReminderMessages.length];
  await Notifications.cancelScheduledNotificationAsync(DAILY_STYLE_REMINDER_ID).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_STYLE_REMINDER_ID,
    content: {
      title: "FIT BAZAR",
      body: message,
      sound: "default",
      badge: 1,
      data: { link: "/", type: "DAILY_STYLE_REMINDER" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 19,
      minute: 30,
      channelId: STYLE_REMINDER_CHANNEL_ID,
    },
  });
}

export async function showOrderPlacedNotification(orderNumber: string) {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Order placed successfully",
      body: `${orderNumber} is confirmed. We will update you as it moves.`,
      sound: "default",
      badge: 1,
      data: { link: "/orders", type: "ORDER_PLACED" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: ORDER_CHANNEL_ID,
    },
  });
}

export async function showRestockAlertSavedNotification(productName: string) {
  const granted = await requestNotificationPermission();
  if (!granted) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Restock alert saved",
      body: `We will notify you when ${productName} is available again.`,
      sound: "default",
      badge: 1,
      data: { link: "/wishlist", type: "RESTOCK_ALERT_SAVED" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 1,
      channelId: SHOPPING_ALERT_CHANNEL_ID,
    },
  });
}

export function openNotificationLink(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/")) {
    router.push("/notifications");
    return;
  }
  const product = value.match(/^\/products\/([^/?#]+)/)?.[1];
  if (product) {
    router.push(`/product/${product}`);
    return;
  }
  if (value.includes("orders")) {
    router.push("/orders");
    return;
  }
  if (value.includes("notifications")) {
    router.push("/notifications");
    return;
  }
  if (value.includes("wishlist")) {
    router.push("/wishlist");
    return;
  }
  if (value.includes("support")) {
    router.push("/support");
    return;
  }
  if (value.includes("coupon")) {
    router.push("/coupons");
    return;
  }
  if (value.includes("profile") || value.includes("account")) {
    router.push("/profile");
    return;
  }
  if (value.includes("products") || value.includes("search") || value.includes("collection")) {
    router.push("/search");
    return;
  }
  router.push("/");
}

export function subscribeToPushNotifications(onReceived: (notification: Notifications.Notification) => void) {
  const received = Notifications.addNotificationReceivedListener(onReceived);
  const response = Notifications.addNotificationResponseReceivedListener((event) => {
    onReceived(event.notification);
    openNotificationLink(event.notification.request.content.data?.link);
  });
  return () => {
    received.remove();
    response.remove();
  };
}
