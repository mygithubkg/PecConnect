"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AvatarPicker } from "@/components/ui/avatar-picker";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { ApiError } from "@/lib/api/client";
import {
  deleteMyAccount,
  exportMyData,
  getMyConsents,
  getMyProfile,
  getPrivacySettings,
  updateMyProfile,
  updatePrivacySettings,
} from "@/lib/api/auth";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser";
import { listBlocks, unblockUser } from "@/lib/api/workspace";

const yearField = z.number().int().min(1950).max(2100).optional();
const profileFormSchema = z.object({
  full_name: z.string().trim().min(1, "Enter your name.").max(120),
  avatar_url: z.string().max(500),
  headline: z.string().max(180),
  bio: z.string().max(2000),
  member_type: z.enum(["student", "alumni"]),
  branch: z.string().max(100),
  degree: z.string().max(100),
  admission_year: yearField,
  graduation_year: yearField,
  current_year: z.number().int().min(1).max(8).optional(),
  current_company: z.string().max(160),
  current_role: z.string().max(160),
  industry: z.string().max(100),
  city: z.string().max(100),
  skills: z.string().max(1000),
  linkedin_url: z.string().max(500).refine((value) => !value || z.url().safeParse(value).success, "Enter a valid LinkedIn URL."),
});
type ProfileFormValues = z.infer<typeof profileFormSchema>;

const visibility = z.enum(["only_me", "verified_members", "public_to_verified"]);
const privacyFormSchema = z.object({
  email_visibility: visibility,
  phone_visibility: visibility,
  linkedin_url_visibility: visibility,
  company_visibility: visibility,
  city_visibility: visibility,
  profile_discoverable: z.boolean(),
  open_to_mentoring: z.boolean(),
  open_to_referrals: z.boolean(),
  open_to_chat: z.boolean(),
  allow_direct_messages: z.boolean(),
  max_active_mentees: z.number().int().min(0).max(50),
  max_chat_requests_per_week: z.number().int().min(0).max(50),
  email_notifications: z.boolean(),
  push_notifications: z.boolean(),
});
type PrivacyFormValues = z.infer<typeof privacyFormSchema>;

const privacyDefaults: PrivacyFormValues = {
  email_visibility: "only_me",
  phone_visibility: "only_me",
  linkedin_url_visibility: "verified_members",
  company_visibility: "verified_members",
  city_visibility: "verified_members",
  profile_discoverable: true,
  open_to_mentoring: false,
  open_to_referrals: false,
  open_to_chat: false,
  allow_direct_messages: true,
  max_active_mentees: 3,
  max_chat_requests_per_week: 5,
  email_notifications: true,
  push_notifications: true,
};

function FieldError({ children }: Readonly<{ children?: string }>) {
  return children ? <small className="field-error" role="alert">{children}</small> : null;
}

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const privacy = useQuery({ queryKey: ["me", "privacy"], queryFn: getPrivacySettings });
  const consents = useQuery({ queryKey: ["me", "consents"], queryFn: getMyConsents });
  const blocks = useQuery({ queryKey: ["blocks"], queryFn: listBlocks });
  const unblock = useMutation({
    mutationFn: (userId: string) => unblockUser(userId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blocks"] }),
        queryClient.invalidateQueries({ queryKey: ["dms"] }),
      ]);
      toast.success("Member unblocked.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not unblock member."),
  });
  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      full_name: "", avatar_url: "", headline: "", bio: "", member_type: "student", branch: "", degree: "",
      admission_year: undefined, graduation_year: undefined, current_year: undefined,
      current_company: "", current_role: "", industry: "", city: "", skills: "", linkedin_url: "",
    },
  });
  const privacyForm = useForm<PrivacyFormValues>({ resolver: zodResolver(privacyFormSchema), defaultValues: privacyDefaults });
  const bio = useWatch({ control: profileForm.control, name: "bio" });
  const avatarUrl = useWatch({ control: profileForm.control, name: "avatar_url" });
  const memberType = useWatch({ control: profileForm.control, name: "member_type" });
  const saveProfile = useMutation({
    mutationFn: (values: ProfileFormValues) => updateMyProfile({
      full_name: values.full_name.trim(),
      avatar_url: values.avatar_url.trim() || null,
      headline: values.headline.trim() || null,
      bio: values.bio.trim() || null,
      member_type: values.member_type,
      branch: values.branch.trim() || null,
      degree: values.degree.trim() || null,
      admission_year: values.admission_year ?? null,
      graduation_year: values.member_type === "alumni" ? values.graduation_year ?? null : null,
      current_year: values.member_type === "student" ? values.current_year ?? null : null,
      current_company: values.current_company.trim() || null,
      current_role: values.current_role.trim() || null,
      industry: values.industry.trim() || null,
      city: values.city.trim() || null,
      skills: values.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
      linkedin_url: values.linkedin_url.trim() || null,
    }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["me", "profile"], updated);
      toast.success("Profile updated.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not update your profile."),
  });
  const savePrivacy = useMutation({
    mutationFn: (values: PrivacyFormValues) => updatePrivacySettings({
      ...values,
      roll_number_visibility: "only_me",
    }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["me", "privacy"], updated);
      toast.success("Privacy and notification settings saved.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save your settings."),
  });
  const exportData = useMutation({
    mutationFn: async () => {
      const contents = JSON.stringify(await exportMyData(), null, 2);
      if (!contents) throw new ApiError("The data export was empty.", 502, "EMPTY_EXPORT");
      return contents;
    },
    onSuccess: (contents) => {
      const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "pec-connect-data-export.json";
      link.click();
      URL.revokeObjectURL(url);
      toast.success("Your data export has downloaded.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not export your data."),
  });
  const deleteAccount = useMutation({
    mutationFn: deleteMyAccount,
    onSuccess: async () => {
      const { error } = await createBrowserSupabaseClient().auth.signOut();
      if (error) toast.error("Your account is deleted, but this browser session could not be cleared. Sign in again to continue.");
      await queryClient.clear();
      router.replace("/login");
      router.refresh();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not delete your account."),
  });

  useEffect(() => {
    if (!profile.data) return;
    profileForm.reset({
      full_name: profile.data.full_name ?? "",
      avatar_url: profile.data.avatar_url ?? "",
      headline: profile.data.headline ?? "",
      bio: profile.data.bio ?? "",
      member_type: profile.data.member_type ?? "student",
      branch: profile.data.branch ?? "",
      degree: profile.data.degree ?? "",
      admission_year: profile.data.admission_year ?? undefined,
      graduation_year: profile.data.graduation_year ?? undefined,
      current_year: profile.data.current_year ?? undefined,
      current_company: profile.data.current_company ?? "",
      current_role: profile.data.current_role ?? "",
      industry: profile.data.industry ?? "",
      city: profile.data.city ?? "",
      skills: profile.data.skills.join(", "),
      linkedin_url: profile.data.linkedin_url ?? "",
    });
  }, [profile.data, profileForm]);
  useEffect(() => {
    if (!privacy.data) return;
    privacyForm.reset({
      email_visibility: privacy.data.email_visibility,
      phone_visibility: privacy.data.phone_visibility,
      linkedin_url_visibility: privacy.data.linkedin_url_visibility,
      company_visibility: privacy.data.company_visibility,
      city_visibility: privacy.data.city_visibility,
      profile_discoverable: privacy.data.profile_discoverable,
      open_to_mentoring: privacy.data.open_to_mentoring,
      open_to_referrals: privacy.data.open_to_referrals,
      open_to_chat: privacy.data.open_to_chat,
      allow_direct_messages: privacy.data.allow_direct_messages ?? true,
      max_active_mentees: privacy.data.max_active_mentees,
      max_chat_requests_per_week: privacy.data.max_chat_requests_per_week,
      email_notifications: privacy.data.email_notifications,
      push_notifications: privacy.data.push_notifications,
    });
  }, [privacy.data, privacyForm]);

  if (profile.isLoading || privacy.isLoading || consents.isLoading) return <LoadingState label="Loading account settings" />;
  if (profile.isError || privacy.isError || consents.isError) return <RetryState title="We couldn’t load settings" onRetry={() => {
    void profile.refetch();
    void privacy.refetch();
    void consents.refetch();
  }} />;

  const profileErrors = profileForm.formState.errors;

  return (
    <div className="feature-page settings-page">
      <header className="feature-heading"><div><span className="eyebrow">Your account</span><h1>Settings</h1><p>Manage your profile, privacy, notifications, and account data.</p></div><span className="feature-heading-icon"><ShieldCheck /></span></header>

      <Card><CardHeader><h2>Profile</h2><p>Your name and PEC details help members recognize you. Job details are entered by you.</p></CardHeader><CardContent className="settings-card-content">
        <form className="form-stack" onSubmit={profileForm.handleSubmit((values) => saveProfile.mutate(values))}>
          <AvatarPicker
            value={avatarUrl}
            onChange={(url) => profileForm.setValue("avatar_url", url, { shouldDirty: true })}
            helperText="Choose one of the preset avatars for your profile."
          />
          <div className="form-two-col">
            <label className="form-field"><span>Full name</span><input className="field-control" {...profileForm.register("full_name")} /><FieldError>{profileErrors.full_name?.message}</FieldError></label>
            <label className="form-field"><span>Headline</span><input className="field-control" maxLength={180} {...profileForm.register("headline")} /></label>
          </div>
          <label className="form-field"><span>Bio</span><textarea className="field-control field-textarea" rows={5} maxLength={2000} {...profileForm.register("bio")} /><small className="form-help character-count">{bio.length}/2000</small><FieldError>{profileErrors.bio?.message}</FieldError></label>
          <div className="form-two-col">
            <label className="form-field"><span>Member type</span><select className="field-control" {...profileForm.register("member_type")}><option value="student">Student</option><option value="alumni">Alumni</option></select></label>
            <label className="form-field"><span>Degree</span><input className="field-control" {...profileForm.register("degree")} /></label>
            <label className="form-field"><span>Branch</span><input className="field-control" {...profileForm.register("branch")} /></label>
            <label className="form-field"><span>Admission year</span><input className="field-control" type="number" min="1950" max="2100" {...profileForm.register("admission_year", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })} /></label>
            {memberType === "alumni" ? (
              <label className="form-field"><span>Graduation year</span><input className="field-control" type="number" min="1950" max="2100" {...profileForm.register("graduation_year", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })} /></label>
            ) : (
              <label className="form-field"><span>Current year of study</span><select className="field-control" {...profileForm.register("current_year", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })}><option value="">Select</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((year) => <option key={year} value={year}>Year {year}</option>)}</select></label>
            )}
          </div>
          <div className="form-two-col">
            <label className="form-field"><span>Company</span><input className="field-control" {...profileForm.register("current_company")} /></label>
            <label className="form-field"><span>Role</span><input className="field-control" {...profileForm.register("current_role")} /></label>
            <label className="form-field"><span>Industry</span><input className="field-control" {...profileForm.register("industry")} /></label>
            <label className="form-field"><span>City</span><input className="field-control" {...profileForm.register("city")} /></label>
          </div>
          <label className="form-field"><span>Skills</span><input className="field-control" placeholder="Comma-separated" {...profileForm.register("skills")} /></label>
          <label className="form-field"><span>LinkedIn profile</span><input className="field-control" type="url" {...profileForm.register("linkedin_url")} /><FieldError>{profileErrors.linkedin_url?.message}</FieldError></label>
          <Button type="submit" disabled={saveProfile.isPending}>{saveProfile.isPending ? "Saving profile…" : "Save profile"}</Button>
        </form>
      </CardContent></Card>

      <Card><CardHeader><h2>Privacy and notifications</h2><p>Only fields permitted by your privacy choices are shown on member profiles.</p></CardHeader><CardContent className="settings-card-content">
        <form className="form-stack" onSubmit={privacyForm.handleSubmit((values) => savePrivacy.mutate(values))}>
          <div className="privacy-select-grid">
            {([
              ["email_visibility", "Email"],
              ["phone_visibility", "Phone number"],
              ["linkedin_url_visibility", "LinkedIn profile"],
              ["company_visibility", "Company"],
              ["city_visibility", "City"],
            ] as const).map(([field, label]) => (
              <label className="form-field" key={field}><span>{label} visibility</span><select className="field-control" {...privacyForm.register(field)}><option value="only_me">Only me</option><option value="verified_members">Verified PEC members</option><option value="public_to_verified">Visible to verified members</option></select></label>
            ))}
          </div>
          <small className="form-help">Roll number is always private and cannot be changed here.</small>
          <label className="toggle-choice"><span><strong>Discoverable in directory</strong><small>Allow verified members to find your profile.</small></span><input type="checkbox" {...privacyForm.register("profile_discoverable")} /></label>
          <label className="toggle-choice"><span><strong>Open to mentoring</strong><small>Let members know you may be available to mentor.</small></span><input type="checkbox" {...privacyForm.register("open_to_mentoring")} /></label>
          <label className="toggle-choice"><span><strong>Open to referrals</strong><small>Let members know you may be able to refer them.</small></span><input type="checkbox" {...privacyForm.register("open_to_referrals")} /></label>
          <label className="toggle-choice"><span><strong>Open to chat</strong><small>Show that you are open to a conversation.</small></span><input type="checkbox" {...privacyForm.register("open_to_chat")} /></label>
          <label className="toggle-choice"><span><strong>Allow personal direct messages</strong><small>Let verified PEC members send you 1-on-1 messages inside Communities.</small></span><input type="checkbox" {...privacyForm.register("allow_direct_messages")} /></label>
          <div className="form-two-col">
            <label className="form-field"><span>Maximum active mentees</span><input className="field-control" type="number" min="0" max="50" {...privacyForm.register("max_active_mentees", { setValueAs: (value: string) => value === "" ? 0 : Number(value) })} /></label>
            <label className="form-field"><span>Maximum chat requests per week</span><input className="field-control" type="number" min="0" max="50" {...privacyForm.register("max_chat_requests_per_week", { setValueAs: (value: string) => value === "" ? 0 : Number(value) })} /></label>
          </div>
          <label className="toggle-choice"><span><strong>Email notifications</strong><small>Receive important updates by email.</small></span><input type="checkbox" {...privacyForm.register("email_notifications")} /></label>
          <label className="toggle-choice"><span><strong>Push notifications</strong><small>Allow browser notifications when supported.</small></span><input type="checkbox" {...privacyForm.register("push_notifications")} /></label>
          <Button type="submit" disabled={savePrivacy.isPending}>{savePrivacy.isPending ? "Saving…" : "Save privacy settings"}</Button>
        </form>
      </CardContent></Card>

      <Card><CardHeader><h2>Consent history</h2><p>Terms and privacy versions you have accepted.</p></CardHeader><CardContent className="settings-card-content">
        {(consents.data?.items ?? []).length === 0 ? <EmptyState title="No accepted consents found" message="You may need to accept the current terms when you return to your account." /> : (
          <div className="consent-history">
            {consents.data?.items.map((item) => <div key={`${item.document_type}-${item.version}`}><span>{item.document_type === "terms" ? "Terms of use" : "Privacy notice"} · v{item.version}</span><small>{item.accepted_at ? new Date(item.accepted_at).toLocaleDateString() : "Accepted"}</small></div>)}
          </div>
        )}
      </CardContent></Card>

      <Card><CardHeader><h2>Blocked members</h2><p>Members you blocked from sending you personal messages.</p></CardHeader><CardContent className="settings-card-content">
        {(blocks.data?.items ?? []).length === 0 ? (
          <EmptyState title="No blocked members" message="Anyone you block in Communities direct messaging will appear here." />
        ) : (
          <div className="consent-history">
            {blocks.data?.items.map((item) => (
              <div key={item.user_id}>
                <span>{item.profile.full_name || "PEC member"}</span>
                <Button type="button" size="sm" variant="outline" disabled={unblock.isPending} onClick={() => unblock.mutate(item.user_id)}>
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent></Card>

      <Card><CardHeader><h2>Account data</h2><p>Export a copy of your account data or permanently delete your account.</p></CardHeader><CardContent className="settings-card-content">
        <Button type="button" variant="outline" onClick={() => exportData.mutate()} disabled={exportData.isPending}><Download />{exportData.isPending ? "Preparing export…" : "Export my data"}</Button>
        <section className="delete-account-section">
          <h3><Trash2 size={17} /> Delete account</h3>
          <p>This permanently removes your PEC Connect account and associated profile data. This action cannot be undone.</p>
          <label className="form-field"><span>Type DELETE to confirm</span><input className="field-control" value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} autoComplete="off" /></label>
          <Button type="button" variant="destructive" disabled={deleteConfirmation !== "DELETE" || deleteAccount.isPending} onClick={() => deleteAccount.mutate()}>{deleteAccount.isPending ? "Deleting account…" : "Permanently delete account"}</Button>
        </section>
      </CardContent></Card>
    </div>
  );
}
