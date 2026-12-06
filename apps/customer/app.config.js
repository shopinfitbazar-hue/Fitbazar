const path = require("path");
const fs = require("fs");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env.local"), quiet: true });
require("dotenv").config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

const base = require("./app.base.json").expo;
const androidMapsKey = process.env.FITBAZAR_ANDROID_MAPS_API_KEY?.trim();
const googleServicesFile = process.env.EXPO_GOOGLE_SERVICES_FILE || path.resolve(__dirname, "google-services.json");
const android = {
  ...base.android,
  ...(fs.existsSync(googleServicesFile) ? { googleServicesFile } : {}),
};

module.exports = {
  expo: {
    ...base,
    android,
    plugins: [
      ...base.plugins,
      ...(androidMapsKey ? [["react-native-maps", { androidGoogleMapsApiKey: androidMapsKey }]] : []),
    ],
    extra: {
      ...base.extra,
      androidMapsConfigured: Boolean(androidMapsKey),
      googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || base.extra.googleWebClientId || "",
      googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || process.env.GOOGLE_ANDROID_CLIENT_ID || base.extra.googleAndroidClientId || "",
      googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || process.env.GOOGLE_IOS_CLIENT_ID || base.extra.googleIosClientId || "",
    },
  },
};
