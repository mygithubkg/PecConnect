"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  CalendarDays,
  Compass,
  GraduationCap,
  Home,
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AvatarPicker } from "@/components/ui/avatar-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MemberAvatar } from "@/components/ui/member-avatar";
import { PecCrestLogo, PecOfficialLogo } from "@/components/brand/pec-brand";
import { cn } from "@/lib/utils";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { updateMyProfile } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { Profile } from "@/lib/api/models";
import { toast } from "sonner";
import { AVATAR_OPTIONS } from "@/lib/avatars";
import { listCommunities, listDmConversations, listNotifications } from "@/lib/api/workspace";
import { memberProfileHref } from "@/lib/username";

const primaryNavigation = [
  { href: "/home", label: "Home", icon: Home },
  { href: "/directory", label: "Directory", icon: Compass },
  { href: "/communities", label: "Communities", icon: UsersRound },
  { href: "/mentors", label: "Mentoring", icon: GraduationCap },
  { href: "/events", label: "Events", icon: CalendarDays },
  { href: "/notifications", label: "Notifications", icon: Bell },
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
  { prefix: "/user", title: "Member profile" },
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
  return match?.title ?? "PECConnect";
}

function memberMetaLabel(profile: Profile): string {
  const roleLabel = profile.member_type === "student" ? "Student" : "Alumni";
  if (profile.branch) return `${roleLabel} · ${profile.branch}`;
  return "Verified PEC member";
}

export function AppShell({ children, profile }: Readonly<{ children: React.ReactNode; profile: Profile }>) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_OPTIONS[0].url);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const saveAvatar = useMutation({
    mutationFn: (avatarUrl: string) => updateMyProfile({ avatar_url: avatarUrl }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["me", "profile"], updated);
      await queryClient.invalidateQueries({ queryKey: ["home", "feed"] });
      toast.success("Avatar saved to your profile.");
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Could not save your avatar.");
    },
  });

  const unreadNotifications = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => listNotifications({ unread: "true", limit: 30 }),
    staleTime: 30_000,
  });
  const communitiesSummary = useQuery({
    queryKey: ["communities"],
    queryFn: () => listCommunities(),
    staleTime: 30_000,
  });
  const dmsSummary = useQuery({
    queryKey: ["dms"],
    queryFn: () => listDmConversations(),
    staleTime: 30_000,
  });
  const unreadCount = unreadNotifications.data?.items.length ?? 0;
  const unreadLabel = unreadCount === 30 ? "30+" : String(unreadCount);
  const unreadChatCount =
    (communitiesSummary.data?.items ?? []).reduce((sum, item) => sum + (item.unread_count ?? 0), 0) +
    (dmsSummary.data?.items ?? []).reduce((sum, item) => sum + (item.unread_count ?? 0), 0);
  const unreadChatLabel = unreadChatCount > 99 ? "99+" : String(unreadChatCount);
  const isCommunitiesWorkspace =
    pathname === "/communities" || (pathname.startsWith("/communities/") && !pathname.includes("/questions/"));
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

      <div className={cn("x-shell-grid", isCommunitiesWorkspace && "x-shell-grid-wide")}>
        <aside className={cn("desktop-sidebar", menuOpen && "mobile-sidebar-open")} aria-label="Main navigation">
          <div className="sidebar-top-row">
            <Link
              href="/home"
              className="sidebar-brand-mark"
              aria-label="PECConnect home"
              title="PECConnect · Punjab Engineering College"
              onClick={() => setMenuOpen(false)}
            >
              <PecOfficialLogo height={46} priority className="sidebar-logo-full" />
              <PecCrestLogo size={36} className="sidebar-logo-compact" />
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
              const isCommunities = href === "/communities";
              const showBadge =
                (isNotifications && unreadCount > 0) || (isCommunities && unreadChatCount > 0);
              const badgeText = isNotifications ? unreadLabel : unreadChatLabel;
              const badgeCount = isNotifications ? unreadCount : unreadChatCount;
              return (
                <Link
                  key={href}
                  href={href}
                  title={label}
                  aria-current={active ? "page" : undefined}
                  aria-label={showBadge ? `${label}, ${badgeCount} unread` : label}
                  className={cn("nav-link", active && "nav-link-active")}
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="nav-icon-wrap">
                    <Icon size={20} strokeWidth={active ? 2.35 : 1.9} aria-hidden="true" />
                    {showBadge && <span className="nav-unread-dot" aria-hidden="true" />}
                  </span>
                  <span className="nav-label">{label}</span>
                  {showBadge && (
                    <span className="nav-unread-pill" aria-hidden="true">{badgeText}</span>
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
                <MemberAvatar src={profile.avatar_url} name={profile.full_name} size={38} />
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

          <main id="main-content" className={cn("main-content", isCommunitiesWorkspace && "main-content-chat")} tabIndex={-1}>
            {children}
          </main>
        </div>

        {!isCommunitiesWorkspace && <aside className="right-rail" aria-label="Search and PEC highlights">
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
              <Link href="/communities" className="rail-link">
                <span>Browse communities</span>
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
        </aside>}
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

      <Dialog
        open={Boolean(profile.onboarding_completed && !profile.avatar_url && !promptDismissed)}
        onOpenChange={(open) => {
          if (!open) setPromptDismissed(true);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose your profile avatar</DialogTitle>
            <DialogDescription>
              Pick one of the presets below so PEC members can recognize you across the community.
            </DialogDescription>
          </DialogHeader>
          <AvatarPicker
            value={selectedAvatar}
            onChange={setSelectedAvatar}
            label="Select an avatar"
            helperText=""
          />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setPromptDismissed(true)}>
              Skip for now
            </Button>
            <Button
              type="button"
              disabled={saveAvatar.isPending || !selectedAvatar}
              onClick={() => saveAvatar.mutate(selectedAvatar)}
            >
              {saveAvatar.isPending ? "Saving…" : "Save avatar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
