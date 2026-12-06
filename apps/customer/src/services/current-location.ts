import * as Location from "expo-location";

export async function getDeliveryPosition() {
  if (!(await Location.hasServicesEnabledAsync())) throw new Error("Turn on device location, or choose your delivery area.");
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") {
    throw new Error(permission.canAskAgain ? "Allow location access or choose your delivery area." : "Enable Fit Bazar location access in your device settings, or choose your delivery area.");
  }
  const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000, requiredAccuracy: 60 }).catch(() => null);
  if (last) return last.coords;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Could not get a GPS fix. Try again outdoors or choose your delivery area.")), 12_000);
      }),
    ]);
    return position.coords;
  } finally {
    clearTimeout(timer);
  }
}
