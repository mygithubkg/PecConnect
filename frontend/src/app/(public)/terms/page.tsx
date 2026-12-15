import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "Terms for participating in PEC Connect.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <main className="legal-page page-width">
      <Link href="/login" className="brand-lockup">
        <span className="brand-mark" aria-hidden="true">P</span>
        <span><strong>PEC Connect</strong><small>Alumni network</small></span>
      </Link>
      <article className="legal-card card-surface">
        <span className="eyebrow">Terms · Version {process.env.NEXT_PUBLIC_TERMS_VERSION ?? "1.0"}</span>
        <h1 className="page-heading">A few things that help this community work.</h1>
        <p className="page-subheading">Please use PEC Connect to build useful, respectful connections with fellow PEC students and alumni.</p>
        <h2>Eligibility and accounts</h2>
        <p>Access is reserved for people with a verified connection to Punjab Engineering College. Keep your account information accurate and protect your sign-in credentials.</p>
        <h2>Community participation</h2>
        <p>Be respectful, share information you have the right to share, and do not use the platform to harass, mislead, spam, or expose another member’s private information.</p>
        <h2>Member content</h2>
        <p>You remain responsible for content you submit. You give PEC Connect permission to display that content to members according to your privacy settings and the features you use.</p>
        <h2>Safety and moderation</h2>
        <p>Members can report content or accounts. Moderators may review reports and take proportionate action to protect the community.</p>
        <h2>Service changes</h2>
        <p>Features may change as the service develops. Material changes to these terms should be presented for acceptance before they take effect.</p>
        <p className="legal-review-note">Working draft: PEC Connect administrators should review and approve these terms before public launch.</p>
      </article>
    </main>
  );
}
