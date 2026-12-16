"use client";

import { Megaphone, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";

const ANNOUNCEMENT = {
  id: "pec-connect-portal-2026-12",
  message: "Official PECConnect portal is live — share your introduction and connect with PEC students & alumni.",
};

const STORAGE_KEY = `pec-connect:announcement-dismissed:${ANNOUNCEMENT.id}`;
const DISMISS_EVENT = "pec-announcement-dismissed";

function subscribe(callback: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(DISMISS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DISMISS_EVENT, callback);
  };
}

function getSnapshot(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerSnapshot(): boolean {
  // Hidden on SSR to avoid flashing a previously dismissed bar before hydration
  return true;
}

function dismissAnnouncement(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    // Ignore storage quota or private-mode errors
  }
  window.dispatchEvent(new Event(DISMISS_EVENT));
}

/**
 * Fixed top crimson announcement strip with localStorage-backed dismissal.
 */
export function AnnouncementBar() {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (dismissed || !barRef.current) {
      root.style.setProperty("--announcement-height", "0px");
      return;
    }

    const updateHeight = () => {
      if (!barRef.current) return;
      root.style.setProperty("--announcement-height", `${barRef.current.offsetHeight}px`);
    };

    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(barRef.current);

    return () => {
      observer.disconnect();
      root.style.setProperty("--announcement-height", "0px");
    };
  }, [dismissed]);

  if (dismissed) return null;

  return (
    <div ref={barRef} className="announcement-bar" role="region" aria-label="Campus announcement">
      <div className="announcement-bar-inner">
        <p className="announcement-bar-text">
          <Megaphone size={14} aria-hidden="true" />
          <span>{ANNOUNCEMENT.message}</span>
        </p>
        <button
          type="button"
          className="announcement-bar-close"
          aria-label="Dismiss announcement"
          title="Dismiss announcement"
          onClick={dismissAnnouncement}
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
