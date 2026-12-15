import Link from "next/link";
import { ArrowRight, BookOpenText, Compass, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="home-page">
      <header className="home-welcome card-surface">
        <div>
          <span className="eyebrow">PEC Connect · Your network, closer</span>
          <h1>Good things happen when PEC stays connected.</h1>
          <p>Find your people, share what you know, and keep building together.</p>
        </div>
        <div className="welcome-illustration" aria-hidden="true">
          <span /><span /><span />
          <UsersRound size={36} />
        </div>
      </header>

      <section className="quick-start" aria-labelledby="quick-start-heading">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A good place to start</span>
            <h2 id="quick-start-heading">Your PEC community is here</h2>
          </div>
        </div>
        <div className="quick-grid">
          <Card className="quick-card">
            <CardHeader>
              <span className="quick-icon"><Compass size={20} /></span>
              <h3>Meet the community</h3>
            </CardHeader>
            <CardContent>
              <p>Find students and alumni by branch, batch, interests, and more.</p>
              <Button asChild variant="outline"><Link href="/directory">Explore members <ArrowRight /></Link></Button>
            </CardContent>
          </Card>
          <Card className="quick-card">
            <CardHeader>
              <span className="quick-icon quick-icon-accent"><BookOpenText size={20} /></span>
              <h3>Share your story</h3>
            </CardHeader>
            <CardContent>
              <p>Introduce yourself and make it easier for fellow PECians to say hello.</p>
              <Button asChild variant="outline"><Link href="/introductions">Browse introductions <ArrowRight /></Link></Button>
            </CardContent>
          </Card>
        </div>
      </section>

      <Card className="home-note">
        <CardContent>
          <div>
            <span className="eyebrow">Built around trust</span>
            <h2>A private place to keep PEC connections going.</h2>
            <p>Profiles are visible to verified community members, with privacy controls in your settings.</p>
          </div>
          <Button asChild variant="ghost"><Link href="/settings">Review your privacy <ArrowRight /></Link></Button>
        </CardContent>
      </Card>
    </div>
  );
}
