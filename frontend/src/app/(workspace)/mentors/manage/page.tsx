"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { CalendarClock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState, LoadingState, RetryState } from "@/components/ui/states";
import { getMyMentorProfile, getMyAvailability, getWeeklyRules, createAvailability, removeAvailability, createWeeklyRule, removeWeeklyRule, saveMyMentorProfile } from "@/lib/api/workspace";
import { ApiError } from "@/lib/api/client";
import { formatLocalDate, localDateTimeToUtc } from "@/lib/dates";

const mentorFormSchema = z.object({
  topics: z.string().max(2000),
  bio_for_mentoring: z.string().max(3000),
  session_length_minutes: z.number().int().min(10).max(180),
  is_accepting_requests: z.boolean(),
});
type MentorFormValues = z.infer<typeof mentorFormSchema>;

const weeklyFormSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  starts_at: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  ends_at: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
}).refine((value) => value.ends_at > value.starts_at, { path: ["ends_at"], message: "End time must follow the start time." });
type WeeklyFormValues = z.infer<typeof weeklyFormSchema>;

function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata";
}

function subscribeToTimeZone(callback: () => void) {
  window.addEventListener("focus", callback);
  return () => window.removeEventListener("focus", callback);
}

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default function ManageMentoringPage() {
  const queryClient = useQueryClient();
  const timeZone = useSyncExternalStore(subscribeToTimeZone, localTimeZone, () => "Asia/Kolkata");
  const [slotStart, setSlotStart] = useState("");
  const [slotEnd, setSlotEnd] = useState("");
  const mentor = useQuery({ queryKey: ["me", "mentor-profile"], queryFn: getMyMentorProfile });
  const slots = useQuery({ queryKey: ["me", "mentor-availability"], queryFn: getMyAvailability });
  const rules = useQuery({ queryKey: ["me", "mentor-rules"], queryFn: getWeeklyRules });
  const profileForm = useForm<MentorFormValues>({
    resolver: zodResolver(mentorFormSchema),
    defaultValues: { topics: "", bio_for_mentoring: "", session_length_minutes: 30, is_accepting_requests: true },
  });
  const ruleForm = useForm<WeeklyFormValues>({
    resolver: zodResolver(weeklyFormSchema),
    defaultValues: { day_of_week: 1, starts_at: "09:00", ends_at: "10:00" },
  });
  useEffect(() => {
    if (!mentor.data) return;
    profileForm.reset({
      topics: mentor.data?.topics.join(", ") ?? "",
      bio_for_mentoring: mentor.data?.bio_for_mentoring ?? "",
      session_length_minutes: mentor.data?.session_length_minutes ?? 30,
      is_accepting_requests: mentor.data?.is_accepting_requests ?? true,
    });
  }, [mentor.data, profileForm]);

  const refreshAvailability = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["me", "mentor-profile"] }),
      queryClient.invalidateQueries({ queryKey: ["me", "mentor-availability"] }),
      queryClient.invalidateQueries({ queryKey: ["me", "mentor-rules"] }),
      queryClient.invalidateQueries({ queryKey: ["directory"] }),
      queryClient.invalidateQueries({ queryKey: ["mentors"] }),
    ]);
  };
  const saveProfile = useMutation({
    mutationFn: (values: MentorFormValues) => saveMyMentorProfile({
      topics: values.topics.split(",").map((topic) => topic.trim()).filter(Boolean).slice(0, 30),
      bio_for_mentoring: values.bio_for_mentoring.trim(),
      session_length_minutes: values.session_length_minutes,
      timezone: timeZone,
      is_accepting_requests: values.is_accepting_requests,
    }),
    onSuccess: async () => {
      await refreshAvailability();
      toast.success("Mentoring profile saved.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save your mentoring profile."),
  });
  const addSlot = useMutation({
    mutationFn: () => createAvailability({
      starts_at: localDateTimeToUtc(slotStart, timeZone),
      ends_at: localDateTimeToUtc(slotEnd, timeZone),
    }),
    onSuccess: async () => {
      setSlotStart("");
      setSlotEnd("");
      await queryClient.invalidateQueries({ queryKey: ["me", "mentor-availability"] });
      toast.success("Availability slot added.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not add that slot."),
  });
  const deleteSlot = useMutation({
    mutationFn: removeAvailability,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me", "mentor-availability"] });
      toast.success("Availability slot removed.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not remove that slot."),
  });
  const addRule = useMutation({
    mutationFn: (values: WeeklyFormValues) => createWeeklyRule({ ...values, timezone: timeZone }),
    onSuccess: async () => {
      ruleForm.reset();
      await queryClient.invalidateQueries({ queryKey: ["me", "mentor-rules"] });
      await queryClient.invalidateQueries({ queryKey: ["me", "mentor-availability"] });
      toast.success("Weekly availability rule saved.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save that weekly rule."),
  });
  const deleteRule = useMutation({
    mutationFn: removeWeeklyRule,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me", "mentor-rules"] });
      toast.success("Weekly rule removed.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not remove that rule."),
  });

  if (mentor.isLoading || slots.isLoading || rules.isLoading) return <LoadingState label="Loading mentoring availability" />;
  if (mentor.isError || slots.isError || rules.isError) {
    return <RetryState title="We couldn’t load mentoring settings" onRetry={() => {
      void mentor.refetch();
      void slots.refetch();
      void rules.refetch();
    }} />;
  }

  return (
    <div className="feature-page">
      <header className="feature-heading"><div><span className="eyebrow">Mentor settings</span><h1>Manage mentoring</h1><p>Set your mentoring profile and share times that work for you.</p></div><span className="feature-heading-icon"><CalendarClock /></span></header>
      <Card><CardHeader><h2>Mentoring profile</h2><p>These details are shown to verified PEC members.</p></CardHeader><CardContent className="settings-card-content">
        <form className="form-stack" onSubmit={profileForm.handleSubmit((values) => saveProfile.mutate(values))}>
          <label className="form-field"><span>Topics</span><input className="field-control" placeholder="Comma-separated topics" {...profileForm.register("topics")} /></label>
          <label className="form-field"><span>Mentoring bio</span><textarea className="field-control field-textarea" rows={5} maxLength={3000} {...profileForm.register("bio_for_mentoring")} /></label>
          <label className="form-field"><span>Session length (minutes)</span><input className="field-control" type="number" min="10" max="180" {...profileForm.register("session_length_minutes", { setValueAs: (value: string) => value === "" ? 0 : Number(value) })} /></label>
          <label className="toggle-choice"><span><strong>Accept mentoring requests</strong><small>Turn this off to hide your mentor availability from new members.</small></span><input type="checkbox" {...profileForm.register("is_accepting_requests")} /></label>
          <Button type="submit" disabled={saveProfile.isPending}>{saveProfile.isPending ? "Saving…" : "Save mentor profile"}</Button>
        </form>
      </CardContent></Card>

      <Card><CardHeader><h2>Add a one-off time</h2><p>Times are saved in UTC and displayed to mentees in their local timezone ({timeZone}).</p></CardHeader><CardContent className="settings-card-content">
        <div className="form-two-col">
          <label className="form-field"><span>Starts</span><input className="field-control" type="datetime-local" value={slotStart} onChange={(event) => setSlotStart(event.target.value)} /></label>
          <label className="form-field"><span>Ends</span><input className="field-control" type="datetime-local" value={slotEnd} onChange={(event) => setSlotEnd(event.target.value)} /></label>
        </div>
        <Button disabled={!slotStart || !slotEnd || addSlot.isPending} onClick={() => addSlot.mutate()}><Plus /> Add availability</Button>
        <div className="availability-list">
          {(slots.data?.items ?? []).map((slot) => <div key={slot.id} className="availability-row">
            <span>{formatLocalDate(slot.starts_at, "EEE, d MMM · h:mm a", timeZone)} – {formatLocalDate(slot.ends_at, "h:mm a", timeZone)}{slot.is_booked ? " · Booked" : ""}</span>
            {!slot.is_booked && <Button variant="ghost" size="icon" aria-label="Remove availability" onClick={() => deleteSlot.mutate(slot.id)} disabled={deleteSlot.isPending}><Trash2 /></Button>}
          </div>)}
          {slots.data?.items.length === 0 && <p className="form-help">No one-off slots yet.</p>}
        </div>
      </CardContent></Card>

      <Card><CardHeader><h2>Weekly availability</h2><p>Recurring rules use your timezone: {timeZone}.</p></CardHeader><CardContent className="settings-card-content">
        <form className="form-two-col weekly-rule-form" onSubmit={ruleForm.handleSubmit((values) => addRule.mutate(values))}>
          <label className="form-field"><span>Day</span><select className="field-control" {...ruleForm.register("day_of_week", { setValueAs: (value: string) => Number(value) })}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select></label>
          <label className="form-field"><span>Starts at</span><input className="field-control" type="time" {...ruleForm.register("starts_at")} /></label>
          <label className="form-field"><span>Ends at</span><input className="field-control" type="time" {...ruleForm.register("ends_at")} /></label>
          <Button type="submit" disabled={addRule.isPending}>{addRule.isPending ? "Saving…" : "Add weekly rule"}</Button>
          {ruleForm.formState.errors.ends_at?.message && <small className="field-error">{ruleForm.formState.errors.ends_at.message}</small>}
        </form>
        <div className="availability-list">
          {(rules.data?.items ?? []).map((rule) => <div key={rule.id} className="availability-row">
            <span>{weekdays[rule.day_of_week]} · {rule.starts_at}–{rule.ends_at} ({rule.timezone})</span>
            <Button variant="ghost" size="icon" aria-label={`Remove ${weekdays[rule.day_of_week]} rule`} onClick={() => deleteRule.mutate(rule.id)} disabled={deleteRule.isPending}><Trash2 /></Button>
          </div>)}
          {rules.data?.items.length === 0 && <p className="form-help">No weekly rules yet.</p>}
        </div>
      </CardContent></Card>
      <EmptyState title="Incoming requests" message="The backend doesn’t currently expose a booking inbox or session list, so pending requests cannot be managed here." />
    </div>
  );
}
