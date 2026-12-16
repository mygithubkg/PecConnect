import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnnouncementBar } from "./announcement-bar";

class ResizeObserverMock {
  observe() {}
  disconnect() {}
}

describe("AnnouncementBar", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.style.removeProperty("--announcement-height");
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  });

  it("renders the announcement and persists dismissal to localStorage", () => {
    render(<AnnouncementBar />);
    expect(screen.getByRole("region", { name: "Campus announcement" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss announcement" }));
    expect(screen.queryByRole("region", { name: "Campus announcement" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem("pec-connect:announcement-dismissed:pec-connect-portal-2026-12")).toBe("1");
  });

  it("stays hidden when already dismissed in localStorage", () => {
    window.localStorage.setItem("pec-connect:announcement-dismissed:pec-connect-portal-2026-12", "1");
    render(<AnnouncementBar />);
    expect(screen.queryByRole("region", { name: "Campus announcement" })).not.toBeInTheDocument();
  });
});
