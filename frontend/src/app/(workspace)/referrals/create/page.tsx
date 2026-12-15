"use client";

import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ApiError } from "@/lib/api/client";
import { createReferral } from "@/lib/api/workspace";

const referralFormSchema = z.object({
  company: z.string().trim().min(1, "Enter a company name.").max(160),
  role_title: z.string().trim().min(1, "Enter a role title.").max(160),
  location: z.string().max(120),
  work_mode: z.string().max(40),
  job_type: z.enum(["full_time", "internship"]),
  description: z.string().trim().min(1, "Add a description.").max(10000),
  eligibility: z.string().max(2000),
  apply_method: z.enum(["in_platform", "external_link", "email"]),
  external_url: z.string().max(1000).refine((value) => !value || z.url().safeParse(value).success, "Enter a valid application URL."),
  deadline: z.string(),
  slots_available: z.number().int().min(0).max(10000).optional(),
}).superRefine((value, context) => {
  if (value.apply_method === "external_link" && !value.external_url) {
    context.addIssue({ code: "custom", path: ["external_url"], message: "Add the external application URL." });
  }
});
type ReferralFormValues = z.infer<typeof referralFormSchema>;

export default function CreateReferralPage() {
  const router = useRouter();
  const form = useForm<ReferralFormValues>({
    resolver: zodResolver(referralFormSchema),
    defaultValues: {
      company: "", role_title: "", location: "", work_mode: "", job_type: "full_time",
      description: "", eligibility: "", apply_method: "in_platform", external_url: "",
      deadline: "", slots_available: undefined,
    },
  });
  const applyMethod = useWatch({ control: form.control, name: "apply_method" });
  const create = useMutation({
    mutationFn: (values: ReferralFormValues) => createReferral({
      company: values.company.trim(),
      role_title: values.role_title.trim(),
      location: values.location.trim() || null,
      work_mode: values.work_mode.trim() || null,
      job_type: values.job_type,
      description: values.description.trim(),
      eligibility: values.eligibility.split("\n").map((line) => line.trim()).filter(Boolean).length
        ? { requirements: values.eligibility.split("\n").map((line) => line.trim()).filter(Boolean) }
        : {},
      apply_method: values.apply_method,
      external_url: values.apply_method === "external_link" ? values.external_url.trim() : null,
      deadline: values.deadline || null,
      slots_available: values.slots_available ?? null,
    }),
    onSuccess: (referral) => {
      toast.success("Your opportunity was posted.");
      router.push(`/referrals/${referral.id}`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not post this opportunity."),
  });

  const errors = form.formState.errors;
  return (
    <div className="feature-page">
      <Button variant="ghost" className="back-link" onClick={() => router.back()}><ArrowLeft /> Back</Button>
      <header className="feature-heading"><div><span className="eyebrow">Help PEC members grow</span><h1>Post a referral or job</h1><p>Share a clear, accurate opportunity with the verified PEC network.</p></div></header>
      <Card><CardHeader><h2>Opportunity details</h2><p>Posts are visible to verified PEC Connect members.</p></CardHeader><CardContent className="settings-card-content">
        <form className="form-stack" onSubmit={form.handleSubmit((values) => create.mutate(values))}>
          <div className="form-two-col">
            <label className="form-field"><span>Company</span><input className="field-control" {...form.register("company")} />{errors.company?.message && <small className="field-error">{errors.company.message}</small>}</label>
            <label className="form-field"><span>Role title</span><input className="field-control" {...form.register("role_title")} />{errors.role_title?.message && <small className="field-error">{errors.role_title.message}</small>}</label>
          </div>
          <div className="form-two-col">
            <label className="form-field"><span>Role type</span><select className="field-control" {...form.register("job_type")}><option value="full_time">Full-time</option><option value="internship">Internship</option></select></label>
            <label className="form-field"><span>Work mode</span><select className="field-control" {...form.register("work_mode")}><option value="">Not specified</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label>
          </div>
          <div className="form-two-col">
            <label className="form-field"><span>Location</span><input className="field-control" placeholder="City, country or remote" {...form.register("location")} /></label>
            <label className="form-field"><span>Application deadline</span><input className="field-control" type="date" {...form.register("deadline")} /></label>
          </div>
          <label className="form-field"><span>Description</span><textarea className="field-control field-textarea" rows={7} maxLength={10000} {...form.register("description")} />{errors.description?.message && <small className="field-error">{errors.description.message}</small>}</label>
          <label className="form-field"><span>Eligibility or requirements (one per line)</span><textarea className="field-control field-textarea" rows={3} maxLength={2000} {...form.register("eligibility")} /></label>
          <label className="form-field"><span>Available referral slots</span><input className="field-control" type="number" min="0" max="10000" {...form.register("slots_available", { setValueAs: (value: string) => value === "" ? undefined : Number(value) })} /></label>
          <label className="form-field"><span>How should members apply?</span><select className="field-control" {...form.register("apply_method")}><option value="in_platform">Apply in PEC Connect</option><option value="external_link">External application link</option><option value="email">Email the referrer</option></select></label>
          {applyMethod === "external_link" && <label className="form-field"><span>Application URL</span><input className="field-control" type="url" maxLength={1000} {...form.register("external_url")} />{errors.external_url?.message && <small className="field-error">{errors.external_url.message}</small>}</label>}
          <small className="form-help">Only alumni can post opportunities. The backend doesn’t currently support closing a post or managing your own posts.</small>
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Posting opportunity…" : "Post opportunity"}</Button>
        </form>
      </CardContent></Card>
    </div>
  );
}
