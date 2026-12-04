/**
 * Reveal helper for search matches on RN surfaces. The web counterpart also highlights the matched substring
 * via the DOM (`highlightInField`/document Ranges); RN has no DOM, so a `reveal` navigates to the surface and —
 * for the script — moves the editor selection through writing_ui_rn's selection store. This module keeps only
 * the framework-agnostic `afterMount` retry (React Native provides `requestAnimationFrame`), used to wait for a
 * surface (e.g. the mounted editor) before acting.
 *
 * In-field substring highlighting on the non-script surfaces (synopsis, title page, entity detail) is NOT yet
 * implemented in RN — the provider navigates to the surface; the match itself is not visually selected there.
 */

/** Run `step` after a frame, retrying each frame until it returns true or `maxFrames` elapse (target not ready). */
export function afterMount(step: () => boolean, maxFrames = 60): void {
  let frames = 0;
  const tick = () => {
    let done = false;
    try {
      done = step();
    } catch {
      done = true; // never spin forever on a thrown error
    }
    if (done || frames++ >= maxFrames) return;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
