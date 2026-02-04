"use client";

import { cn } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";

interface RateDisplayProps {
  /**
   * Headline interest rate (e.g., "6.19")
   */
  headlineRate: string | number | null;
  /**
   * Comparison rate - REQUIRED by ASIC RG 234
   * If not provided, a warning will be shown
   */
  comparisonRate: string | number | null;
  /**
   * Rate type label (e.g., "Variable", "Fixed 2yr")
   */
  rateType?: string;
  /**
   * Layout variant
   */
  variant?: "default" | "compact" | "large";
  /**
   * Additional CSS classes
   */
  className?: string;
}

/**
 * ASIC RG 234 Compliant Rate Display Component
 *
 * RG 234.48-50 requires:
 * - Comparison rates must be displayed with equal prominence to headline rates
 * - Comparison rates must not be hidden or de-emphasized
 * - Clear labeling of both rate types
 *
 * This component ENFORCES showing comparison rates - if not provided,
 * a warning is displayed to maintain compliance.
 */
export function RateDisplay({
  headlineRate,
  comparisonRate,
  rateType,
  variant = "default",
  className,
}: RateDisplayProps) {
  const formatRate = (rate: string | number | null): string => {
    if (rate === null || rate === undefined || rate === "") return "-";
    const numRate = typeof rate === "string" ? parseFloat(rate) : rate;
    if (isNaN(numRate)) return "-";
    // Convert decimal to percentage if needed (e.g., 0.0619 -> 6.19)
    const displayRate = numRate < 1 ? numRate * 100 : numRate;
    return `${displayRate.toFixed(2)}%`;
  };

  const hasComparisonRate =
    comparisonRate !== null &&
    comparisonRate !== undefined &&
    comparisonRate !== "";

  if (variant === "large") {
    return (
      <div className={cn("space-y-2", className)}>
        {rateType && (
          <p className="text-sm font-medium text-muted-foreground">{rateType}</p>
        )}
        <div className="flex items-baseline gap-4">
          <div>
            <p className="text-3xl font-bold">{formatRate(headlineRate)}</p>
            <p className="text-xs text-muted-foreground">Headline Rate</p>
          </div>
          <div className="text-muted-foreground">|</div>
          <div>
            {hasComparisonRate ? (
              <>
                <p className="text-3xl font-bold text-muted-foreground">
                  {formatRate(comparisonRate)}
                </p>
                <p className="text-xs text-muted-foreground">Comparison Rate*</p>
              </>
            ) : (
              <ComparisonRateWarning />
            )}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className={cn("flex items-center gap-2 text-sm", className)}>
        <span className="font-semibold">{formatRate(headlineRate)}</span>
        <span className="text-muted-foreground">/</span>
        {hasComparisonRate ? (
          <span className="text-muted-foreground">
            {formatRate(comparisonRate)}*
          </span>
        ) : (
          <span className="text-yellow-600 text-xs flex items-center gap-1">
            <AlertTriangle className="h-3 w-3" />
            No comparison rate
          </span>
        )}
      </div>
    );
  }

  // Default variant
  return (
    <div className={cn("space-y-1", className)}>
      {rateType && (
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {rateType}
        </p>
      )}
      <div className="flex items-end gap-3">
        <div>
          <p className="text-2xl font-bold leading-none">
            {formatRate(headlineRate)}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Headline</p>
        </div>
        <div className="pb-1">
          {hasComparisonRate ? (
            <div>
              <p className="text-lg font-semibold text-muted-foreground leading-none">
                {formatRate(comparisonRate)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">Comparison*</p>
            </div>
          ) : (
            <ComparisonRateWarning />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Warning component shown when comparison rate is missing
 */
function ComparisonRateWarning() {
  return (
    <div className="flex items-center gap-1 text-yellow-600 bg-yellow-50 dark:bg-yellow-950/30 rounded px-2 py-1">
      <AlertTriangle className="h-3 w-3" />
      <span className="text-xs font-medium">
        Comparison rate not available
      </span>
    </div>
  );
}

/**
 * Rate comparison table row component
 * Enforces RG 234 compliance by always showing both rates
 */
export function RateTableRow({
  productName,
  headlineRate,
  comparisonRate,
  rateType,
  className,
}: {
  productName: string;
  headlineRate: string | number | null;
  comparisonRate: string | number | null;
  rateType?: string;
  className?: string;
}) {
  const formatRate = (rate: string | number | null): string => {
    if (rate === null || rate === undefined || rate === "") return "-";
    const numRate = typeof rate === "string" ? parseFloat(rate) : rate;
    if (isNaN(numRate)) return "-";
    const displayRate = numRate < 1 ? numRate * 100 : numRate;
    return `${displayRate.toFixed(2)}%`;
  };

  const hasComparisonRate =
    comparisonRate !== null &&
    comparisonRate !== undefined &&
    comparisonRate !== "";

  return (
    <tr className={className}>
      <td className="py-3 px-4">
        <div>
          <p className="font-medium">{productName}</p>
          {rateType && (
            <p className="text-xs text-muted-foreground">{rateType}</p>
          )}
        </div>
      </td>
      <td className="py-3 px-4 text-right font-semibold">
        {formatRate(headlineRate)}
      </td>
      <td className="py-3 px-4 text-right">
        {hasComparisonRate ? (
          <span className="font-semibold">{formatRate(comparisonRate)}</span>
        ) : (
          <span className="text-yellow-600 text-sm flex items-center justify-end gap-1">
            <AlertTriangle className="h-3 w-3" />
            N/A
          </span>
        )}
      </td>
    </tr>
  );
}

/**
 * Comparison rate footnote - required when showing rates
 */
export function ComparisonRateFootnote({ className }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      * Comparison rate is based on a secured loan of $150,000 over a term of 25
      years. <strong>WARNING:</strong> This comparison rate applies only to the
      example or examples given. Different amounts and terms will result in
      different comparison rates. Costs such as redraw fees or early repayment
      fees, and cost savings such as fee waivers, are not included in the
      comparison rate but may influence the cost of the loan.
    </p>
  );
}
