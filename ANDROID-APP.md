# eLearn Android app: what exists, what to finish in Android Studio

Written for: you, opening `services/learner/android` in Android Studio to finish and test the app.

Latest status (2026-12-23) is in section 13. Status on 2026-12-21: the Android project builds and **runs on a real phone** (motorola edge 70 pro, Android 17 / API 37). Verified there: password sign-in, class and chapter sync, chapter download and reading, fingerprint sign-in (enable, lock on reopen, unlock), the Android Back button, the new Settings pages and the new sign-in screen. The same day the app got the web icon, the studio's look on Home and sign-in, an Android-style Settings, and a working Back button (section 11).

---

## 1. What the app is

The Android app is the existing learner web app (`services/learner`, Vite + React) packed into an APK with **Capacitor 8**. It is not a separate codebase and not a wrapper around the live website:

- The built files (`services/learner/dist`) are copied into the APK. The app opens from `https://localhost` inside the phone.
- Chapters still come from the **registry** and the account from the **studio**, exactly as in the web app. Packs are stored in IndexedDB on the phone, so downloaded chapters work offline.
- **Teacher-published chapters show up in the app** with no extra work: the class list is fetched from the registry when the app opens, when it comes back online, when you return to it, and every 5 minutes while open. The student taps to install a new chapter or update (same as the web app). There are **no push notifications** yet (see section 9).

## 2. What was added (all inside `services/learner` unless noted)

| File | What it does |
|---|---|
| `capacitor.config.ts` | App id `app.elearn.learner`, name `eLearn`, `webDir: dist`, `androidScheme: https`. `CAP_DEV=1` allows plain http for local testing only. |
| `android/` | The generated Android Studio project (Gradle 8.14, compileSdk 36, minSdk 24). `local.properties` and `build/` are git-ignored. |
| `android/app/src/main/AndroidManifest.xml` | Added `USE_BIOMETRIC` permission; set `allowBackup="false"` so a restored backup cannot carry a saved token to another phone. |
| `src/lib/biometric.ts` | The only file that talks to the fingerprint plugin (`@capgo/capacitor-native-biometric` v8). Saves/reads/deletes the session token in the Android Keystore with `AccessControl.BIOMETRY_ANY`. All functions do nothing in a browser. |
| `src/state/session.ts` | Holds the session token in memory while the app is unlocked. |
| `src/state/app.tsx` | `locked`, `unlock`, `leaveFingerprint`, `enableFingerprint`, `disableFingerprint`, `token`. Re-locks after 2 minutes in the background (`LOCK_AFTER_MS`). `signIn` and `signOut` clear the saved token. |
| `src/components/Fingerprint.tsx` | The lock screen (`Unlock`), the one-time offer dialog (`FingerprintOffer`), and `useFingerprintOffer`. |
| `src/routes/Settings.tsx` | "Fingerprint sign-in" switch under Settings > Account (Android app only). |
| `src/db/db.ts` | Profile fields `fingerprint` and `fingerprintDeclined`; `eraseEverything` also deletes the saved token. |
| `src/App.tsx` | Shows the lock screen first; skips the service worker inside the app (updates come with the APK). |
| `src/i18n/en.json`, `hi.json` | 23 `fp.*` strings. The Hindi is an AI draft like the rest of `hi.json`. |
| `src/tests/fingerprint.test.ts` | Unit tests with the plugin mocked. |
| `scripts/dev.mjs` (repo root) | `https://localhost` added to the dev `CORS_ORIGINS`. |
| `deploy/README.md`, `deploy/elearn.env.example`, `services/learner/README.md` | Android sections; the old `assetlinks.json` note was removed (not needed with Capacitor). |

### How fingerprint sign-in works (the banking-app pattern)

1. Student signs in once with email and password.
2. The app offers: "Sign in with your fingerprint?" (only on Android, only if the phone has a fingerprint set up, only once; "Not now" is remembered). Settings > Account has the same switch.
3. On "yes" (or the Settings switch), the **session token** (not the password) is stored in the Keystore, locked behind the phone's own biometrics, and the copy in IndexedDB is blanked (`account.token = ""`, `profile.fingerprint = true`). **No system prompt appears at this step** (checked on a real phone): creating the key needs none. The prompt appears when the app is opened or comes back after `LOCK_AFTER_MS`.
4. Next time the app opens (and after 2 minutes in the background), a lock screen shows the phone's fingerprint prompt automatically. Success opens the app and syncs classes.
5. The fingerprint is the one the person already uses to unlock the phone (Android shows the phone's enrolled biometrics). If none is set up, Settings says to add one in the phone's Settings > Security.
6. Fallback: **"Use email and password instead"** is always on the lock screen. It forgets the saved token and goes to the normal sign-in page; downloaded chapters and progress stay on the phone.
7. If all fingerprints are removed or changed on the phone, Android invalidates the key; the lock screen says so and sends the person to the password page.
8. Turning the switch off, signing out, deleting the account, or "erase everything" all remove the saved token.

Security note (same limits as every app of this kind): the fingerprint only unlocks a token already issued by the server, so the server still decides if the session is valid (`appSessionDays`, default 30). On a rooted phone a determined attacker can bypass any app-level prompt. We did not add root detection.

## 3. Prerequisites on your laptop

- Android Studio (current), with SDK platform 36 and build-tools installed. Java 21 (Android Studio's bundled JBR is fine).
- Node 22 (this repo's Capacitor CLI is version 8, which supports Node 22; Capacitor 9 would need Node 24, which is why 8 was chosen).
- The repo's usual setup done (`npm run setup` at the root).
- `services/learner/android/local.properties` with your SDK path (Android Studio creates it when you open the project, or write it yourself: `sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk`).

## 4. Open and run it in Android Studio

1. From `services/learner`: `npm install`, then `npm run build`, then `npx cap sync android`. Run these again every time you change learner code (Android Studio does not rebuild the web part).
2. In Android Studio: **File > Open** and choose `services/learner/android` (the `android` folder, not the repo root). Let Gradle sync finish.
3. Pick the emulator (Device Manager, the `Medium_Phone_API_36.1` AVD exists on this laptop) or a USB phone with developer mode, and press Run.
4. You can also open the app from Capacitor: `npx cap open android`.

Command-line build (no IDE): `cd services/learner/android && ./gradlew assembleDebug`, APK at `app/build/outputs/apk/debug/app-debug.apk`.

## 5. Test against your local servers

The app is served from `https://localhost`, so a plain-http server on your laptop needs these test-only settings. On the emulator, your laptop is `10.0.2.2`.

1. Start the stack: `npm start` at the repo root (studio 8102, registry 8103, tutor-gateway 8104). The dev CORS list now includes `https://localhost`.
2. Build the learner pointing at your laptop, then sync with the dev flag:
   ```bash
   cd services/learner
   VITE_EVENTS_URL=http://10.0.2.2:8102 VITE_REGISTRY_URL=http://10.0.2.2:8103 VITE_TUTOR_URL=http://10.0.2.2:8104 npm run build
   CAP_DEV=1 npx cap sync android
   ```
   (On Windows PowerShell set the variables with `$env:VITE_EVENTS_URL="..."` first.) `CAP_DEV=1` turns on cleartext http and mixed content for this build only.
3. Run from Android Studio.
4. Sign in with a student account. Create one in the studio as an admin (a user with role student) and add it to a class. The learner stub account `asha@school.example` only exists with `python tools/stubs.py studio-public`.
5. **Remember to rebuild without those variables and without `CAP_DEV=1`** before making a release or giving the APK to anyone; otherwise the app points at `10.0.2.2` over http.

### Enrolling a fingerprint in the emulator (needed to test)

1. Emulator: Settings > Security > set a screen lock (PIN) first, then **Fingerprint** and follow the steps.
2. When it asks you to touch the sensor, in the emulator side bar open **... (Extended controls) > Fingerprint** and press **Touch the sensor**. Repeat until enrollment finishes.
3. In the eLearn app, the same panel's **Touch the sensor** answers the app's fingerprint prompt; to test a wrong finger, pick a different "finger" in that panel.
4. Command line alternative: `adb -e emu finger touch 1`.

## 6. Test checklist

Ticked items were checked by hand on a real phone on 2026-12-21. Unticked ones are still to do.

- [x] Sign in with password; the fingerprint offer appears once; the Settings switch turns it on. ("Not now" being remembered is not checked.)
- [x] Turn on: the app keeps working. Close the app fully, reopen: the system prompt appears by itself; a touch opens the app. (The classes list showing after unlock was seen; offline unlock was not tried.)
- [x] The offer dialog's own **Use fingerprint** button. On the very first run it closed the dialog without turning the feature on; that was not reproduced. Re-tested twice on the same phone after erasing the app's data: once after a plain sign-in and once after signing in with a temporary password and choosing a new one. Both times the dialog stayed while the key was saved (0.3 s to 2 s), the Settings switch was on afterwards, and the "Share your progress?" dialog followed. If it happens again, run `adb logcat -c`, tap the button, and look for `methodName: setData` in `adb logcat -d`.
- [ ] Wrong finger or Cancel: message shown, "Use fingerprint" retries, nothing is reachable behind the lock screen (check the top bar and nav are hidden).
- [ ] "Use email and password instead": Login page with the "signed out, your chapters are still on this phone" banner; downloaded chapters are still there after signing in again.
- [ ] Background the app for over 2 minutes (change `LOCK_AFTER_MS` to a few seconds while testing): lock screen returns. Under 2 minutes: it does not.
- [ ] Settings switch off: saved token removed, next open goes straight in (no lock).
- [ ] Sign out and delete account: no leftover lock screen on the next open; a different student can sign in.
- [ ] Remove all fingerprints in the phone's settings while the feature is on: the app shows the "fingerprints changed" message and the password page.
- [ ] No fingerprint set up on the phone: no offer; the Settings switch is disabled with the "add one in Settings" text.
- [ ] Offline: with the phone in airplane mode, unlock by fingerprint still works and downloaded chapters open (syncing is skipped).
- [x] Publish a chapter in the studio as a teacher, then open the app online: it appears in the class and can be installed. (Installed and read on the phone; the chapters were already published.)
- [x] Android Back button: from a Settings page it returns to the Settings list, then Home; at Home it sends the app to the background (see section 11).
- [ ] TalkBack: the lock screen button, the offer dialog and the Settings switch are announced properly (the project aims for WCAG 2.1 AA).
- [ ] Hindi UI: the `fp.*` strings fit and read sensibly.

Things most likely to need a fix once you run it (written from reading the plugin, not from running it):
- **`getSecureData` on Android may need the biometric prompt tied to the Keystore key**; if the system prompt does not appear or `setData` fails, check `adb logcat` for `NativeBiometric` and read the plugin's Android source in `node_modules/@capgo/capacitor-native-biometric/android`.
- The plugin documents error code `21` (nothing saved) but its TypeScript enum does not list it, so `src/lib/biometric.ts` uses the number directly.
- The lock screen asks for the fingerprint as soon as it opens. If the system prompt does not show on first paint, delay the first `attempt()` a moment.
- `visibilitychange` is used to detect "went to the background"; if the WebView does not fire it reliably, switch to `@capacitor/app`'s `appStateChange` event.

## 7. Things to do before this is a real release

1. **Production server addresses.** Build with `https://` values for `VITE_EVENTS_URL`, `VITE_REGISTRY_URL`, `VITE_TUTOR_URL`, and add `https://localhost` to `CORS_ORIGINS` for the studio, registry and tutor-gateway (already in `deploy/elearn.env.example`). Without a production domain the app can only be tried locally.
2. **App icon and splash.** Done on 2026-12-21: the launcher icon (adaptive, square and round) and the splash are the web app's mark (`services/learner/public/icon.svg`), generated into `res/mipmap-*` and `res/drawable*`. The splash background is the app's `#f8fafd`. To change them, regenerate from the SVG; `drawable/ic_launcher_background.xml` and `drawable-v24/ic_launcher_foreground.xml` are Capacitor's old defaults and are not used.
3. **App name/version.** `app_name` in `res/values/strings.xml`; `versionCode`/`versionName` in `app/build.gradle`. Raise `versionCode` for every upload.
4. **Signing.** Create a keystore (Android Studio: Build > Generate Signed Bundle / APK), keep it and its passwords somewhere safe and **outside the repo**. Losing the key means you cannot update the app on Play. Build a release bundle with `./gradlew bundleRelease`.
5. **Store requirements.** Account deletion exists inside the app (Settings) and the privacy page exists; the Play listing also needs a privacy-policy URL, a data-safety form, and screenshots. `targetSdk` is 36 now.
6. **Crash reporting** (an earlier plan item) is not set up.
7. **Release checks:** minify/shrink is off by default (`minifyEnabled false`); if you turn it on, test fingerprint sign-in again on the release build.

## 8. Learner login page vs the web login page

They do not look alike today:

- **Studio login** (`services/studio/src/app/login/page.tsx`, `components/AuthLayout.tsx`, `app/auth.css`): split screen with a top bar (brand, language, Help, system status), wave background and hero art, a card with a strip and badge, icon inputs, "Sign in with Google/Microsoft", an "or sign in with email" divider, an arrow button and a create-account link.
- **Learner login** (`services/learner/src/routes/Login.tsx`, `styles/app.css` `.auth*`): a single centred 440 px column with the logo, name and tagline, a plain card (email, password, show-password checkbox, Sign in button), forgot-password link, English/Hindi radios and a privacy link. No Google or Microsoft buttons.

**Update, 2026-12-21:** the learner sign-in now follows the studio's look: a soft gradient page, a card with an accent strip, a "Students" chip, "Welcome back", icon fields and a show/hide eye. Not done: the wave/hero art, the help links, and Google/Microsoft sign-in, which would need a mobile-friendly OAuth flow (a custom-tab redirect back into the app) and is much bigger than the restyle.

## 9. Not built, listed so nobody assumes it exists

- Push notifications for "a new chapter was published" (would need Firebase Cloud Messaging plus a server step on publish; you said Firebase comes later).
- Background sync while the app is closed.
- iOS (Capacitor can add it, but it needs a Mac and an Apple developer account).
- Root detection, certificate pinning.
- (Google and Microsoft sign-in were added later; see section 12.)

## 10. Quick reference

```bash
# from services/learner
npm run typecheck && npm test            # 82 unit tests (6 are the fingerprint ones)
npm run build && npx cap sync android    # after every web change
cd android && ./gradlew assembleDebug    # debug APK
adb logcat | grep -i -E "capacitor|biometric"   # when something fails on the device
```

The Playwright e2e tests start their own stub servers on 8102 to 8104, so stop the real stack first (`node scripts/dev.mjs stop`), run `npx playwright test`, then start it again.

## 11. Changes of 2026-12-21 (checked on a real phone)

- **Settings is now the Android pattern.** `/settings` is a list (profile header, then rows with an icon, a title and the current value). Each row opens one page (Account, Reading comfort, Study, Language and audio, Storage, Data and privacy) with a back arrow. From 840px wide the list and the page sit side by side. On/off choices are switches. Code: `src/routes/Settings.tsx` (small building blocks at the top: `Group`, `Switch`, `SelectRow`, `SegRow`, `ActionRow`, `NavRow`) and the "Settings: the Android pattern" block in `src/styles/app.css`. Pattern source: [Android settings pattern](https://developer.android.com/design/ui/mobile/guides/patterns/settings) and the [platform settings guidelines](https://source.android.com/docs/core/settings/settings-guidelines).
- **Android Back button works.** Capacitor 8 leaves Back to the app; without `@capacitor/app` it closed the app from anywhere. `src/lib/backButton.ts` closes an open dialog first; Home and the lock screen send the app to the background; Progress and the Settings list go to Home; anything deeper goes back one step. New dependency: `@capacitor/app`.
- **Web icon everywhere.** Launcher icon (adaptive, square, round) and splash come from the web mark. The in-app header and sign-in already used it.
- **Home** has a class header like the studio's (tonal icon tile chosen by subject, chips for subject, grade, language, teacher and code) and numbered chapter cards. `src/lib/classTheme.ts` mirrors the studio's subject icons and grade colours.
- **Sign-in** follows the studio's look (see section 8).
- **Reader:** "Teacher checked" is said once in the header instead of under every paragraph (an unchecked paragraph is still flagged); the level switch is full width; Listen to the chapter is the main action.
- **Test data cleaned.** 24 leftover test classes and 6 look-alike chapters (all titled "How plants make food") were deleted through the new delete endpoints (below). A backup of everything before the cleanup is in `backups/2026-12-21T04-16-52-198Z`.
- **New delete endpoints** (contracts 2.14.0 and registry 1.2.0): `DELETE /v1/classes/{classCode}` and `DELETE /v1/classes/{classCode}/chapters/{chapterId}` on the studio, and the same two on the registry. See `contracts/CHANGELOG.md`.
- **Delete buttons in the studio.** On a class page, every chapter card that is not being drafted or built has a **Delete** link (asks first), and teachers get a **Delete this class** area at the bottom (the class code must be typed). Code: `src/components/DeleteChapter.tsx`, `DeleteClass.tsx`. Checked in a real browser against the running stack: the chapter and class are gone from the studio and the registry.

### Trying the app on a phone connected to this laptop

No emulator and no LAN address needed. Start the stack (`npm start`), then:

```bash
cd services/learner
npm run build && CAP_DEV=1 npx cap sync android
cd android && ./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8102 tcp:8102 && adb reverse tcp:8103 tcp:8103 && adb reverse tcp:8104 tcp:8104
```

`adb reverse` makes `localhost:8102` on the phone reach the laptop, and the app's default addresses are already `http://localhost:8102`, `:8103` and `:8104`, so no `VITE_` variables are needed. The test student is `phone.test@school.example` in class `V2NUAU` (local studio only). Rebuild without `CAP_DEV=1` before sharing an APK.

If the app is closed, the fingerprint lock shows on the next open and needs a finger on the sensor. Turning the Settings switch off while testing avoids that, and turning it on again needs no prompt.

## 12. The two mockups (sign-in and Home) and "Continue with Google / Microsoft"

The sign-in and Home screens now follow the two reference mockups: deep navy in dark mode, a vivid blue call to action, and these parts.

- **Sign-in:** online status on the left and an English / हिन्दी switch on the right, the logo with the AI and STUDENTS badges, "Welcome back", email and password with icons and a show/hide eye, "Forgot password?" beside the password label, then "or", **Continue with Google**, **Continue with Microsoft**, the help line with a key icon, and "The AI Classroom Platform · Privacy" at the bottom. The app bar is not shown on this screen. Code: `src/routes/Login.tsx`, `src/components/ProviderLogos.tsx`.
- **Home:** app bar with a bell (red count when a teacher reply is waiting; it opens the Ask tab), a class header with a round subject icon, one line of facts and a **Code: V2NUAU** pill that copies the code, an **Up next** card (chapter, its title in the class language, "Chapter 1 · 64% completed", a progress bar, Continue), **Review** and **Teacher reply** tiles, numbered chapter cards (the class-language title under the English one, **Open chapter**, **Audio (4 KB)**, **Download**). Code: `src/routes/Home.tsx`, `src/state/replies.ts`. The "64% completed" is how far the last-read paragraph is through the chapter.

### How the Google and Microsoft buttons work

The studio does the sign-in with the provider, so no provider key is ever in the app. This is new (contracts 2.15.0): `GET /v1/auth/oauth/{provider}/start?client=app&return=...` and `POST /v1/auth/oauth/exchange`.

1. The app opens a browser tab (Android Custom Tab, `@capacitor/browser`) at the studio's start address with `return=app.elearn.learner://oauth`. On the web, the page itself goes there and comes back to `#/oauth`.
2. The studio sends the browser to Google or Microsoft, checks the answer, and sends the browser back to the app with a **one-time code** (works once, for two minutes). The session itself is never put in an address.
3. The manifest's intent filter opens the app from `app.elearn.learner://oauth`; the app swaps the code for its session (`POST /v1/auth/oauth/exchange`) and carries on as after a password sign-in.

Rules: only students sign in this way (teachers use the studio) and nobody makes an account this way: the teacher adds the student first. A student is matched by email only when the provider vouches for the address (Gmail, a Google Workspace domain, or Microsoft with domain-owner proof); the temporary password the teacher chose then stops working. Errors come back to the app as `?error=provider_off | cancelled | failed | link_first | disabled | staff | no_account` and are shown in plain words.

**It needs the school's own keys to do anything real.** Without `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (or the Microsoft pair) in the studio's `.env`, the buttons answer "Google sign-in is not set up on this server yet". Set them up as described in `services/studio/.env.example`: the redirect address to register is the studio's own, `http://localhost:8102/v1/auth/oauth/google/callback` locally (the same one the teachers' sign-in uses).

Checked: the studio side with tests (including a round trip with the provider's answer stubbed), and the app side in the browser tests (the "not set up" message and a successful sign-in with the studio's answers stubbed). **Not checked on a phone yet:** the browser tab opening and the app being reopened from the address. That needs the phone connected again.

## 13. Changes up to 2026-12-23 (the implementation plan, checked on a real phone)

**What the app gained on Android** (phases 1 to 10 of the implementation plan):

- Sharing and saving go through Android's share sheet (`@capacitor/share`, `@capacitor/filesystem`).
- Reading aloud uses Android's voice (`@capacitor-community/text-to-speech`); speaking a question uses the phone's speech service
  (`@capgo/capacitor-speech-recognition`), which asks for the microphone the first time.
- Vibration on answers (`VIBRATE`), status and navigation bars that follow the theme, and Back closing any open panel first.
- The phone's database is now version 4: questions and conversations (3), then study time and answers per day (4). Both only add
  tables, so an update keeps progress.

**Checked on the phone on 2026-12-23** with the local stack and the test student:

- [x] Fresh install, sign-in, fingerprint offer declined, chapter download.
- [x] Learn, Read, Mind map (list and drawn), Flashcards, Quiz, Ask, Progress and Settings open and fit the screen.
- [x] Dark, light and high contrast: status-bar icons readable, nothing under Android's buttons, the selected tab stands out.
- [x] Back closes a topic sheet and the chapter menu without leaving the screen.
- [x] Swiping a card moves on, and the phone records the vibration.
- [x] Listen mode plays speech.
- [x] Tapping the microphone asks for permission. (Not granted, so speaking was not tried.)
- [x] A message to the teacher waits while the server cannot be reached, is sent when the app is opened again, and the answer shows
      under the question. A corrected answer counts as new until it is on screen.

**Not tried on the phone:** "Save progress file", mind map "Save picture" and "Copy link" (all open the share
sheet); speaking into the microphone; the unticked items of section 6; TalkBack; a low-end phone; an update over an app that already
holds progress (the app was not on this phone before this install).

**Retrying a message:** if the server, not the phone's connection, was unreachable, a waiting message goes when the app is brought
back to the front, or within 5 minutes while it stays open.

The APK on the phone is a `CAP_DEV=1` test build (plain http to this laptop through `adb reverse`, section 11). Do not share it.

## 14. Changes on 2026-12-25 (the new look)

The student app was rebuilt to match the mockup, in light and dark. What changed and why is in `UI-OVERHAUL-PLAN.md`; descriptions of screens in
the older sections above are out of date where the two differ.

- Study progress is not sent from the phone any more, and the question about sharing it is gone. Only questions to the teacher and marks on a sentence are
  sent, each after the student agrees.
- **Not checked on a real phone yet:** the new screens. The list is in section 6 of `UI-OVERHAUL-PLAN.md`.

## 15. Holding volume up opens the voice screens (2026-12-25)

While the app is on the screen, holding **volume up** for about a second does what tapping the voice bubble does, with a short vibration. It is for a
student who cannot see where the bubble is.

- A short press turns the sound up, as always.
- While anything is playing (a lesson, its short silences too, Listen mode, a read-aloud, or another app's music), holding turns the sound up, as always.
- While a lesson waits for the student's answer, holding starts listening.
- On the lock screen of the app, and before sign-in, the button only changes the volume.

Code: `MainActivity.java` (the button), `VolumeHold.java` (what a press does, tested by `./gradlew testDebugUnitTest`) and `voice/VoiceBubble.tsx`
(`window.elearnVoiceKey`). **Not yet tried on a real phone**, with or without TalkBack.
