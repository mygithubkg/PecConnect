import { Suspense } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import { LoadingState } from "@/components/ui/states";

export default function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<LoadingState label="Checking your PEC Connect access" />}>
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}
