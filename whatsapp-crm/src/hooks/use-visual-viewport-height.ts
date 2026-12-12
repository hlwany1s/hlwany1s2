"use client";

import { useEffect } from "react";

// iOS Safari (and the home-screen app) does not shrink the layout
// viewport — or 100dvh — when the on-screen keyboard opens. It slides
// the whole page up instead, so the chat header and messages scroll out
// of view and a gap is left between the composer and the keyboard.
//
// Fix at the source: size the app shell to the *visual* viewport (the
// part actually visible above the keyboard) via the --app-height CSS
// variable, flag `data-keyboard-open` on <html> so the home-indicator
// padding can be dropped while the keyboard covers it, and pin the
// page at the top so iOS has nothing to scroll.
const KEYBOARD_THRESHOLD_PX = 120;

export function useVisualViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let frame = 0;

    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = Math.round(vv.height);
        root.style.setProperty("--app-height", `${height}px`);
        const keyboardOpen = window.innerHeight - height > KEYBOARD_THRESHOLD_PX;
        root.toggleAttribute("data-keyboard-open", keyboardOpen);
        if (window.scrollY !== 0 || vv.offsetTop !== 0) window.scrollTo(0, 0);
      });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
      root.style.removeProperty("--app-height");
      root.removeAttribute("data-keyboard-open");
    };
  }, []);
}
