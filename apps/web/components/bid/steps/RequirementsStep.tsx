"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CurrencyInput } from "@/components/ui/currency-input";
import { NumberInput } from "@/components/ui/number-input";
import type { ScenarioFormData } from "../ScenarioWizard";
import type { RequiredFeatures } from "@/lib/drizzle/schema/client_scenarios";

interface RequirementsStepProps {
  data: ScenarioFormData;
  errors: Record<string, string>;
  onChange: (updates: Partial<ScenarioFormData>) => void;
}

const LOAN_PURPOSES = [
  { value: "purchase_owner_occupied", label: "Purchase - Owner Occupied" },
  { value: "purchase_investment", label: "Purchase - Investment" },
  { value: "refinance_owner_occupied", label: "Refinance - Owner Occupied" },
  { value: "refinance_investment", label: "Refinance - Investment" },
  { value: "construction", label: "Construction" },
  { value: "equity_release", label: "Equity Release" },
  { value: "debt_consolidation", label: "Debt Consolidation" },
];

const FEATURE_LABELS: Record<keyof RequiredFeatures, { label: string; description: string }> = {
  offset_account: {
    label: "Offset Account",
    description: "Transaction account linked to reduce interest",
  },
  redraw_facility: {
    label: "Redraw Facility",
    description: "Access extra repayments made",
  },
  split_loan: {
    label: "Split Loan",
    description: "Mix of fixed and variable portions",
  },
  portable: {
    label: "Portable",
    description: "Transfer loan to new property",
  },
  extra_repayments: {
    label: "Extra Repayments",
    description: "Make additional payments without penalty",
  },
  repayment_holiday: {
    label: "Repayment Holiday",
    description: "Pause repayments temporarily",
  },
};

export function RequirementsStep({ data, errors, onChange }: RequirementsStepProps) {
  const handleFeatureChange = (feature: keyof RequiredFeatures, checked: boolean) => {
    onChange({
      required_features: {
        ...data.required_features,
        [feature]: checked,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Client Reference */}
      <div className="space-y-2">
        <Label htmlFor="client_reference">
          Client Reference <span className="text-destructive">*</span>
        </Label>
        <Input
          id="client_reference"
          placeholder="e.g., Smith Family - 2024-001"
          value={data.client_reference}
          onChange={(e) => onChange({ client_reference: e.target.value })}
          className={errors.client_reference ? "border-destructive" : ""}
        />
        {errors.client_reference && (
          <p className="text-sm text-destructive">{errors.client_reference}</p>
        )}
        <p className="text-xs text-muted-foreground">
          Internal reference for this scenario (not shared with client)
        </p>
      </div>

      {/* Loan Purpose */}
      <div className="space-y-2">
        <Label>
          Loan Purpose <span className="text-destructive">*</span>
        </Label>
        <Select
          value={data.loan_purpose}
          onValueChange={(value) => onChange({ loan_purpose: value })}
        >
          <SelectTrigger className={errors.loan_purpose ? "border-destructive" : ""}>
            <SelectValue placeholder="Select loan purpose" />
          </SelectTrigger>
          <SelectContent>
            {LOAN_PURPOSES.map((purpose) => (
              <SelectItem key={purpose.value} value={purpose.value}>
                {purpose.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.loan_purpose && (
          <p className="text-sm text-destructive">{errors.loan_purpose}</p>
        )}
      </div>

      {/* Target Loan Amount */}
      <div className="space-y-2">
        <Label htmlFor="target_loan_amount">
          Target Loan Amount <span className="text-destructive">*</span>
        </Label>
        <CurrencyInput
          id="target_loan_amount"
          value={data.target_loan_amount}
          onChange={(value) => onChange({ target_loan_amount: value ?? 50000 })}
          min={10000}
          max={50000000}
          placeholder="e.g., 500,000"
          className={errors.target_loan_amount ? "border-destructive" : ""}
        />
        <p className="text-xs text-muted-foreground">
          Enter amount between $10,000 and $50,000,000
        </p>
        {errors.target_loan_amount && (
          <p className="text-sm text-destructive">{errors.target_loan_amount}</p>
        )}
      </div>

      {/* Target Term */}
      <div className="space-y-2">
        <Label htmlFor="target_term_years">Loan Term</Label>
        <NumberInput
          id="target_term_years"
          value={data.target_term_years}
          onChange={(value) => onChange({ target_term_years: value ?? 30 })}
          min={1}
          max={30}
          suffix="years"
          placeholder="e.g., 30"
        />
        <p className="text-xs text-muted-foreground">
          Enter term between 1 and 30 years
        </p>
      </div>

      {/* Repayment Preference */}
      <div className="space-y-2">
        <Label>Repayment Type</Label>
        <Select
          value={data.repayment_preference}
          onValueChange={(value: "pi" | "io") =>
            onChange({ repayment_preference: value })
          }
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pi">Principal & Interest (P&I)</SelectItem>
            <SelectItem value="io">Interest Only (IO)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* IO Reason (conditional) */}
      {data.repayment_preference === "io" && (
        <div className="space-y-2">
          <Label htmlFor="io_reason">
            Interest-Only Justification <span className="text-destructive">*</span>
          </Label>
          <Textarea
            id="io_reason"
            placeholder="Explain why interest-only is appropriate for this client's circumstances..."
            value={data.io_reason}
            onChange={(e) => onChange({ io_reason: e.target.value })}
            className={errors.io_reason ? "border-destructive" : ""}
            rows={3}
          />
          {errors.io_reason && (
            <p className="text-sm text-destructive">{errors.io_reason}</p>
          )}
          <p className="text-xs text-muted-foreground">
            Required for RG 273 compliance when recommending IO loans
          </p>
        </div>
      )}

      {/* Required Features */}
      <div className="space-y-4">
        <Label>Required Product Features</Label>
        <div className="grid gap-4 md:grid-cols-2">
          {(Object.keys(FEATURE_LABELS) as (keyof RequiredFeatures)[]).map(
            (feature) => (
              <div
                key={feature}
                className="flex items-start space-x-3 rounded-lg border p-3"
              >
                <Checkbox
                  id={feature}
                  checked={data.required_features[feature]}
                  onCheckedChange={(checked) =>
                    handleFeatureChange(feature, checked as boolean)
                  }
                />
                <div className="space-y-1">
                  <Label htmlFor={feature} className="font-medium cursor-pointer">
                    {FEATURE_LABELS[feature].label}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {FEATURE_LABELS[feature].description}
                  </p>
                </div>
              </div>
            )
          )}
        </div>
      </div>

      {/* Future Changes */}
      <div className="space-y-2">
        <Label htmlFor="future_changes">
          Client&apos;s Future Plans & Circumstances{" "}
          <span className="text-destructive">*</span>
        </Label>
        <Textarea
          id="future_changes"
          placeholder="Describe any anticipated changes in the client's circumstances over the loan term (e.g., planned retirement, family changes, career moves, property plans)..."
          value={data.future_changes}
          onChange={(e) => onChange({ future_changes: e.target.value })}
          className={errors.future_changes ? "border-destructive" : ""}
          rows={4}
        />
        {errors.future_changes && (
          <p className="text-sm text-destructive">{errors.future_changes}</p>
        )}
        <p className="text-xs text-muted-foreground">
          Critical for RG 273 compliance - must document client&apos;s objectives
        </p>
      </div>
    </div>
  );
}
