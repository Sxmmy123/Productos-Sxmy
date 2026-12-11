import { flushSync } from "react-dom";

let current: ViewTransition | null = null;
let fallbackTimer: number | undefined;

export function transitionTheme(update: () => void) {
  current?.skipTransition();
  current = null;
  window.clearTimeout(fallbackTimer);
  const root = document.documentElement;
  delete root.dataset.themeTransition;
  if (
    window.matchMedia("(prefers-reduced-motion: reduce), print").matches ||
    document.hidden
  ) {
    flushSync(update);
    return;
  }
  if (typeof document.startViewTransition === "function") {
    root.dataset.themeTransition = "native";
    const transition = document.startViewTransition(() => flushSync(update));
    current = transition;
    void transition.ready.catch(() => {});
    void transition.finished
      .catch(() => {})
      .finally(() => {
        if (current === transition) {
          current = null;
          delete root.dataset.themeTransition;
        }
      });
    return;
  }
  root.dataset.themeTransition = "fallback";
  // Commit the old colors before updating the palette in unsupported browsers.
  void getComputedStyle(document.body).backgroundColor;
  flushSync(update);
  fallbackTimer = window.setTimeout(
    () => delete root.dataset.themeTransition,
    750,
  );
}
