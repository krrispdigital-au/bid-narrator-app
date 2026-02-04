"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CurrencyInput } from "@/components/ui/currency-input";
import { NumberInput } from "@/components/ui/number-input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Info } from "lucide-react";
import { calculateCompliantCapacity } from "@/lib/bid/serviceability";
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

  // Calculate APRA-compliant borrowing capacity
  const estimatedCapacity = data.gross_annual_income > 0
    ? calculateCompliantCapacity({
        gross_annual_income: data.gross_annual_income,
        other_income_annual: data.other_income_annual ?? 0,
        monthly_living_expenses: data.monthly_living_expenses ?? 0,
        existing_debt_monthly: data.existing_debt_monthly ?? 0,
        credit_card_limits: data.credit_card_limits ?? 0,
        dependents: data.dependents ?? 0,
        has_hecs_debt: data.has_hecs_debt ?? false,
      })
    : null;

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
          Total annual income before tax (base salary + regular bonuses)
        </p>
        {errors.gross_annual_income && (
          <p className="text-sm text-destructive">{errors.gross_annual_income}</p>
        )}
      </div>

      {/* Other Income */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="other_income_annual">Other Annual Income</Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-4 w-4 text-muted-foreground cursor-help" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p>Rental income, dividends, or other regular income. Lenders typically shade this by 20% (use only 80%).</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <CurrencyInput
          id="other_income_annual"
          value={data.other_income_annual || undefined}
          onChange={(value) => onChange({ other_income_annual: value ?? 0 })}
          min={0}
          max={10000000}
          placeholder="e.g., 15,000"
        />
        <p className="text-xs text-muted-foreground">
          Rental income, dividends, etc. (shaded at 80% for serviceability)
        </p>
      </div>

      {/* Dependents */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="dependents">Number of Dependents</Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-4 w-4 text-muted-foreground cursor-help" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p>Dependents increase the HEM (Household Expenditure Measure) benchmark used to assess your living expenses.</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <NumberInput
          id="dependents"
          value={data.dependents}
          onChange={(value) => onChange({ dependents: value ?? 0 })}
          min={0}
          max={15}
          placeholder="0"
        />
        <p className="text-xs text-muted-foreground">
          Children or other dependents you financially support
        </p>
      </div>

      {/* HECS Debt Toggle */}
      <div className="flex items-center justify-between rounded-lg border p-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Label htmlFor="has_hecs_debt" className="cursor-pointer">HECS/HELP Debt</Label>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>HECS/HELP repayments are deducted from your income based on ATO thresholds, reducing your borrowing capacity.</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          <p className="text-xs text-muted-foreground">
            Do you have an outstanding HECS/HELP student loan?
          </p>
        </div>
        <Switch
          id="has_hecs_debt"
          checked={data.has_hecs_debt}
          onCheckedChange={(checked) => onChange({ has_hecs_debt: checked })}
        />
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

      {/* Credit Card Limits */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Label htmlFor="credit_card_limits">Total Credit Card Limits ($)</Label>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Info className="h-4 w-4 text-muted-foreground cursor-help" />
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">
                <p><strong>Important:</strong> Enter the total LIMIT across all cards, not your current balance. Lenders calculate 3.8% of the limit as a monthly liability.</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <CurrencyInput
          id="credit_card_limits"
          value={data.credit_card_limits || undefined}
          onChange={(value) => onChange({ credit_card_limits: value ?? 0 })}
          min={0}
          max={500000}
          placeholder="e.g., 20,000"
        />
        <p className="text-xs text-muted-foreground">
          Combined limit of all credit cards (not balance). Lenders add 3.8% of limits to liabilities.
        </p>
      </div>

      {/* APRA-Compliant Borrowing Capacity Indicator */}
      {estimatedCapacity !== null && (
        <div className="rounded-lg border bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Estimated Borrowing Capacity</span>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-sm">
                      <p className="font-medium mb-1">Compliance Note</p>
                      <p>Estimate includes APRA 3% stress test buffer and HEM benchmarks.</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
              <span className="text-2xl font-bold text-blue-700 dark:text-blue-300">
                ${estimatedCapacity.toLocaleString()}
              </span>
            </div>
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            Includes APRA 3% stress test buffer, HEM expense floor, and 6x DTI cap. Actual capacity varies by lender.
          </p>
        </div>
      )}
    </div>
  );
}
