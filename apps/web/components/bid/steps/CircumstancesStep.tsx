"use client";

import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { AlertTriangle } from "lucide-react";
import type { ScenarioFormData } from "../ScenarioWizard";

interface CircumstancesStepProps {
  data: ScenarioFormData;
  errors: Record<string, string>;
  onChange: (updates: Partial<ScenarioFormData>) => void;
}

const RESIDENCY_OPTIONS = [
  {
    value: "citizen",
    label: "Australian Citizen",
    description: "Full access to all lenders",
  },
  {
    value: "permanent_resident",
    label: "Permanent Resident",
    description: "Most lenders available",
  },
  {
    value: "visa_holder",
    label: "Visa Holder",
    description: "Limited lender options, visa type matters",
  },
  {
    value: "foreign",
    label: "Foreign National",
    description: "Specialist lenders only",
  },
];

const URGENCY_OPTIONS = [
  {
    value: "urgent",
    label: "Urgent",
    description: "Approval needed within 1-2 weeks",
    warning: true,
  },
  {
    value: "standard",
    label: "Standard",
    description: "2-4 weeks timeframe acceptable",
    warning: false,
  },
  {
    value: "flexible",
    label: "Flexible",
    description: "No time pressure, can wait for best option",
    warning: false,
  },
];

export function CircumstancesStep({ data, errors, onChange }: CircumstancesStepProps) {
  return (
    <div className="space-y-6">
      {/* Residency Status */}
      <div className="space-y-2">
        <Label>Residency Status</Label>
        <div className="grid gap-3 md:grid-cols-2">
          {RESIDENCY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() =>
                onChange({
                  residency_status: option.value as ScenarioFormData["residency_status"],
                })
              }
              className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors ${
                data.residency_status === option.value
                  ? "border-primary bg-primary/5"
                  : "hover:bg-muted/50"
              }`}
            >
              <span className="font-medium">{option.label}</span>
              <span className="text-xs text-muted-foreground">
                {option.description}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Credit Issues */}
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border p-4">
          <div className="space-y-0.5">
            <Label>Credit History Issues</Label>
            <p className="text-sm text-muted-foreground">
              Any defaults, judgments, or adverse credit events?
            </p>
          </div>
          <Switch
            checked={data.has_credit_issues}
            onCheckedChange={(checked: boolean) =>
              onChange({
                has_credit_issues: checked,
                credit_issue_description: checked ? data.credit_issue_description : "",
              })
            }
          />
        </div>

        {data.has_credit_issues && (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-orange-500" />
              <Label htmlFor="credit_issue_description">
                Describe Credit Issues <span className="text-destructive">*</span>
              </Label>
            </div>
            <Textarea
              id="credit_issue_description"
              placeholder="Describe the nature, amount, date, and status of any credit issues (e.g., paid default from 2021 for $5,000 telecommunications bill)..."
              value={data.credit_issue_description}
              onChange={(e) =>
                onChange({ credit_issue_description: e.target.value })
              }
              className={errors.credit_issue_description ? "border-destructive" : ""}
              rows={4}
            />
            {errors.credit_issue_description && (
              <p className="text-sm text-destructive">
                {errors.credit_issue_description}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              This affects which lenders can be considered. Be specific about timing
              and resolution status.
            </p>
          </div>
        )}
      </div>

      {/* Turnaround Urgency */}
      <div className="space-y-2">
        <Label>Turnaround Urgency</Label>
        <div className="grid gap-3">
          {URGENCY_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() =>
                onChange({
                  turnaround_urgency: option.value as ScenarioFormData["turnaround_urgency"],
                })
              }
              className={`flex items-center justify-between rounded-lg border p-4 text-left transition-colors ${
                data.turnaround_urgency === option.value
                  ? "border-primary bg-primary/5"
                  : "hover:bg-muted/50"
              }`}
            >
              <div className="space-y-0.5">
                <span className="font-medium">{option.label}</span>
                <p className="text-xs text-muted-foreground">
                  {option.description}
                </p>
              </div>
              {option.warning && data.turnaround_urgency === option.value && (
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
                  May limit options
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Additional Circumstances */}
      <div className="space-y-2">
        <Label htmlFor="additional_circumstances">
          Additional Circumstances (Optional)
        </Label>
        <Textarea
          id="additional_circumstances"
          placeholder="Any other relevant information that may affect lender selection (e.g., SMSF involvement, guarantor available, unusual property type, trust structure)..."
          value={data.additional_circumstances}
          onChange={(e) =>
            onChange({ additional_circumstances: e.target.value })
          }
          rows={4}
        />
        <p className="text-xs text-muted-foreground">
          Include anything that might affect eligibility or lender choice
        </p>
      </div>
    </div>
  );
}
