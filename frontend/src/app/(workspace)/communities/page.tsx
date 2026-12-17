import { Suspense } from "react";
import { LoadingState } from "@/components/ui/states";
import { CommunitiesWorkspace } from "@/features/communities/communities-workspace";

export default function CommunitiesPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading communities and chat" />}>
      <CommunitiesWorkspace />
    </Suspense>
  );
}
