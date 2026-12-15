import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default async function AccountStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const banned = status === "banned";

  return (
    <main className="gate-page">
      <Card className="gate-card status-card">
        <CardContent>
          <span className="state-icon state-icon-error"><ShieldAlert size={24} /></span>
          <span className="eyebrow">Account access</span>
          <h1 className="page-heading">{banned ? "This account is currently banned." : "This account is temporarily suspended."}</h1>
          <p className="page-subheading">
            You can’t access PEC Connect features while this action is active. If you believe this is a mistake,
            contact the community administrators for next steps.
          </p>
          <div className="status-actions">
            <Button asChild variant="outline"><Link href={`/appeals?status=${banned ? "banned" : "suspended"}`}>Review appeal options</Link></Button>
            <Link href="/privacy" className="text-link">Privacy information</Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
