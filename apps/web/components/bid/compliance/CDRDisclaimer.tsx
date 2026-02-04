"use client";

import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface CDRDisclaimerProps {
  syncDate?: Date | string | null;
  variant?: "default" | "compact" | "inline";
  className?: string;
}

/**
 * ASIC RG 234 Compliant Disclaimer Component
 *
 * RG 234 requires:
 * - Clear disclosure of data source
 * - Comparison rates must be shown alongside headline rates
 * - Disclaimer about informational purposes
 */
export function CDRDisclaimer({
  syncDate,
  variant = "default",
  className,
}: CDRDisclaimerProps) {
  const formattedDate = syncDate
    ? new Date(syncDate).toLocaleDateString("en-AU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Unknown";

  if (variant === "inline") {
    return (
      <span className={cn("text-xs text-muted-foreground", className)}>
        Data sourced via CDR on {formattedDate}.
      </span>
    );
  }

  if (variant === "compact") {
    return (
      <div
        className={cn(
          "flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 rounded-md p-2",
          className
        )}
      >
        <Info className="h-3 w-3 mt-0.5 shrink-0" />
        <p>
          Data sourced via CDR on {formattedDate}. Rates shown with mandatory
          comparison rates per RG 234.
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground",
        className
      )}
    >
      <div className="flex items-start gap-3">
        <Info className="h-5 w-5 mt-0.5 shrink-0 text-blue-500" />
        <div className="space-y-1">
          <p className="font-medium text-foreground">Data Source Disclosure</p>
          <p>
            Data sourced via Consumer Data Right (CDR) API on{" "}
            <span className="font-medium">{formattedDate}</span>. Headline rates
            shown with mandatory Comparison Rates as required by ASIC Regulatory
            Guide 234.
          </p>
          <p className="text-xs">
            Sourced for informational purposes under RG 209. Rates and fees are
            subject to change. Please verify current rates with the lender
            before making any decisions.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Footer variant for use at bottom of rate tables/cards
 */
export function CDRDisclaimerFooter({
  syncDate,
  className,
}: {
  syncDate?: Date | string | null;
  className?: string;
}) {
  const formattedDate = syncDate
    ? new Date(syncDate).toLocaleDateString("en-AU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Unknown";

  return (
    <div
      className={cn(
        "border-t pt-4 mt-4 text-xs text-muted-foreground space-y-1",
        className
      )}
    >
      <p>
        <strong>Data Source:</strong> Consumer Data Right (CDR) API, synced{" "}
        {formattedDate}.
      </p>
      <p>
        Headline rates shown with mandatory Comparison Rates (ASIC RG 234).
        Sourced for informational purposes under RG 209.
      </p>
    </div>
  );
}
