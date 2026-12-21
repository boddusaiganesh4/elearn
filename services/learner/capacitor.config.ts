import type { CapacitorConfig } from "@capacitor/cli";

/** The Android app: the built learner (dist) packed into an APK. Same code as the PWA; chapters still come from the registry. */
const config: CapacitorConfig = {
  appId: "app.elearn.learner",
  appName: "eLearn",
  webDir: "dist",
  server: {
    // Only for trying the app against a studio on this computer over plain http (CAP_DEV=1 when syncing). Never in a release build.
    cleartext: process.env.CAP_DEV === "1",
    // The app's own address is https://localhost, so the studio, registry and tutor-gateway must allow that origin (CORS_ORIGINS).
    androidScheme: "https",
  },
  android: {
    allowMixedContent: process.env.CAP_DEV === "1",
  },
};

export default config;
