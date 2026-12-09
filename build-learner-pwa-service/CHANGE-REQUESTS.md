# Change requests

1. severity: normal
   affects: build brief section 3 vs the build host (lane AI-4)
   problem: The brief asks for vite-plugin-pwa with Workbox injectManifest. The host project is fixed to vite-plugin-singlefile and `vite.config.ts` must not be edited, so a separately emitted service worker cannot be produced by the build.
   proposal: Allow a hand-written `public/sw.js` for the learner shell, or document single-file output as acceptable.
   workaround: hand-written `public/sw.js` (shell cache, waiting worker, "Reload" prompt). Pack files live in IndexedDB regardless.

2. severity: normal
   affects: reference Ref 09 section 5.1 (lane AI-4)
   problem: "Download audio" is optional after install, but class-index `clientBytes` includes audio and manifest has no flag separating core from audio.
   proposal: add optional `coreBytes` to class-index chapters.
   workaround: the app fetches the manifest (small) to show "X to read, plus Y for audio".
