"use client";

import { useParams } from "next/navigation";
import { MemberProfileView } from "@/features/members/member-profile-view";

export default function UsernameProfilePage() {
  const { username } = useParams<{ username: string }>();
  return <MemberProfileView identifier={username} />;
}
