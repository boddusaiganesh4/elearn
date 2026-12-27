/** The small sounds of the voice screens. They are made on the phone, so nothing is downloaded. */
let context: AudioContext | undefined;
/** When the last note ends, and the timer that lets the phone's audio go after it. */
let until = 0;
let rest: ReturnType<typeof setTimeout> | undefined;

function chime(notes: number[], { gap = 0.085, vol = 0.13, type = "sine" as OscillatorType, len = 0.34 } = {}): void {
  try {
    const ac = (context ??= new AudioContext());
    // Asked every time: a context told to rest a moment ago may still call itself running.
    void ac.resume();
    // One left running counts as sound playing on Android, and a held volume button would then only turn the sound up.
    until = Math.max(until, Date.now() + ((notes.length - 1) * gap + len + 0.2) * 1000);
    clearTimeout(rest);
    rest = setTimeout(() => void ac.suspend(), until - Date.now());
    notes.forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const at = ac.currentTime + i * gap;
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g).connect(ac.destination);
      o.start(at);
      o.stop(at + len + 0.02);
    });
  } catch {
    /* no sound is fine */
  }
}

export const SOUND = {
  page: () => chime([523, 659, 784]),
  listen: () => chime([659, 988], { gap: 0.11 }),
  tick: () => chime([1180], { vol: 0.05, len: 0.07 }),
  shut: () => chime([659, 440]),
  sent: () => chime([784, 1047, 1319], { gap: 0.07 }),
  /** There is nothing further that way. */
  edge: () => chime([150], { vol: 0.2, len: 0.16, type: "triangle" }),
  heard: () => chime([880], { vol: 0.08, len: 0.16 }),
  tune: () => chime([392, 523, 659, 784, 1047], { gap: 0.13, vol: 0.1, len: 0.7 }),
  think: () => chime([587, 740], { gap: 0.2, vol: 0.07, len: 0.6 }),
};
