"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Bell,
  BookOpenCheck,
  BookOpenText,
  BriefcaseBusiness,
  CalendarDays,
  Compass,
  FileCheck2,
  Home,
  Lightbulb,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UsersRound,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { Profile } from "@/lib/api/models";
import { toast } from "sonner";
import { listNotifications } from "@/lib/api/workspace";

const navigation = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/introductions", label: "Introductions", icon: BookOpenText },
  { href: "/directory", label: "Member directory", icon: Compass },
  { href: "/communities", label: "Communities", icon: UsersRound },
  { href: "/mentors", label: "Mentoring", icon: UsersRound },
  { href: "/referrals", label: "Referrals", icon: BriefcaseBusiness },
  { href: "/experiences", label: "Experiences", icon: BookOpenCheck },
  { href: "/resume-reviews", label: "Resume reviews", icon: FileCheck2 },
  { href: "/startups", label: "Startups", icon: Lightbulb },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/leaderboard", label: "Leaderboard", icon: Award },
];

const mobileNavigation = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/communities", label: "Communities", icon: UsersRound },
  { href: "/mentors", label: "Mentors", icon: Compass },
  { href: "/referrals", label: "Referrals", icon: BriefcaseBusiness },
  { href: "/settings", label: "Profile", icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/home" && pathname.startsWith(`${href}/`));
}

function Brand() {
  return (
    <Link href="/home" className="brand-lockup" aria-label="PEC Connect home">
      <span className="brand-mark" aria-hidden="true">P</span>
      <span>
        <strong>PEC Connect</strong>
        <small>Alumni network</small>
      </span>
    </Link>
  );
}

function initials(name: string | null): string {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

export function AppShell({ children, profile }: Readonly<{ children: React.ReactNode; profile: Profile }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const unreadNotifications = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => listNotifications({ unread: "true", limit: 30 }),
    staleTime: 30_000,
  });
  const unreadCount = unreadNotifications.data?.items.length ?? 0;
  const unreadLabel = unreadCount === 30 ? "30+" : String(unreadCount);

  async function signOut() {
    const supabase = createBrowserSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("We couldn’t sign you out. Please try again.");
      return;
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-area">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu-button"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X /> : <Menu />}
            </Button>
            <Brand />
          </div>
          <form
            className="global-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("q")?.toString().trim();
              router.push(value ? `/directory?q=${encodeURIComponent(value)}` : "/directory");
            }}
          >
            <Search size={17} aria-hidden="true" />
            <label htmlFor="global-search" className="sr-only">Search PEC Connect</label>
            <input id="global-search" name="q" placeholder="Search people, topics, communities" />
            <kbd aria-hidden="true">⌘ K</kbd>
          </form>
          <div className="topbar-actions">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle color theme"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              <Sun className="theme-icon-light" />
              <Moon className="theme-icon-dark" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={unreadCount ? `Notifications, ${unreadLabel} unread` : "Notifications"}
              onClick={() => router.push("/notifications")}
              className="notification-button"
            >
              <Bell />
              {unreadCount > 0 && <span className="notification-badge" aria-hidden="true">{unreadLabel}</span>}
            </Button>
            <button type="button" className="profile-menu" onClick={() => router.push("/profile")}>
              <span className="avatar-fallback" aria-hidden="true">{initials(profile.full_name)}</span>
              <span className="sr-only">Open profile</span>
            </button>
            <Button variant="ghost" size="sm" className="signout-button" onClick={signOut}>Sign out</Button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <button
          className="mobile-menu-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div className="content-grid app-layout">
        <aside className={cn("desktop-sidebar", menuOpen && "mobile-sidebar-open")} aria-label="Main navigation">
          <div className="sidebar-profile">
            <span className="avatar-large" aria-hidden="true">{initials(profile.full_name)}</span>
            <div>
              <strong>{profile.full_name || "Your profile"}</strong>
              <span>Verified member</span>
            </div>
          </div>
          <nav className="primary-nav">
            <span className="nav-section-label">Workspace</span>
            {navigation.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className={cn("nav-link", isActive(pathname, href) && "nav-link-active")}
                onClick={() => setMenuOpen(false)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}
            {(profile.role === "admin" || profile.role === "moderator") && (
              <Link href="/admin" aria-current={isActive(pathname, "/admin") ? "page" : undefined} className={cn("nav-link", isActive(pathname, "/admin") && "nav-link-active")}>
                <ShieldCheck size={18} aria-hidden="true" /><span>Admin</span>
              </Link>
            )}
            <span className="nav-section-label nav-section-spaced">Account</span>
            <Link href="/settings" className={cn("nav-link", isActive(pathname, "/settings") && "nav-link-active")}>
              <Settings size={18} aria-hidden="true" /><span>Settings</span>
            </Link>
          </nav>
          <div className="sidebar-footer">
            <span className="privacy-indicator"><span aria-hidden="true" /> Private by design</span>
            <button type="button" onClick={signOut} className="sidebar-signout">Sign out</button>
          </div>
        </aside>

        <main id="main-content" className="main-content" tabIndex={-1}>
          {children}
        </main>

        <aside className="right-rail" aria-label="Helpful links">
          <section className="rail-card">
            <span className="eyebrow">Your community</span>
            <h2>Make your next connection count.</h2>
            <p>Find a mentor, share your experience, or ask your PEC community a question.</p>
            <Link href="/directory" className="rail-link">Explore members <span aria-hidden="true">→</span></Link>
          </section>
          <section className="rail-note">
            <span className="privacy-icon" aria-hidden="true">✓</span>
            <div>
              <strong>A trusted space</strong>
              <p>PEC Connect is reserved for verified students and alumni.</p>
            </div>
          </section>
          <footer className="rail-footer">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <span>PEC Connect</span>
          </footer>
        </aside>
      </div>

      <nav className="mobile-tabbar" aria-label="Primary">
        {mobileNavigation.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className={cn("mobile-tab", isActive(pathname, href) && "mobile-tab-active")}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
