import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "How PEC Connect uses member information.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="legal-page page-width">
      <Link href="/login" className="brand-lockup">
        <span className="brand-mark" aria-hidden="true">P</span>
        <span><strong>PEC Connect</strong><small>Alumni network</small></span>
      </Link>
      <article className="legal-card card-surface">
        <span className="eyebrow">Privacy · Version {process.env.NEXT_PUBLIC_PRIVACY_VERSION ?? "1.0"}</span>
        <h1 className="page-heading">Your details belong to you.</h1>
        <p className="page-subheading">PEC Connect uses profile and activity information to provide a trusted networking space for verified PEC members.</p>
        <h2>Information used</h2>
        <p>Information may include details you add to your profile, verification records, community posts, mentoring activity, referrals, and account preferences.</p>
        <h2>How information is used</h2>
        <p>Information is used to verify eligibility, show member profiles according to privacy controls, support community features, and keep the service safe.</p>
        <h2>Your controls</h2>
        <p>Use Settings to manage profile discoverability, field visibility, communication preferences, and data export or account deletion requests.</p>
        <h2>Keeping information safe</h2>
        <p>Access is restricted to authenticated members and authorized reviewers where appropriate. Verification documents are stored privately and should only be reviewed for eligibility decisions.</p>
        <h2>Questions</h2>
        <p>Contact the PEC Connect administrators for questions about account data or privacy requests.</p>
        <p className="legal-review-note">Working draft: administrators should verify retention periods, legal basis, and contact details before launch.</p>
      </article>
    </main>
  );
}
