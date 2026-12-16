"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Award,
  Bell,
  BookOpenCheck,
  BookOpenText,
  BriefcaseBusiness,
  CalendarDays,
  Compass,
  FileCheck2,
  GraduationCap,
  Home,
  Lightbulb,
  LogOut,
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
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { PecCrestLogo, PecOfficialLogo } from "@/components/brand/pec-brand";
import { cn } from "@/lib/utils";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import type { Profile } from "@/lib/api/models";
import { toast } from "sonner";
import { listNotifications } from "@/lib/api/workspace";
import { memberProfileHref } from "@/lib/username";

const primaryNavigation = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/directory", label: "Directory", icon: Compass },
  { href: "/communities", label: "Communities", icon: UsersRound },
  { href: "/mentors", label: "Mentoring", icon: GraduationCap },
  { href: "/referrals", label: "Referrals", icon: BriefcaseBusiness },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/experiences", label: "Experiences", icon: BookOpenCheck },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/introductions", label: "Introductions", icon: BookOpenText },
  { href: "/resume-reviews", label: "Resume reviews", icon: FileCheck2 },
  { href: "/startups", label: "Startups", icon: Lightbulb },
  { href: "/leaderboard", label: "Leaderboard", icon: Award },
];

const mobileNavigation = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/directory", label: "Directory", icon: Compass },
  { href: "/communities", label: "Communities", icon: UsersRound },
  { href: "/mentors", label: "Mentors", icon: GraduationCap },
  { href: "/settings", label: "Settings", icon: Settings },
];

const routeTitles: Array<{ prefix: string; title: string }> = [
  { prefix: "/home", title: "Home" },
  { prefix: "/directory", title: "Member directory" },
  { prefix: "/communities", title: "Communities" },
  { prefix: "/mentors", title: "Mentoring" },
  { prefix: "/referrals", title: "Referrals & jobs" },
  { prefix: "/notifications", title: "Notifications" },
  { prefix: "/experiences", title: "Experience library" },
  { prefix: "/events", title: "PEC events" },
  { prefix: "/introductions", title: "Introductions" },
  { prefix: "/resume-reviews", title: "Resume reviews" },
  { prefix: "/startups", title: "PEC startups" },
  { prefix: "/leaderboard", title: "Leaderboard" },
  { prefix: "/members", title: "Member profile" },
  { prefix: "/admin", title: "Moderation & admin" },
  { prefix: "/settings", title: "Settings & privacy" },
  { prefix: "/appeals", title: "Appeals" },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/home" && pathname.startsWith(`${href}/`));
}

function getSectionTitle(pathname: string): string {
  const match = routeTitles.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`),
  );
  if (match) return match.title;
  return pathname.split("/").filter(Boolean).length === 1 ? "Member profile" : "PECConnect";
}

function initials(name: string | null): string {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

function memberMetaLabel(profile: Profile): string {
  const roleLabel = profile.member_type === "student" ? "Student" : "Alumni";
  if (profile.branch) return `${roleLabel} · ${profile.branch}`;
  return "Verified PEC member";
}

export function AppShell({ children, profile }: Readonly<{ children: React.ReactNode; profile: Profile }>) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const unreadNotifications = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => listNotifications({ unread: "true", limit: 30 }),
    staleTime: 30_000,
  });
  const unreadCount = unreadNotifications.data?.items.length ?? 0;
  const unreadLabel = unreadCount === 30 ? "30+" : String(unreadCount);
  const sectionTitle = getSectionTitle(pathname);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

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

      {menuOpen && (
        <button
          type="button"
          className="mobile-menu-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="x-shell-grid">
        <aside className={cn("desktop-sidebar", menuOpen && "mobile-sidebar-open")} aria-label="Main navigation">
          <div className="sidebar-top-row">
            <Link
              href="/home"
              className="sidebar-brand-mark"
              aria-label="PECConnect home"
              title="PECConnect · Punjab Engineering College"
              onClick={() => setMenuOpen(false)}
            >
              <PecOfficialLogo height={32} priority className="sidebar-logo-full" />
              <PecCrestLogo size={34} className="sidebar-logo-compact" />
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="sidebar-close-button"
              aria-label="Close navigation"
              onClick={() => setMenuOpen(false)}
            >
              <X size={18} />
            </Button>
          </div>

          <nav className="primary-nav">
            {primaryNavigation.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              const isNotifications = href === "/notifications";
              return (
                <Link
                  key={href}
                  href={href}
                  title={label}
                  aria-current={active ? "page" : undefined}
                  aria-label={isNotifications && unreadCount > 0 ? `${label}, ${unreadLabel} unread` : label}
                  className={cn("nav-link", active && "nav-link-active")}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="nav-icon-wrap">
                    <Icon size={20} strokeWidth={active ? 2.35 : 1.9} aria-hidden="true" />
                    {isNotifications && unreadCount > 0 && <span className="nav-unread-dot" aria-hidden="true" />}
                  </span>
                  <span className="nav-label">{label}</span>
                  {isNotifications && unreadCount > 0 && (
                    <span className="nav-unread-pill" aria-hidden="true">{unreadLabel}</span>
                  )}
                </Link>
              );
            })}

            {(profile.role === "admin" || profile.role === "moderator") && (
              <Link
                href="/admin"
                title="Admin"
                aria-current={isActive(pathname, "/admin") ? "page" : undefined}
                className={cn("nav-link", isActive(pathname, "/admin") && "nav-link-active")}
                onClick={() => setMenuOpen(false)}
              >
                <span className="nav-icon-wrap">
                  <ShieldCheck size={20} strokeWidth={isActive(pathname, "/admin") ? 2.35 : 1.9} aria-hidden="true" />
                </span>
                <span className="nav-label">Admin</span>
              </Link>
            )}

            <div className="nav-divider" aria-hidden="true" />

            <Link
              href="/settings"
              title="Settings"
              aria-current={isActive(pathname, "/settings") ? "page" : undefined}
              className={cn("nav-link", isActive(pathname, "/settings") && "nav-link-active")}
              onClick={() => setMenuOpen(false)}
            >
              <span className="nav-icon-wrap">
                <Settings size={20} strokeWidth={isActive(pathname, "/settings") ? 2.35 : 1.9} aria-hidden="true" />
              </span>
              <span className="nav-label">Settings</span>
            </Link>
          </nav>

          <div className="sidebar-footer">
            <div className="sidebar-account-row">
              <Link
                href={memberProfileHref(profile)}
                className="sidebar-profile-pill"
                title={`${profile.full_name || "PEC Member"} — View profile`}
                onClick={() => setMenuOpen(false)}
              >
                <span className="avatar-large" aria-hidden="true">{initials(profile.full_name)}</span>
                <span className="sidebar-profile-meta">
                  <strong>{profile.full_name || "PEC member"}</strong>
                  <span>{memberMetaLabel(profile)}</span>
                </span>
              </Link>

              <div className="sidebar-utility-actions">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Toggle color theme"
                  title="Toggle color theme"
                  onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                >
                  <Sun size={16} className="theme-icon-light" />
                  <Moon size={16} className="theme-icon-dark" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={signOut}
                >
                  <LogOut size={16} />
                </Button>
              </div>
            </div>
          </div>
        </aside>

        <div className="center-column">
          <header className="center-header">
            <div className="center-header-inner">
              <div className="center-header-title-group">
                <Button
                  variant="ghost"
                  size="icon"
                  className="mobile-menu-button"
                  aria-label={menuOpen ? "Close navigation" : "Open navigation"}
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  {menuOpen ? <X size={19} /> : <Menu size={19} />}
                </Button>
                <Link href="/home" className="center-header-brand-mobile" aria-label="PECConnect home">
                  <PecCrestLogo size={26} />
                </Link>
                <span className="center-header-title">{sectionTitle}</span>
              </div>

              <span className="center-header-meta">Punjab Engineering College</span>

              <div className="center-header-mobile-actions">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Toggle color theme"
                  onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                >
                  <Sun size={17} className="theme-icon-light" />
                  <Moon size={17} className="theme-icon-dark" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={unreadCount ? `Notifications, ${unreadLabel} unread` : "Notifications"}
                  onClick={() => router.push("/notifications")}
                  className="notification-button"
                >
                  <Bell size={17} />
                  {unreadCount > 0 && <span className="notification-badge" aria-hidden="true">{unreadLabel}</span>}
                </Button>
              </div>
            </div>
          </header>

          <main id="main-content" className="main-content" tabIndex={-1}>
            {children}
          </main>
        </div>

        <aside className="right-rail" aria-label="Search and PEC highlights">
          <form
            className="global-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("q")?.toString().trim();
              router.push(value ? `/directory?q=${encodeURIComponent(value)}` : "/directory");
            }}
          >
            <Search size={16} aria-hidden="true" />
            <label htmlFor="global-search" className="sr-only">Search PECConnect</label>
            <input
              ref={searchInputRef}
              id="global-search"
              name="q"
              placeholder="Search PEC members, skills, topics"
            />
            <kbd aria-hidden="true">⌘K</kbd>
          </form>

          <section className="rail-card">
            <div className="rail-pec-header">
              <PecOfficialLogo height={34} />
            </div>
            <h2>Punjab Engineering College</h2>
            <p>Connect with verified students and alumni across branches, batches, and industries.</p>
            <div className="rail-quick-links">
              <Link href="/directory" className="rail-link">
                <span>Explore member directory</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/mentors" className="rail-link">
                <span>Find an alumni mentor</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/referrals" className="rail-link">
                <span>Browse campus referrals</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className="rail-note">
            <span className="privacy-icon" aria-hidden="true">✓</span>
            <div>
              <strong>Verified Campus Network</strong>
              <p>Access is restricted to verified PEC Chandigarh students and alumni.</p>
            </div>
          </section>

          <footer className="rail-footer">
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/settings">Settings</Link>
            <span>PECConnect · Est. 1921</span>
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
