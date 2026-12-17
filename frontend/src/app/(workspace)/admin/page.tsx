"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Archive,
  ArchiveRestore,
  BarChart3,
  Check,
  FileCheck2,
  Flag,
  Pencil,
  Plus,
  Shield,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/client";
import { getMyProfile } from "@/lib/api/auth";
import {
  applyModerationAction,
  changeUserRole,
  createCommunity,
  decideVerification,
  getAdminStats,
  getVerificationProofUrl,
  listAdminUsers,
  listAdminVerifications,
  listAuditLogs,
  listCommunities,
  listModerationReports,
  resolveReport,
  updateCommunity,
} from "@/lib/api/workspace";

type AdminTab = "overview" | "verification" | "reports" | "users" | "communities" | "audit";

type ModerationTargetType =
  | "user"
  | "profile"
  | "post"
  | "comment"
  | "referral"
  | "community_message"
  | "dm_message";

function targetType(value: string): ModerationTargetType | null {
  return value === "user" ||
    value === "profile" ||
    value === "post" ||
    value === "comment" ||
    value === "referral" ||
    value === "community_message" ||
    value === "dm_message"
    ? value
    : null;
}

function useAdminPages() {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [reportStatus, setReportStatus] = useState<"open" | "reviewing" | "resolved" | "dismissed">("open");
  const [userSearch, setUserSearch] = useState("");
  const [searchText, setSearchText] = useState("");
  const [verificationReason, setVerificationReason] = useState("");
  const [moderationReason, setModerationReason] = useState("");
  const [proofLink, setProofLink] = useState<{ id: string; url: string } | null>(null);
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const isAdmin = profile.data?.role === "admin";
  const canModerate = isAdmin || profile.data?.role === "moderator";
  const stats = useQuery({ queryKey: ["admin", "stats"], queryFn: getAdminStats, enabled: Boolean(isAdmin && tab === "overview") });
  const users = useInfiniteQuery({
    queryKey: ["admin", "users", searchText],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listAdminUsers({ q: searchText || undefined, limit: 30, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(isAdmin && tab === "users"),
  });
  const verifications = useInfiniteQuery({
    queryKey: ["admin", "verifications"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listAdminVerifications({ status: "pending", limit: 30, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(isAdmin && tab === "verification"),
  });
  const reports = useInfiniteQuery({
    queryKey: ["admin", "reports", reportStatus],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listModerationReports({ status: reportStatus, limit: 30, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(canModerate && tab === "reports"),
  });
  const communities = useQuery({
    queryKey: ["admin", "communities"],
    queryFn: () => listCommunities({ include_archived: "true" }),
    enabled: Boolean(isAdmin && tab === "communities"),
  });
  const audit = useInfiniteQuery({
    queryKey: ["admin", "audit"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listAuditLogs({ limit: 50, cursor: pageParam }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(isAdmin && tab === "audit"),
  });

  const refreshAdminData = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["admin"] }),
    queryClient.invalidateQueries({ queryKey: ["communities"] }),
  ]);
  const verificationDecision = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approved" | "rejected" }) =>
      decideVerification(id, action, action === "rejected" ? verificationReason.trim() : ""),
    onSuccess: async () => {
      setVerificationReason("");
      await refreshAdminData();
      toast.success("Verification request reviewed.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not review this request."),
  });
  const proof = useMutation({
    mutationFn: getVerificationProofUrl,
    onSuccess: ({ signed_url }, id) => setProofLink({ id, url: signed_url }),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not open the proof file."),
  });
  const reportDecision = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "reviewing" | "resolved" | "dismissed" }) =>
      resolveReport(id, status, moderationReason.trim()),
    onSuccess: async () => {
      setModerationReason("");
      await refreshAdminData();
      toast.success("Report review updated.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update this report."),
  });
  const moderation = useMutation({
    mutationFn: (input: {
      target_type: ModerationTargetType;
      target_id: string;
      action: "hide" | "restore" | "warn" | "suspend" | "ban" | "unban" | "revoke_verification";
      reason: string;
    }) => applyModerationAction(input),
    onSuccess: async () => {
      setModerationReason("");
      await refreshAdminData();
      toast.success("Moderation action applied.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not apply this action."),
  });
  const roleChange = useMutation({
    mutationFn: ({ id, role }: { id: string; role: "member" | "moderator" | "admin" }) => changeUserRole(id, role),
    onSuccess: refreshAdminData,
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not change this role."),
  });
  const updateCommunityMutation = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: {
        name?: string;
        slug?: string;
        description?: string;
        type?: "general" | "branch" | "batch" | "placements" | "startups" | "custom";
        visibility?: "verified_members" | "private";
        is_archived?: boolean;
      };
    }) => updateCommunity(id, input),
    onSuccess: async () => {
      await refreshAdminData();
      toast.success("Community updated.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update this community."),
  });
  const createCommunityMutation = useMutation({
    mutationFn: (input: { name: string; slug: string; description: string; type: "general" | "branch" | "batch" | "placements" | "startups" | "custom"; visibility: "verified_members" | "private" }) => createCommunity(input),
    onSuccess: async () => {
      await refreshAdminData();
      toast.success("Community created.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not create this community."),
  });

  const tabs = useMemo(() => {
    const all: { id: AdminTab; label: string; icon: typeof BarChart3; roles: Array<"admin" | "moderator"> }[] = [
      { id: "overview", label: "Dashboard", icon: BarChart3, roles: ["admin"] },
      { id: "verification", label: "Verification", icon: FileCheck2, roles: ["admin"] },
      { id: "reports", label: "Reports", icon: Flag, roles: ["admin", "moderator"] },
      { id: "users", label: "Users", icon: UsersRound, roles: ["admin"] },
      { id: "communities", label: "Communities", icon: UsersRound, roles: ["admin"] },
      { id: "audit", label: "Audit log", icon: Activity, roles: ["admin"] },
    ];
    return all.filter((item) => {
      const role = profile.data?.role;
      return (role === "admin" || role === "moderator") && item.roles.includes(role);
    });
  }, [profile.data]);

  return {
    tab,
    setTab,
    reportStatus,
    setReportStatus,
    userSearch,
    setUserSearch,
    searchText,
    setSearchText,
    verificationReason,
    setVerificationReason,
    moderationReason,
    setModerationReason,
    proofLink,
    profile,
    isAdmin,
    canModerate,
    stats,
    users,
    verifications,
    reports,
    communities,
    audit,
    verificationDecision,
    proof,
    reportDecision,
    moderation,
    roleChange,
    updateCommunityMutation,
    createCommunityMutation,
    tabs,
  };
}

export default function AdminPage() {
  const admin = useAdminPages();
  if (admin.profile.isLoading) return <LoadingState label="Checking administrator access" />;
  if (admin.profile.isError) return <RetryState title="We couldn’t verify administrator access" onRetry={() => void admin.profile.refetch()} />;
  if (!admin.canModerate) return <EmptyState title="Administrator access required" message="This area is only available to PEC Connect moderators and administrators." />;
  const activeTab = admin.profile.data?.role === "moderator" && admin.tab === "overview" ? "reports" : admin.tab;

  return (
    <div className="admin-layout">
      <header className="feature-heading"><div><span className="eyebrow">PEC Connect operations</span><h1>Admin panel</h1><p>Review community health, verifications, and reports.</p></div><span className="feature-heading-icon"><Shield /></span></header>
      <nav className="admin-tabs" aria-label="Admin sections">
        {admin.tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={activeTab === id ? "admin-tab admin-tab-active" : "admin-tab"} onClick={() => admin.setTab(id)}><Icon size={17} />{label}</button>)}
      </nav>
      {activeTab === "overview" && <AdminOverview admin={admin} />}
      {activeTab === "verification" && <VerificationQueue admin={admin} />}
      {activeTab === "reports" && <ReportsQueue admin={admin} />}
      {activeTab === "users" && <UsersQueue admin={admin} />}
      {activeTab === "communities" && <CommunityManager admin={admin} />}
      {activeTab === "audit" && <AuditViewer admin={admin} />}
    </div>
  );
}

type AdminState = ReturnType<typeof useAdminPages>;

function AdminOverview({ admin }: Readonly<{ admin: AdminState }>) {
  if (!admin.isAdmin) return <EmptyState title="Admin dashboard unavailable" message="Only administrators can view platform-wide statistics." />;
  if (admin.stats.isLoading) return <LoadingState label="Loading dashboard statistics" />;
  if (admin.stats.isError) return <RetryState title="Couldn’t load dashboard statistics" onRetry={() => void admin.stats.refetch()} />;
  const stats = admin.stats.data;
  if (!stats) return <EmptyState title="No dashboard data" message="Statistics are not available." />;
  const values = [
    ["Verified members", stats.verified_users],
    ["Active in last 24h", stats.daily_active_users],
    ["Community posts", stats.posts],
    ["Mentoring bookings", stats.bookings],
    ["Referral posts", stats.referrals],
    ["Open reports", stats.open_reports],
  ];
  return <section className="admin-stat-grid">{values.map(([label, value]) => <Card key={label.toString()}><CardContent><span className="eyebrow">{label}</span><strong>{value}</strong></CardContent></Card>)}</section>;
}

function VerificationQueue({ admin }: Readonly<{ admin: AdminState }>) {
  const items = admin.verifications.data?.pages.flatMap((page) => page.items) ?? [];
  if (admin.verifications.isLoading) return <LoadingState label="Loading verification queue" />;
  if (admin.verifications.isError) return <RetryState title="Couldn’t load verification requests" onRetry={() => void admin.verifications.refetch()} />;
  return <section className="admin-section">
    <div className="feature-results-heading"><h2>Pending verification requests</h2><span>{items.length}</span></div>
    {items.length === 0 ? <EmptyState title="Queue is clear" message="No pending manual verification requests." /> : items.map((item) => (
      <Card key={item.id}><CardContent className="admin-item-card">
        <div><span className="eyebrow">{item.branch} · {item.degree}</span><h3>{item.full_name}</h3><p>Roll number: {item.roll_number} · {item.admission_year}–{item.graduation_year}</p><small>Request {item.id} · submitted {new Date(item.created_at).toLocaleDateString()}</small></div>
        <div className="admin-item-actions">
          {item.proof_path && <Button variant="outline" disabled={admin.proof.isPending} onClick={() => admin.proof.mutate(item.id)}>{admin.proof.isPending ? "Preparing…" : "View proof"}</Button>}
          {admin.proofLink?.id === item.id && <a href={admin.proofLink.url} target="_blank" rel="noreferrer">Open signed proof link</a>}
          <Button disabled={admin.verificationDecision.isPending} onClick={() => admin.verificationDecision.mutate({ id: item.id, action: "approved" })}><Check /> Approve</Button>
          <div className="admin-reject-row"><input className="field-control" placeholder="Reason required to reject" maxLength={1000} value={admin.verificationReason} onChange={(event) => admin.setVerificationReason(event.target.value)} /><Button variant="destructive" disabled={!admin.verificationReason.trim() || admin.verificationDecision.isPending} onClick={() => admin.verificationDecision.mutate({ id: item.id, action: "rejected" })}>Reject</Button></div>
        </div>
      </CardContent></Card>
    ))}
    {admin.verifications.hasNextPage && <Button variant="outline" onClick={() => void admin.verifications.fetchNextPage()} disabled={admin.verifications.isFetchingNextPage}>Load more</Button>}
  </section>;
}

function ReportsQueue({ admin }: Readonly<{ admin: AdminState }>) {
  const items = admin.reports.data?.pages.flatMap((page) => page.items) ?? [];
  if (admin.reports.isLoading) return <LoadingState label="Loading moderation reports" />;
  if (admin.reports.isError) return <RetryState title="Couldn’t load reports" onRetry={() => void admin.reports.refetch()} />;
  return <section className="admin-section">
    <div className="feature-results-heading"><h2>Reports queue</h2><label className="inline-select"><span className="sr-only">Report status</span><select className="field-control" value={admin.reportStatus} onChange={(event) => {
      const value = event.target.value;
      if (value === "open" || value === "reviewing" || value === "resolved" || value === "dismissed") admin.setReportStatus(value);
    }}><option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></label></div>
    {items.length === 0 ? <EmptyState title="No reports in this queue" message="There are no reports with this status." /> : items.map((item) => {
      const safeTarget = targetType(item.target_type);
      return <Card key={item.id}><CardContent className="admin-item-card">
        <div><span className="eyebrow">{item.reason.replaceAll("_", " ")} · {item.target_type.replaceAll("_", " ")}</span><h3>Reported content</h3><p>{item.details || "No additional details."}</p>{item.target_preview && <p className="report-preview-quote">“{item.target_preview}”</p>}<small>Target ID: {item.target_id} · report ID: {item.id}</small>{!item.target_preview && <small>Context preview isn’t included for this target type.</small>}</div>
        <div className="admin-item-actions">
          {item.status === "open" && <Button variant="outline" onClick={() => admin.reportDecision.mutate({ id: item.id, status: "reviewing" })}>Mark reviewing</Button>}
          <label className="form-field"><span>Resolution or action reason</span><input className="field-control" maxLength={1000} value={admin.moderationReason} onChange={(event) => admin.setModerationReason(event.target.value)} /></label>
          <div className="admin-action-buttons">
            <Button disabled={admin.reportDecision.isPending} onClick={() => admin.reportDecision.mutate({ id: item.id, status: "resolved" })}>Resolve</Button>
            <Button variant="ghost" disabled={admin.reportDecision.isPending} onClick={() => admin.reportDecision.mutate({ id: item.id, status: "dismissed" })}>Dismiss</Button>
            {safeTarget && (item.target_type === "user" || item.target_type === "profile") && <>
              <Button variant="outline" disabled={!admin.moderationReason.trim() || admin.moderation.isPending} onClick={() => admin.moderation.mutate({ target_type: safeTarget, target_id: item.target_id, action: "warn", reason: admin.moderationReason.trim() })}>Warn</Button>
              <Button variant="destructive" disabled={!admin.moderationReason.trim() || admin.moderation.isPending} onClick={() => admin.moderation.mutate({ target_type: safeTarget, target_id: item.target_id, action: "suspend", reason: admin.moderationReason.trim() })}>Suspend</Button>
              <Button variant="destructive" disabled={!admin.moderationReason.trim() || admin.moderation.isPending} onClick={() => admin.moderation.mutate({ target_type: safeTarget, target_id: item.target_id, action: "ban", reason: admin.moderationReason.trim() })}>Ban</Button>
            </>}
            {safeTarget && item.target_type !== "user" && item.target_type !== "profile" && <Button variant="destructive" disabled={!admin.moderationReason.trim() || admin.moderation.isPending} onClick={() => admin.moderation.mutate({ target_type: safeTarget, target_id: item.target_id, action: "hide", reason: admin.moderationReason.trim() })}>Hide content</Button>}
          </div>
        </div>
      </CardContent></Card>;
    })}
    {admin.reports.hasNextPage && <Button variant="outline" onClick={() => void admin.reports.fetchNextPage()} disabled={admin.reports.isFetchingNextPage}>Load more reports</Button>}
  </section>;
}

function UsersQueue({ admin }: Readonly<{ admin: AdminState }>) {
  const items = admin.users.data?.pages.flatMap((page) => page.items) ?? [];
  if (admin.users.isLoading) return <LoadingState label="Loading user directory" />;
  if (admin.users.isError) return <RetryState title="Couldn’t load users" onRetry={() => void admin.users.refetch()} />;
  return <section className="admin-section">
    <form className="admin-search-form" onSubmit={(event) => { event.preventDefault(); admin.setSearchText(admin.userSearch.trim()); }}>
      <label className="sr-only" htmlFor="admin-user-search">Search users</label><input id="admin-user-search" className="field-control" value={admin.userSearch} onChange={(event) => admin.setUserSearch(event.target.value)} placeholder="Search users" /><Button type="submit">Search</Button>
    </form>
    {items.length === 0 ? <EmptyState title="No users found" message="Try a different search." /> : items.map((user) => <Card key={user.id}><CardContent className="admin-item-card">
      <div><span className="eyebrow">{user.member_type || "Member"} · {user.status}</span><h3>{user.full_name || "PEC member"}</h3><p>{user.branch || "Branch not set"}{user.graduation_year ? ` · Class of ${user.graduation_year}` : ""}{user.current_company ? ` · ${user.current_company}` : ""}</p><small>{user.is_verified ? "Verified" : "Not verified"} · {user.onboarding_completed ? "Onboarded" : "Onboarding incomplete"} · {user.id}</small></div>
      <div className="admin-item-actions">
        <label className="form-field"><span>Role</span><select className="field-control" value={user.role} disabled={admin.roleChange.isPending} onChange={(event) => {
          const role = event.target.value;
          if (role === "member" || role === "moderator" || role === "admin") admin.roleChange.mutate({ id: user.id, role });
        }}><option value="member">Member</option><option value="moderator">Moderator</option><option value="admin">Admin</option></select></label>
        <div className="admin-action-buttons">
          <Button variant="outline" disabled={admin.moderation.isPending || user.status === "suspended"} onClick={() => {
            admin.moderation.mutate({ target_type: "user", target_id: user.id, action: "suspend", reason: "Administrative review" });
          }}>Suspend</Button>
          <Button variant="destructive" disabled={admin.moderation.isPending || user.status === "banned"} onClick={() => {
            admin.moderation.mutate({ target_type: "user", target_id: user.id, action: "ban", reason: "Administrative review" });
          }}>Ban</Button>
          {user.status !== "active" && <Button variant="ghost" disabled={admin.moderation.isPending} onClick={() => {
            admin.moderation.mutate({ target_type: "user", target_id: user.id, action: "unban", reason: "Administrative review" });
          }}>Restore access</Button>}
          {user.is_verified && <Button variant="ghost" disabled={admin.moderation.isPending} onClick={() => {
            admin.moderation.mutate({ target_type: "user", target_id: user.id, action: "revoke_verification", reason: "Administrative review" });
          }}>Revoke verification</Button>}
        </div>
      </div>
    </CardContent></Card>)}
    {admin.users.hasNextPage && <Button variant="outline" onClick={() => void admin.users.fetchNextPage()} disabled={admin.users.isFetchingNextPage}>Load more users</Button>}
  </section>;
}

function CommunityManager({ admin }: Readonly<{ admin: AdminState }>) {
  const [editingId, setEditingId] = useState<string | null>(null);
  if (!admin.isAdmin) {
    return <EmptyState title="Admin access required" message="Fixed communities are managed strictly by administrators." />;
  }
  const items = admin.communities.data?.items ?? [];
  function createFromForm(form: HTMLFormElement) {
    const data = new FormData(form);
    const name = data.get("name")?.toString().trim() ?? "";
    const slug = (data.get("slug")?.toString().trim() || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const type = data.get("type")?.toString();
    const visibility = data.get("visibility")?.toString();
    if (!name || !(type === "general" || type === "branch" || type === "batch" || type === "placements" || type === "startups" || type === "custom") || !(visibility === "verified_members" || visibility === "private")) {
      toast.error("Add a name and choose a valid community type and visibility.");
      return;
    }
    admin.createCommunityMutation.mutate({ name, slug, description: data.get("description")?.toString() ?? "", type, visibility });
    form.reset();
  }
  function updateFromForm(communityId: string, form: HTMLFormElement) {
    const data = new FormData(form);
    const name = data.get("name")?.toString().trim() ?? "";
    const slug = (data.get("slug")?.toString().trim() || name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const type = data.get("type")?.toString();
    const visibility = data.get("visibility")?.toString();
    if (!name || !(type === "general" || type === "branch" || type === "batch" || type === "placements" || type === "startups" || type === "custom") || !(visibility === "verified_members" || visibility === "private")) {
      toast.error("Add a valid name, type, and visibility.");
      return;
    }
    admin.updateCommunityMutation.mutate(
      { id: communityId, input: { name, slug, description: data.get("description")?.toString() ?? "", type, visibility } },
      { onSuccess: () => setEditingId(null) },
    );
  }
  if (admin.communities.isLoading) return <LoadingState label="Loading communities" />;
  if (admin.communities.isError) return <RetryState title="Couldn’t load communities" onRetry={() => void admin.communities.refetch()} />;
  return <section className="admin-section">
    <Card><CardHeader><h2>Create a fixed community</h2></CardHeader><CardContent>
      <form className="form-stack" onSubmit={(event) => { event.preventDefault(); createFromForm(event.currentTarget); }}>
        <div className="form-two-col"><label className="form-field"><span>Name</span><input className="field-control" name="name" required maxLength={120} /></label><label className="form-field"><span>Slug (optional)</span><input className="field-control" name="slug" maxLength={80} /></label></div>
        <label className="form-field"><span>Description</span><textarea className="field-control field-textarea" name="description" rows={3} maxLength={2000} /></label>
        <div className="form-two-col"><label className="form-field"><span>Type</span><select className="field-control" name="type"><option value="general">General</option><option value="branch">Branch</option><option value="batch">Batch</option><option value="placements">Placements</option><option value="startups">Startups</option><option value="custom">Custom</option></select></label><label className="form-field"><span>Visibility</span><select className="field-control" name="visibility"><option value="verified_members">Verified members (open join)</option><option value="private">Private</option></select></label></div>
        <Button type="submit" disabled={admin.createCommunityMutation.isPending}><Plus /> Create community</Button>
      </form>
    </CardContent></Card>
    <div className="feature-results-heading"><h2>Managed communities</h2><span>{items.length}</span></div>
    {items.length === 0 ? <EmptyState title="No communities" message="Create the first community above." /> : items.map((community) => (
      <Card key={community.id}><CardContent className="admin-item-card">
        {editingId === community.id ? (
          <form className="form-stack" style={{ width: "100%" }} onSubmit={(event) => { event.preventDefault(); updateFromForm(community.id, event.currentTarget); }}>
            <div className="form-two-col"><label className="form-field"><span>Name</span><input className="field-control" name="name" defaultValue={community.name} required maxLength={120} /></label><label className="form-field"><span>Slug</span><input className="field-control" name="slug" defaultValue={community.slug} maxLength={80} /></label></div>
            <label className="form-field"><span>Description</span><textarea className="field-control field-textarea" name="description" defaultValue={community.description} rows={2} maxLength={2000} /></label>
            <div className="form-two-col"><label className="form-field"><span>Type</span><select className="field-control" name="type" defaultValue={community.type}><option value="general">General</option><option value="branch">Branch</option><option value="batch">Batch</option><option value="placements">Placements</option><option value="startups">Startups</option><option value="custom">Custom</option></select></label><label className="form-field"><span>Visibility</span><select className="field-control" name="visibility" defaultValue={community.visibility}><option value="verified_members">Verified members (open join)</option><option value="private">Private</option></select></label></div>
            <div className="admin-action-buttons">
              <Button type="submit" disabled={admin.updateCommunityMutation.isPending}>Save changes</Button>
              <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <>
            <div><h3>{community.name} {community.is_archived && "(Archived)"}</h3><p>{community.type} · {community.visibility} · {community.member_count ?? 0} members</p><small>{community.description || "No description"}</small></div>
            <div className="admin-action-buttons">
              <Button type="button" variant="outline" onClick={() => setEditingId(community.id)}><Pencil size={15} /> Edit</Button>
              <Button
                type="button"
                variant="outline"
                disabled={admin.updateCommunityMutation.isPending}
                onClick={() => admin.updateCommunityMutation.mutate({ id: community.id, input: { is_archived: !community.is_archived } })}
              >
                {community.is_archived ? <><ArchiveRestore size={15} /> Restore</> : <><Archive size={15} /> Archive</>}
              </Button>
            </div>
          </>
        )}
      </CardContent></Card>
    ))}
  </section>;
}

function AuditViewer({ admin }: Readonly<{ admin: AdminState }>) {
  const items = admin.audit.data?.pages.flatMap((page) => page.items) ?? [];
  if (admin.audit.isLoading) return <LoadingState label="Loading audit log" />;
  if (admin.audit.isError) return <RetryState title="Couldn’t load audit log" onRetry={() => void admin.audit.refetch()} />;
  return <section className="admin-section">
    <div className="feature-results-heading"><h2>Audit log</h2><span>{items.length} loaded</span></div>
    {items.length === 0 ? <EmptyState title="No audit events" message="Administrative and moderation actions will appear here." /> : items.map((item) => <Card key={item.id}><CardContent className="audit-card"><div><strong>{item.action}</strong><span>{item.entity}{item.entity_id ? ` · ${item.entity_id}` : ""}</span></div><small>{new Date(item.created_at).toLocaleString()}</small><pre className="safe-json">{JSON.stringify(item.metadata, null, 2)}</pre></CardContent></Card>)}
    {admin.audit.hasNextPage && <Button variant="outline" onClick={() => void admin.audit.fetchNextPage()} disabled={admin.audit.isFetchingNextPage}>Load older events</Button>}
  </section>;
}
