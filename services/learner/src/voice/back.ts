/** Whether the voice screens are in front, for the parts of the app that need to know: the Back button, the study clock and the phone's bars. */
let goBack: (() => void) | null = null;
export const voiceIsOpen = (): boolean => goBack !== null;
/** Called with what Back does while the voice screens are open, and with null when they close. */
export function voiceOpened(back: (() => void) | null): void {
  goBack = back;
}
/** The Back button. False when the voice screens are not open. */
export function voiceBack(): boolean {
  // Asked before going back: the press that closes the voice screens is still theirs.
  const back = goBack;
  back?.();
  return back !== null;
}
