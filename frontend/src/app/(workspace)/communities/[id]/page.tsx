"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { LoadingState } from "@/components/ui/states";
import { CommunitiesWorkspace } from "@/features/communities/communities-workspace";

export default function CommunityDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Suspense fallback={<LoadingState label="Loading community" />}>
      <CommunitiesWorkspace initialCommunityId={id} />
    </Suspense>
  );
}
