import { AlertCircle, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function LoadingState({ label = "Loading" }: Readonly<{ label?: string }>) {
  return (
    <div className="state-stack" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>
      <div className="state-skeleton card-surface">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-9 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <div className="state-skeleton card-surface">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-24 w-full" />
      </div>
    </div>
  );
}

export function RetryState({
  title = "Something went wrong",
  message = "We couldn’t load this right now. Please try again.",
  onRetry,
}: Readonly<{ title?: string; message?: string; onRetry: () => void }>) {
  return (
    <section className="state-panel card-surface" role="alert">
      <span className="state-icon state-icon-error"><AlertCircle size={21} /></span>
      <h2>{title}</h2>
      <p>{message}</p>
      <Button variant="outline" onClick={onRetry}><RefreshCw size={16} /> Try again</Button>
    </section>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: Readonly<{
  title: string;
  message: string;
  action?: React.ReactNode;
}>) {
  return (
    <section className="state-panel card-surface">
      <span className="state-icon"><Sparkles size={21} /></span>
      <h2>{title}</h2>
      <p>{message}</p>
      {action}
    </section>
  );
}
