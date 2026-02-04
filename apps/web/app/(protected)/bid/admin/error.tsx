"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw, ArrowLeft, Shield } from "lucide-react";
import Link from "next/link";

export default function BidAdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("BID Admin page error:", error);
  }, [error]);

  // Check if it's an authorization error
  const isAuthError =
    error.message?.includes("Unauthorized") ||
    error.message?.includes("admin") ||
    error.message?.includes("permission");

  return (
    <div className="h-full flex flex-col items-center justify-center p-8 text-center">
      <div className="max-w-md space-y-4">
        <div className="flex justify-center">
          {isAuthError ? (
            <Shield className="h-12 w-12 text-orange-500" />
          ) : (
            <AlertCircle className="h-12 w-12 text-destructive" />
          )}
        </div>

        <h2 className="text-xl font-semibold">
          {isAuthError ? "Access Denied" : "Failed to load admin panel"}
        </h2>

        <p className="text-muted-foreground">
          {isAuthError
            ? "You don't have permission to access the BID Admin panel. Please contact your administrator if you believe this is an error."
            : "We encountered an error while loading the admin panel. This might be due to a network issue or a temporary problem with our servers."}
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {!isAuthError && (
            <Button onClick={reset} className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>
          )}

          <Button variant="outline" asChild>
            <Link href="/bid">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to dashboard
            </Link>
          </Button>
        </div>

        {error.digest && (
          <p className="text-xs text-muted-foreground mt-4">
            Error ID: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
