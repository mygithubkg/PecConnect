"use client";

import { useEffect, useSyncExternalStore } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm, useWatch, type UseFormRegister } from "react-hook-form";
import { z } from "zod";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { LoadingState, RetryState } from "@/components/ui/states";
import { PecBrandLockup } from "@/components/brand/pec-brand";
import { AvatarPicker } from "@/components/ui/avatar-picker";
import {
  clearIntroduction,
  completeOnboarding,
  getMyProfile,
  getPrivacySettings,
  saveIntroduction,
  updateMyProfile,
  updatePrivacySettings,
} from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { ProfilePatchInput } from "@/lib/api/auth";

const yearField = z.number().int().min(1950).max(2100).optional();
const optionalUrl = z.string().max(500).refine((value) => value === "" || z.url().safeParse(value).success, "Enter a valid LinkedIn URL.");
const visibility = z.enum(["only_me", "verified_members", "public_to_verified"]);

const onboardingSchema = z.object({
  full_name: z.string().trim().min(1, "Enter your name.").max(120),
  avatar_url: z.string().min(1, "Choose an avatar to continue."),
  headline: z.string().max(180),
  member_type: z.enum(["student", "alumni"]),
  branch: z.string().trim().min(1, "Enter your branch.").max(100),
  degree: z.string().trim().min(1, "Enter your degree.").max(100),
  admission_year: yearField,
  graduation_year: yearField,
  current_year: z.number().int().min(1).max(8).optional(),
  current_company: z.string().max(160),
  current_role: z.string().max(160),
  industry: z.string().max(100),
  city: z.string().max(100),
  skills: z.string().max(1000),
  linkedin_url: optionalUrl,
  introduction: z.string().max(2000),
  share_introduction: z.boolean(),
  email_visibility: visibility,
  phone_visibility: visibility,
  linkedin_url_visibility: visibility,
  company_visibility: visibility,
  roll_number_visibility: z.literal("only_me"),
  city_visibility: visibility,
  profile_discoverable: z.boolean(),
  open_to_mentoring: z.boolean(),
  open_to_referrals: z.boolean(),
  open_to_chat: z.boolean(),
  max_active_mentees: z.number().int().min(0).max(50),
  max_chat_requests_per_week: z.number().int().min(0).max(50),
  email_notifications: z.boolean(),
  push_notifications: z.boolean(),
}).superRefine((value, context) => {
  if (value.member_type === "alumni" && !value.graduation_year) {
    context.addIssue({ code: "custom", path: ["graduation_year"], message: "Add your graduation year." });
  }
  if (value.member_type === "student" && !value.current_year) {
    context.addIssue({ code: "custom", path: ["current_year"], message: "Add your current year of study." });
  }
  if (value.graduation_year && value.admission_year && value.graduation_year < value.admission_year) {
    context.addIssue({ code: "custom", path: ["graduation_year"], message: "Graduation year must follow admission year." });
  }
});

type OnboardingValues = z.infer<typeof onboardingSchema>;
type WizardStep = 0 | 1 | 2 | 3;

const onboardingStepKey = "pec-connect:onboarding-step";
const onboardingStepEvent = "pec-connect:onboarding-step-change";

function getStoredStep(): WizardStep | null {
  if (typeof window === "undefined") return null;
  const parsed = Number(window.localStorage.getItem(onboardingStepKey));
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 3 ? parsed as WizardStep : null;
}

function subscribeToStep(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(onboardingStepEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(onboardingStepEvent, callback);
  };
}

function saveStoredStep(step: WizardStep | null) {
  if (step === null) window.localStorage.removeItem(onboardingStepKey);
  else window.localStorage.setItem(onboardingStepKey, String(step));
  window.dispatchEvent(new Event(onboardingStepEvent));
}

const stepFields: (keyof OnboardingValues)[][] = [
  ["full_name", "avatar_url", "headline"],
  ["member_type", "branch", "degree", "admission_year", "graduation_year", "current_year"],
  ["current_company", "current_role", "industry", "city", "skills", "linkedin_url"],
  ["introduction", "share_introduction", "email_visibility", "phone_visibility", "linkedin_url_visibility",
    "company_visibility", "roll_number_visibility", "city_visibility", "profile_discoverable",
    "open_to_mentoring", "open_to_referrals", "open_to_chat", "max_active_mentees",
    "max_chat_requests_per_week", "email_notifications", "push_notifications"],
];

const defaultValues: OnboardingValues = {
  full_name: "",
  avatar_url: "",
  headline: "",
  member_type: "student",
  branch: "",
  degree: "",
  admission_year: undefined,
  graduation_year: undefined,
  current_year: undefined,
  current_company: "",
  current_role: "",
  industry: "",
  city: "",
  skills: "",
  linkedin_url: "",
  introduction: "",
  share_introduction: true,
  email_visibility: "only_me",
  phone_visibility: "only_me",
  linkedin_url_visibility: "verified_members",
  company_visibility: "verified_members",
  roll_number_visibility: "only_me",
  city_visibility: "verified_members",
  profile_discoverable: true,
  open_to_mentoring: false,
  open_to_referrals: false,
  open_to_chat: false,
  max_active_mentees: 3,
  max_chat_requests_per_week: 5,
  email_notifications: true,
  push_notifications: true,
};

const steps = [
  { title: "The basics", description: "How the PEC community will recognize you." },
  { title: "Your PEC story", description: "Your student or alumni details." },
  { title: "What you do", description: "Professional details you choose to share." },
  { title: "Say hello", description: "Your introduction and privacy defaults." },
];

function FieldError({ children }: Readonly<{ children?: string }>) {
  return children ? <small className="field-error" role="alert">{children}</small> : null;
}

function Field({
  label,
  error,
  children,
}: Readonly<{ label: string; error?: string; children: React.ReactNode }>) {
  return <label className="form-field"><span>{label}</span>{children}<FieldError>{error}</FieldError></label>;
}

function ToggleField({
  label,
  description,
  ...props
}: Readonly<{
  label: string;
  description: string;
  name: keyof OnboardingValues;
  register: UseFormRegister<OnboardingValues>;
}>) {
  return (
    <label className="toggle-choice">
      <span><strong>{label}</strong><small>{description}</small></span>
      <input type="checkbox" {...props.register(props.name)} />
    </label>
  );
}

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ["me", "profile"], queryFn: getMyProfile });
  const privacy = useQuery({ queryKey: ["me", "privacy"], queryFn: getPrivacySettings });
  const storedStep = useSyncExternalStore(subscribeToStep, getStoredStep, () => null);
  const form = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    mode: "onTouched",
    defaultValues,
  });
  const updateProfile = useMutation({ mutationFn: updateMyProfile });
  const savePrivacy = useMutation({ mutationFn: updatePrivacySettings });
  const complete = useMutation({ mutationFn: completeOnboarding });
  const isSaving = updateProfile.isPending || savePrivacy.isPending || complete.isPending;

  useEffect(() => {
    if (!profile.data || !privacy.data) return;
    form.reset({
      ...defaultValues,
      full_name: profile.data.full_name ?? "",
      avatar_url: profile.data.avatar_url ?? "",
      headline: profile.data.headline ?? "",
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
      introduction: profile.data.bio ?? "",
      share_introduction: Boolean(profile.data.bio),
      email_visibility: privacy.data.email_visibility,
      phone_visibility: privacy.data.phone_visibility,
      linkedin_url_visibility: privacy.data.linkedin_url_visibility,
      company_visibility: privacy.data.company_visibility,
      roll_number_visibility: "only_me",
      city_visibility: privacy.data.city_visibility,
      profile_discoverable: privacy.data.profile_discoverable,
      open_to_mentoring: privacy.data.open_to_mentoring,
      open_to_referrals: privacy.data.open_to_referrals,
      open_to_chat: privacy.data.open_to_chat,
      max_active_mentees: privacy.data.max_active_mentees,
      max_chat_requests_per_week: privacy.data.max_chat_requests_per_week,
      email_notifications: privacy.data.email_notifications,
      push_notifications: privacy.data.push_notifications,
    });
  }, [form, privacy.data, profile.data]);

  useEffect(() => {
    if (!form.formState.isDirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [form.formState.isDirty]);

  const inferredStep: WizardStep = !profile.data?.full_name
    ? 0
    : !profile.data.branch || !profile.data.degree
      ? 1
      : !profile.data.bio
        ? 2
        : 3;
  const step = storedStep ?? inferredStep;
  const values = useWatch({ control: form.control });
  const currentStep = steps[step];

  async function saveStep(stepToSave: WizardStep) {
    const data = form.getValues();
    if (stepToSave === 0) {
      const updated = await updateProfile.mutateAsync({
        full_name: data.full_name.trim(),
        avatar_url: data.avatar_url || null,
        headline: data.headline.trim() || null,
      });
      queryClient.setQueryData(["me", "profile"], updated);
    }
    if (stepToSave === 1) {
      const body: ProfilePatchInput = {
        member_type: data.member_type,
        branch: data.branch.trim(),
        degree: data.degree.trim(),
        admission_year: data.admission_year ?? null,
        graduation_year: data.member_type === "alumni" ? data.graduation_year ?? null : null,
        current_year: data.member_type === "student" ? data.current_year ?? null : null,
      };
      const updated = await updateProfile.mutateAsync(body);
      queryClient.setQueryData(["me", "profile"], updated);
    }
    if (stepToSave === 2) {
      const body: ProfilePatchInput = {
        current_company: data.current_company.trim() || null,
        current_role: data.current_role.trim() || null,
        industry: data.industry.trim() || null,
        city: data.city.trim() || null,
        skills: data.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
        linkedin_url: data.linkedin_url.trim() || null,
      };
      const updated = await updateProfile.mutateAsync(body);
      queryClient.setQueryData(["me", "profile"], updated);
    }
    if (stepToSave === 3) {
      if (data.share_introduction) await saveIntroduction(data.introduction.trim());
      else await clearIntroduction();
      const updatedPrivacy = await savePrivacy.mutateAsync({
        email_visibility: data.email_visibility,
        phone_visibility: data.phone_visibility,
        linkedin_url_visibility: data.linkedin_url_visibility,
        company_visibility: data.company_visibility,
        roll_number_visibility: "only_me",
        city_visibility: data.city_visibility,
        profile_discoverable: data.profile_discoverable,
        open_to_mentoring: data.open_to_mentoring,
        open_to_referrals: data.open_to_referrals,
        open_to_chat: data.open_to_chat,
        max_active_mentees: data.max_active_mentees,
        max_chat_requests_per_week: data.max_chat_requests_per_week,
        email_notifications: data.email_notifications,
        push_notifications: data.push_notifications,
      });
      queryClient.setQueryData(["me", "privacy"], updatedPrivacy);
      const completed = await complete.mutateAsync();
      if (!completed.onboarding_completed) throw new Error("Onboarding could not be completed.");
      saveStoredStep(null);
      await queryClient.invalidateQueries({ queryKey: ["me", "profile"] });
      toast.success("Your PEC Connect profile is ready.");
      router.replace("/home");
    }
  }

  async function onContinue() {
    const valid = await form.trigger(stepFields[step]);
    if (!valid) return;
    try {
      await saveStep(step);
      if (step < 3) {
        const nextStep = (step + 1) as WizardStep;
        saveStoredStep(nextStep);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "We couldn’t save this step. Your previous progress is safe.");
    }
  }

  if (profile.isLoading || privacy.isLoading || !profile.data || !privacy.data) return <LoadingState label="Loading your onboarding progress" />;
  if (profile.isError || privacy.isError) {
    return <RetryState title="We couldn’t load your profile" onRetry={() => {
      void profile.refetch();
      void privacy.refetch();
    }} />;
  }

  return (
    <main className="gate-page onboarding-page">
      <header className="gate-brand">
        <PecBrandLockup />
      </header>
      <Card className="gate-card onboarding-card">
        <CardHeader>
          <div className="wizard-progress" aria-label={`Step ${step + 1} of ${steps.length}`}>
            {steps.map((item, index) => (
              <span key={item.title} className={index <= step ? "wizard-progress-active" : ""} />
            ))}
          </div>
          <div className="wizard-step-label">Step {step + 1} of {steps.length}</div>
          <h1 className="page-heading">{currentStep.title}</h1>
          <p className="page-subheading">{currentStep.description}</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={(event) => { event.preventDefault(); void onContinue(); }} className="onboarding-form">
            {step === 0 && (
              <div className="form-stack">
                <Field label="Full name" error={form.formState.errors.full_name?.message}>
                  <input className="field-control" autoComplete="name" {...form.register("full_name")} />
                </Field>
                <AvatarPicker
                  value={values.avatar_url}
                  onChange={(url) => form.setValue("avatar_url", url, { shouldDirty: true, shouldValidate: true })}
                  error={form.formState.errors.avatar_url?.message}
                />
                <Field label="Headline" error={form.formState.errors.headline?.message}>
                  <input className="field-control" placeholder="A short line about what you do" maxLength={180} {...form.register("headline")} />
                  <small className="form-help character-count">{values.headline?.length ?? 0}/180</small>
                </Field>
              </div>
            )}

            {step === 1 && (
              <div className="form-stack">
                <fieldset className="member-type-fieldset">
                  <legend>Which best describes you?</legend>
                  <label><input type="radio" value="student" {...form.register("member_type")} /><span>Current student</span></label>
                  <label><input type="radio" value="alumni" {...form.register("member_type")} /><span>Alumnus / alumna</span></label>
                </fieldset>
                <div className="form-two-col">
                  <Field label="Degree" error={form.formState.errors.degree?.message}>
                    <input className="field-control" placeholder="B.Tech" {...form.register("degree")} />
                  </Field>
                  <Field label="Branch" error={form.formState.errors.branch?.message}>
                    <input className="field-control" placeholder="Computer Science" {...form.register("branch")} />
                  </Field>
                </div>
                <div className="form-two-col">
                  <Field label="Admission year" error={form.formState.errors.admission_year?.message}>
                    <input className="field-control" type="number" min="1950" max="2100" {...form.register("admission_year", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })} />
                  </Field>
                  {values.member_type === "alumni" ? (
                    <Field label="Graduation year" error={form.formState.errors.graduation_year?.message}>
                      <input className="field-control" type="number" min="1950" max="2100" {...form.register("graduation_year", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })} />
                    </Field>
                  ) : (
                    <Field label="Current year of study" error={form.formState.errors.current_year?.message}>
                      <select className="field-control" {...form.register("current_year", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })}>
                        <option value="">Select year</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((year) => <option key={year} value={year}>Year {year}</option>)}
                      </select>
                    </Field>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="form-stack">
                <p className="form-help">These details are optional and can help the community find you. Job details are entered by you, not imported from your sign-in provider.</p>
                <div className="form-two-col">
                  <Field label="Company" error={form.formState.errors.current_company?.message}>
                    <input className="field-control" autoComplete="organization" {...form.register("current_company")} />
                  </Field>
                  <Field label="Role" error={form.formState.errors.current_role?.message}>
                    <input className="field-control" autoComplete="organization-title" {...form.register("current_role")} />
                  </Field>
                </div>
                <div className="form-two-col">
                  <Field label="Industry" error={form.formState.errors.industry?.message}>
                    <input className="field-control" {...form.register("industry")} />
                  </Field>
                  <Field label="City" error={form.formState.errors.city?.message}>
                    <input className="field-control" autoComplete="address-level2" {...form.register("city")} />
                  </Field>
                </div>
                <Field label="Skills" error={form.formState.errors.skills?.message}>
                  <input className="field-control" placeholder="Comma-separated, e.g. product design, Python" {...form.register("skills")} />
                </Field>
                <Field label="LinkedIn profile" error={form.formState.errors.linkedin_url?.message}>
                  <input className="field-control" type="url" placeholder="https://www.linkedin.com/in/…" {...form.register("linkedin_url")} />
                </Field>
              </div>
            )}

            {step === 3 && (
              <div className="form-stack">
                <Field label="Introduce yourself" error={form.formState.errors.introduction?.message}>
                  <textarea className="field-control field-textarea" rows={5} maxLength={2000} placeholder="What are you working on? What would you like to learn or share?" {...form.register("introduction")} />
                  <small className="form-help character-count">{values.introduction?.length ?? 0}/2000</small>
                </Field>
                <ToggleField label="Share my introduction with the community" description="Your introduction appears in the member introductions feed." name="share_introduction" register={form.register} />
                <div className="privacy-section">
                  <span className="eyebrow">Privacy defaults</span>
                  <ToggleField label="Show my profile in the directory" description="You can change this any time in Settings." name="profile_discoverable" register={form.register} />
                  <ToggleField label="Open to mentoring" description="Let members know you may be available to mentor." name="open_to_mentoring" register={form.register} />
                  <ToggleField label="Open to referrals" description="Let members know you may be able to refer them." name="open_to_referrals" register={form.register} />
                  <ToggleField label="Open to chat" description="Show that you’re open to a conversation." name="open_to_chat" register={form.register} />
                  <label className="form-field">
                    <span>Who can see your company?</span>
                    <select className="field-control" {...form.register("company_visibility")}>
                      <option value="only_me">Only me</option>
                      <option value="verified_members">Verified PEC members</option>
                      <option value="public_to_verified">Visible to verified members</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Who can see your email?</span>
                    <select className="field-control" {...form.register("email_visibility")}>
                      <option value="only_me">Only me</option>
                      <option value="verified_members">Verified PEC members</option>
                      <option value="public_to_verified">Visible to verified members</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Who can see your phone number?</span>
                    <select className="field-control" {...form.register("phone_visibility")}>
                      <option value="only_me">Only me</option>
                      <option value="verified_members">Verified PEC members</option>
                      <option value="public_to_verified">Visible to verified members</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Who can see your LinkedIn link?</span>
                    <select className="field-control" {...form.register("linkedin_url_visibility")}>
                      <option value="only_me">Only me</option>
                      <option value="verified_members">Verified PEC members</option>
                      <option value="public_to_verified">Visible to verified members</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Who can see your city?</span>
                    <select className="field-control" {...form.register("city_visibility")}>
                      <option value="only_me">Only me</option>
                      <option value="verified_members">Verified PEC members</option>
                      <option value="public_to_verified">Visible to verified members</option>
                    </select>
                  </label>
                  <small className="form-help">Email, phone, and roll number start private. Roll number is always private.</small>
                  <label className="form-field">
                    <span>Maximum active mentees</span>
                    <input className="field-control" type="number" min="0" max="50" {...form.register("max_active_mentees", { setValueAs: (value: string) => value === "" ? 0 : Number(value) })} />
                  </label>
                  <label className="form-field">
                    <span>Maximum chat requests per week</span>
                    <input className="field-control" type="number" min="0" max="50" {...form.register("max_chat_requests_per_week", { setValueAs: (value: string) => value === "" ? 0 : Number(value) })} />
                  </label>
                  <ToggleField label="Email notifications" description="Receive important PEC Connect updates by email." name="email_notifications" register={form.register} />
                  <ToggleField label="Push notifications" description="Allow browser notifications when supported." name="push_notifications" register={form.register} />
                </div>
              </div>
            )}

            <div className="wizard-actions">
              {step > 0 && (
                <Button type="button" variant="ghost" onClick={() => {
                  const previous = (step - 1) as WizardStep;
                  saveStoredStep(previous);
                }}>
                  <ArrowLeft /> Back
                </Button>
              )}
              <Button type="submit" size="lg" className="wizard-continue" disabled={isSaving}>
                {isSaving ? "Saving…" : step === 3 ? <><Check /> Finish setup</> : <>Save and continue <ArrowRight /></>}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <p className="gate-footnote">Your progress is saved as you continue. You can update these details later in Settings.</p>
    </main>
  );
}
