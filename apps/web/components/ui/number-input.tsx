"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  suffix?: string;
}

const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  (
    { className, value, onChange, min, max, suffix, onBlur, ...props },
    ref
  ) => {
    const [displayValue, setDisplayValue] = React.useState(() =>
      value !== undefined ? String(value) : ""
    );

    // Sync display value when external value changes
    React.useEffect(() => {
      setDisplayValue(value !== undefined ? String(value) : "");
    }, [value]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const inputValue = e.target.value;
      // Only allow digits
      const cleaned = inputValue.replace(/[^0-9]/g, "");

      if (cleaned === "") {
        setDisplayValue("");
        onChange(undefined);
      } else {
        const numericValue = parseInt(cleaned, 10);
        setDisplayValue(cleaned);
        onChange(numericValue);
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
          setDisplayValue(String(clampedValue));
        }
      }
      onBlur?.(e);
    };

    return (
      <div className="relative">
        <Input
          ref={ref}
          type="text"
          inputMode="numeric"
          className={cn(suffix && "pr-16", className)}
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          {...props}
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
            {suffix}
          </span>
        )}
      </div>
    );
  }
);
NumberInput.displayName = "NumberInput";

export { NumberInput };
