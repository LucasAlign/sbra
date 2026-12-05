"use client";

import { useEffect } from "react";

/** Fields and content people should still be able to select and copy. */
const SELECTABLE = 'input, textarea, select, [contenteditable="true"], [data-selectable]';

function selectable(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(SELECTABLE) !== null;
}

/**
 * Stops a long press from highlighting text or opening the browser's menu on
 * touch screens. The CSS in app-feel.css covers phones that report themselves as
 * touch screens; this also catches the ones that don't (desktop-site mode, some
 * Android browsers, tablets with a stylus) by switching on as soon as a finger
 * touches the page. Mouse use on desktop is left alone.
 */
export function TouchFeel() {
  useEffect(() => {
    const root = document.documentElement;
    let touching = false;
    let lastTouch = 0;

    const markTouch = () => {
      touching = true;
      lastTouch = Date.now();
      if (!root.hasAttribute("data-touch")) root.setAttribute("data-touch", "");
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.pointerType === "pen") markTouch();
      else if (event.pointerType === "mouse" && Date.now() - lastTouch > 800) {
        touching = false;
        root.removeAttribute("data-touch");
      }
    };
    const recentTouch = () => touching;

    // A long press starts a selection: cancel it unless it's in a field.
    const onSelectStart = (event: Event) => {
      if (recentTouch() && !selectable(event.target)) event.preventDefault();
    };
    // A long press opens the copy / open-link menu: cancel it the same way.
    const onContextMenu = (event: Event) => {
      if (recentTouch() && !selectable(event.target)) event.preventDefault();
    };
    // Clear any highlight that slipped through.
    const onSelectionChange = () => {
      if (!recentTouch()) return;
      const selection = document.getSelection();
      if (!selection || selection.isCollapsed) return;
      if (selectable(selection.anchorNode instanceof Element ? selection.anchorNode : selection.anchorNode?.parentElement ?? null)) return;
      selection.removeAllRanges();
    };

    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) markTouch();
    document.addEventListener("touchstart", markTouch, { passive: true, capture: true });
    document.addEventListener("pointerdown", onPointerDown, { capture: true });
    document.addEventListener("selectstart", onSelectStart, { capture: true });
    document.addEventListener("contextmenu", onContextMenu, { capture: true });
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("touchstart", markTouch, { capture: true });
      document.removeEventListener("pointerdown", onPointerDown, { capture: true });
      document.removeEventListener("selectstart", onSelectStart, { capture: true });
      document.removeEventListener("contextmenu", onContextMenu, { capture: true });
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, []);

  return null;
}
