import Link from "next/link";
import { BriefcaseBusiness, MapPin, Sparkles } from "lucide-react";
import type { Member } from "@/lib/api/models";
import { memberProfileHref } from "@/lib/username";

function initials(name: string | null) {
  return name?.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "P";
}

export function MemberCard({ member }: Readonly<{ member: Member }>) {
  return (
    <article className="member-card card-surface">
      <div className="member-card-top">
        <span className="avatar-large" aria-hidden="true">{initials(member.full_name)}</span>
        <div className="member-card-identity">
          <Link href={memberProfileHref(member)} className="member-name">{member.full_name || "PEC member"}</Link>
          <p>{member.headline || `${member.member_type === "student" ? "Student" : "Alumnus"} · ${member.branch || "PEC"}`}</p>
        </div>
      </div>
      <div className="member-card-details">
        {member.current_company && <span><BriefcaseBusiness size={15} />{member.current_role ? `${member.current_role} · ` : ""}{member.current_company}</span>}
        {member.city && <span><MapPin size={15} />{member.city}</span>}
        {member.graduation_year && <span><Sparkles size={15} />Class of {member.graduation_year}</span>}
      </div>
      {member.skills.length > 0 && (
        <div className="member-tags" aria-label="Skills">
          {member.skills.slice(0, 4).map((skill) => <span key={skill}>{skill}</span>)}
          {member.skills.length > 4 && <span>+{member.skills.length - 4}</span>}
        </div>
      )}
      <div className="member-card-flags">
        {member.open_to_mentoring && <span>Open to mentoring</span>}
        {member.open_to_referrals && <span>Open to referrals</span>}
        {member.open_to_chat && <span>Open to chat</span>}
      </div>
    </article>
  );
}
