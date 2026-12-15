import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export default function MySessionsPage() {
  return (
    <div className="feature-page">
      <header className="feature-heading"><div><span className="eyebrow">Mentoring</span><h1>My sessions</h1><p>Review upcoming, pending, and past mentoring sessions.</p></div><span className="feature-heading-icon"><CalendarClock /></span></header>
      <EmptyState title="Session lists aren’t available yet" message="The backend supports booking requests and status transitions, but does not expose a GET endpoint for your bookings. No session data can be loaded here." action={<Button asChild variant="outline"><Link href="/mentors">Browse mentors</Link></Button>} />
    </div>
  );
}
