"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  showDollarSign?: boolean;
}

/**
 * Formats a number as currency with commas (e.g., 1234567 -> "1,234,567")
 */
function formatCurrency(value: number | undefined): string {
  if (value === undefined || value === null) return "";
  return value.toLocaleString("en-US");
}

/**
 * Parses a currency string to a number, stripping non-numeric characters
 */
function parseCurrency(value: string): number | undefined {
  const cleaned = value.replace(/[^0-9]/g, "");
  if (cleaned === "") return undefined;
  return parseInt(cleaned, 10);
}

const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  (
    {
      className,
      value,
      onChange,
      min,
      max,
      showDollarSign = true,
      onBlur,
      ...props
    },
    ref
  ) => {
    const [displayValue, setDisplayValue] = React.useState(() =>
      formatCurrency(value)
    );

    // Sync display value when external value changes
    React.useEffect(() => {
      setDisplayValue(formatCurrency(value));
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const inputValue = e.target.value;
      // Remove dollar sign if present at start
      const cleanInput = inputValue.replace(/^\$\s*/, "");
      const numericValue = parseCurrency(cleanInput);

      // Update display with formatted value (allow typing)
      if (numericValue !== undefined) {
        setDisplayValue(formatCurrency(numericValue));
        onChange(numericValue);
      } else {
        setDisplayValue("");
        onChange(undefined);
      }
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      // Enforce min/max on blur
      if (value !== undefined) {
        let clampedValue = value;
        if (min !== undefined && value < min) {
          clampedValue = min;
        }
        if (max !== undefined && value > max) {
          clampedValue = max;
        }
        if (clampedValue !== value) {
          onChange(clampedValue);
          setDisplayValue(formatCurrency(clampedValue));
        }
      }
      onBlur?.(e);
    };

    return (
      <div className="relative">
        {showDollarSign && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
            $
          </span>
        )}
        <Input
          ref={ref}
          type="text"
          inputMode="numeric"
          className={cn(showDollarSign && "pl-7", className)}
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          {...props}
        />
      </div>
    );
  }
);
CurrencyInput.displayName = "CurrencyInput";

export { CurrencyInput };
