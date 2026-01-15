"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

interface FinancialStepProps {
  data: ScenarioFormData;
  errors: Record<string, string>;
  onChange: (updates: Partial<ScenarioFormData>) => void;
}

const INCOME_TYPES = [
  { value: "payg", label: "PAYG Employee", description: "Salary or wages" },
  { value: "self_employed", label: "Self-Employed", description: "Business owner or sole trader" },
  { value: "contractor", label: "Contractor", description: "Contract-based income" },
  { value: "mixed", label: "Mixed Income", description: "Multiple income sources" },
];

export function FinancialStep({ data, errors, onChange }: FinancialStepProps) {
  const formatCurrency = (value: number | undefined): string => {
    if (value === undefined) return "";
    return value.toLocaleString();
  };

  const parseCurrency = (value: string): number | undefined => {
    const cleaned = value.replace(/[^0-9]/g, "");
    if (cleaned === "") return undefined;
    return parseInt(cleaned, 10);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-muted/50 p-4">
        <p className="text-sm text-muted-foreground">
          This financial information helps determine lender eligibility and
          serviceability. Approximate figures are acceptable for initial comparison.
        </p>
      </div>

      {/* Income Type */}
      <div className="space-y-2">
        <Label>Income Type</Label>
        <div className="grid gap-3 md:grid-cols-2">
          {INCOME_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              onClick={() =>
                onChange({ income_type: type.value as ScenarioFormData["income_type"] })
              }
              className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors ${
                data.income_type === type.value
                  ? "border-primary bg-primary/5"
                  : "hover:bg-muted/50"
              }`}
            >
              <span className="font-medium">{type.label}</span>
              <span className="text-xs text-muted-foreground">
                {type.description}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Employment Duration */}
      <div className="space-y-2">
        <Label htmlFor="employment_duration_months">Employment Duration</Label>
        <NumberInput
          id="employment_duration_months"
          value={data.employment_duration_months}
          onChange={(value) => onChange({ employment_duration_months: value })}
          min={0}
          max={600}
          suffix="months"
          placeholder="e.g., 24"
        />
        {data.employment_duration_months !== undefined && data.employment_duration_months >= 12 && (
          <p className="text-xs text-muted-foreground">
            ({Math.floor(data.employment_duration_months / 12)} year{Math.floor(data.employment_duration_months / 12) !== 1 ? "s" : ""}{data.employment_duration_months % 12 > 0 ? ` ${data.employment_duration_months % 12} months` : ""})
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Time in current role/business. Some lenders require minimum tenure.
        </p>
      </div>

      {/* Gross Annual Income */}
      <div className="space-y-2">
        <Label htmlFor="gross_annual_income">
          Gross Annual Income <span className="text-destructive">*</span>
        </Label>
        <CurrencyInput
          id="gross_annual_income"
          value={data.gross_annual_income}
          onChange={(value) => onChange({ gross_annual_income: value ?? 0 })}
          min={1}
          max={100000000}
          placeholder="e.g., 100,000"
          className={errors.gross_annual_income ? "border-destructive" : ""}
        />
        <p className="text-xs text-muted-foreground">
          Total annual income before tax
        </p>
        {errors.gross_annual_income && (
          <p className="text-sm text-destructive">{errors.gross_annual_income}</p>
        )}
      </div>

      {/* Deposit/Equity Row */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="deposit_amount">Deposit Amount ($)</Label>
          <Input
            id="deposit_amount"
            type="text"
            placeholder="e.g., 100,000"
            value={formatCurrency(data.deposit_amount)}
            onChange={(e) =>
              onChange({ deposit_amount: parseCurrency(e.target.value) })
            }
          />
          <p className="text-xs text-muted-foreground">
            Cash available for purchase
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="equity_amount">Equity Available ($)</Label>
          <Input
            id="equity_amount"
            type="text"
            placeholder="e.g., 200,000"
            value={formatCurrency(data.equity_amount)}
            onChange={(e) =>
              onChange({ equity_amount: parseCurrency(e.target.value) })
            }
          />
          <p className="text-xs text-muted-foreground">
            Equity from existing property (if applicable)
          </p>
        </div>
      </div>

      {/* Expenses Row */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="monthly_living_expenses">Monthly Living Expenses ($)</Label>
          <Input
            id="monthly_living_expenses"
            type="text"
            placeholder="e.g., 4,000"
            value={formatCurrency(data.monthly_living_expenses)}
            onChange={(e) =>
              onChange({ monthly_living_expenses: parseCurrency(e.target.value) })
            }
          />
          <p className="text-xs text-muted-foreground">
            Regular household expenses (utilities, groceries, etc.)
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="existing_debt_monthly">Existing Debt Payments ($)</Label>
          <Input
            id="existing_debt_monthly"
            type="text"
            placeholder="e.g., 500"
            value={formatCurrency(data.existing_debt_monthly)}
            onChange={(e) =>
              onChange({ existing_debt_monthly: parseCurrency(e.target.value) })
            }
          />
          <p className="text-xs text-muted-foreground">
            Monthly payments on other loans/credit (excluding this loan)
          </p>
        </div>
      </div>

      {/* Quick Serviceability Indicator */}
      {data.gross_annual_income > 0 && (
        <div className="rounded-lg border bg-muted/30 p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Estimated Borrowing Capacity</span>
            <span className="text-lg font-bold">
              ${Math.round(
                (data.gross_annual_income -
                  (data.monthly_living_expenses ?? 0) * 12 -
                  (data.existing_debt_monthly ?? 0) * 12) *
                  5
              ).toLocaleString()}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Rough estimate only. Actual capacity depends on lender policy.
          </p>
        </div>
      )}
    </div>
  );
}
