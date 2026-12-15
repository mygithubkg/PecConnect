import { withAuth } from "@/lib/auth";
import { ApiError, assertSupabase } from "@/lib/errors";
import { parseJson } from "@/lib/schemas";
import { reviewSchema } from "@/schemas/mentor";
import { z } from "zod";

export const POST = withAuth(async (request, { supabase, user }) => {
  const bookingId = z.string().uuid().parse(new URL(request.url).pathname.split("/").at(-2));
  const input = await parseJson(request, reviewSchema);
  const bookingResult = await supabase.from("bookings")
    .select("id,mentee_id,mentor_id,status")
    .eq("id", bookingId)
    .maybeSingle();
  const booking = assertSupabase(bookingResult);
  if (!booking || booking.mentee_id !== user.id) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");
  if (booking.status !== "completed") throw new ApiError(409, "BOOKING_NOT_COMPLETED", "Reviews are available after a completed session");

  const result = await supabase.from("mentor_reviews")
    .insert({ ...input, booking_id: bookingId, reviewer_id: user.id, mentor_id: booking.mentor_id })
    .select("id,booking_id,rating,comment,created_at")
    .single();
  if (result.error?.code === "23505") throw new ApiError(409, "REVIEW_EXISTS", "This booking already has a review");
  return Response.json(assertSupabase(result), { status: 201 });
});
