"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Flag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api/client";
import { submitReport } from "@/lib/api/workspace";

const reportSchema = z.object({
  reason: z.enum(["spam", "harassment", "fake_profile", "inappropriate", "scam", "other"]),
  details: z.string().max(5000),
});
type ReportValues = z.infer<typeof reportSchema>;

export function ReportDialog({
  targetType,
  targetId,
  label = "Report",
}: Readonly<{
  targetType: "user" | "post" | "comment" | "referral" | "profile";
  targetId: string;
  label?: string;
}>) {
  const [open, setOpen] = useState(false);
  const form = useForm<ReportValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: { reason: "spam", details: "" },
  });
  const details = useWatch({ control: form.control, name: "details" });
  const report = useMutation({
    mutationFn: (values: ReportValues) => submitReport({ ...values, target_type: targetType, target_id: targetId }),
    onSuccess: () => {
      toast.success("Thank you. Your report was sent to the moderation team.");
      form.reset();
      setOpen(false);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "We couldn’t submit your report."),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm"><Flag size={15} />{label}</Button>
      </DialogTrigger>
      <DialogContent className="report-dialog">
        <DialogHeader>
          <DialogTitle>Report this {targetType === "user" || targetType === "profile" ? "member" : targetType}</DialogTitle>
          <DialogDescription>Tell the moderation team what concerns you. Reports are private.</DialogDescription>
        </DialogHeader>
        <form className="form-stack" onSubmit={form.handleSubmit((values) => report.mutate(values))}>
          <label className="form-field"><span>Reason</span>
            <select className="field-control" {...form.register("reason")}>
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="fake_profile">Fake profile</option>
              <option value="inappropriate">Inappropriate content</option>
              <option value="scam">Scam</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="form-field"><span>Details (optional)</span>
            <textarea className="field-control field-textarea" rows={4} maxLength={5000} {...form.register("details")} />
            <small className="form-help character-count">{details.length}/5000</small>
          </label>
          <Button type="submit" disabled={report.isPending}>{report.isPending ? "Sending…" : "Submit report"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
