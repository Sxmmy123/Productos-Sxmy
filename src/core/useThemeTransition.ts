import { useLayoutEffect, useRef } from "react";

export function useThemeTransition(theme: string) {
  const previous = useRef(theme);
  useLayoutEffect(() => {
    if (previous.current === theme) return;
    previous.current = theme;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    root.classList.add("theme-changing");
    const timer = window.setTimeout(
      () => root.classList.remove("theme-changing"),
      800,
    );
    return () => {
      window.clearTimeout(timer);
      root.classList.remove("theme-changing");
    };
  }, [theme]);
}
