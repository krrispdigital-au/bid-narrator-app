"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw, ArrowLeft, FileText } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function NarrativeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams();
  const scenarioId = params.scenarioId as string;

  useEffect(() => {
    console.error("Narrative page error:", error);
  }, [error]);

  return (
    <div className="h-full flex flex-col items-center justify-center p-8 text-center">
      <div className="max-w-md space-y-4">
        <div className="flex justify-center">
          <AlertCircle className="h-12 w-12 text-destructive" />
        </div>

        <h2 className="text-xl font-semibold">Failed to load narrative</h2>

        <p className="text-muted-foreground">
          We encountered an error while loading the BID narrative. This might be
          due to an issue with the narrative generation or a temporary server
          problem.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button onClick={reset} className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Try again
          </Button>

          <Button variant="outline" asChild>
            <Link href={`/bid/${scenarioId}`}>
              <FileText className="h-4 w-4 mr-2" />
              View scenario
            </Link>
          </Button>
        </div>

        <Button variant="ghost" asChild className="mt-2">
          <Link href="/bid">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to dashboard
          </Link>
        </Button>

        {error.digest && (
          <p className="text-xs text-muted-foreground mt-4">
            Error ID: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
