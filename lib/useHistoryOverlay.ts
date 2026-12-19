"use client";

import { useEffect, useRef } from "react";

/**
 * Syncs a standalone modal or drawer with browser history so mobile side-swipe
 * back and the browser Back button close the overlay instead of leaving the page.
 */
export function useHistoryOverlay(
  isOpen: boolean,
  onClose: () => void,
  overlayId: string
) {
  const pushedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (isOpen && !pushedRef.current) {
      if (window.history.state?.__cxOverlay !== overlayId) {
        window.history.pushState(
          { ...(window.history.state || {}), __cxOverlay: overlayId },
          "",
          window.location.href
        );
      }
      pushedRef.current = true;
    } else if (!isOpen && pushedRef.current) {
      pushedRef.current = false;
      if (window.history.state?.__cxOverlay === overlayId) {
        window.history.back();
      }
    }
  }, [isOpen, overlayId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handlePopState = (event: PopStateEvent) => {
      if (pushedRef.current && event.state?.__cxOverlay !== overlayId) {
        pushedRef.current = false;
        onCloseRef.current();
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [overlayId]);
}
