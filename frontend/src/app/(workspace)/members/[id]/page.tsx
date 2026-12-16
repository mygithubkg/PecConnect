"use client";

import { useParams } from "next/navigation";
import { MemberProfileView } from "@/features/members/member-profile-view";

export default function LegacyMemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  return <MemberProfileView identifier={id} canonicalizeUrl />;
}
