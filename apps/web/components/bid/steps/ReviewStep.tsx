"use client";

import { Badge } from "@/components/ui/badge";
import { Check, X } from "lucide-react";
import type { ScenarioFormData } from "../ScenarioWizard";
import type { Lender } from "@/lib/drizzle/schema";
import type { RequiredFeatures } from "@/lib/drizzle/schema/client_scenarios";

interface ReviewStepProps {
  data: ScenarioFormData;
  lenders: Lender[];
}

const LOAN_PURPOSE_LABELS: Record<string, string> = {
  purchase_owner_occupied: "Purchase - Owner Occupied",
  purchase_investment: "Purchase - Investment",
  refinance_owner_occupied: "Refinance - Owner Occupied",
  refinance_investment: "Refinance - Investment",
  construction: "Construction",
  equity_release: "Equity Release",
  debt_consolidation: "Debt Consolidation",
};

const INCOME_TYPE_LABELS: Record<string, string> = {
  payg: "PAYG Employee",
  self_employed: "Self-Employed",
  contractor: "Contractor",
  mixed: "Mixed Income",
};

const RESIDENCY_LABELS: Record<string, string> = {
  citizen: "Australian Citizen",
  permanent_resident: "Permanent Resident",
  visa_holder: "Visa Holder",
  foreign: "Foreign National",
};

const URGENCY_LABELS: Record<string, string> = {
  urgent: "Urgent (1-2 weeks)",
  standard: "Standard (2-4 weeks)",
  flexible: "Flexible (no pressure)",
};

const FEATURE_LABELS: Record<keyof RequiredFeatures, string> = {
  offset_account: "Offset Account",
  redraw_facility: "Redraw Facility",
  split_loan: "Split Loan",
  portable: "Portable",
  extra_repayments: "Extra Repayments",
  repayment_holiday: "Repayment Holiday",
};

function SectionHeader({ title }: { title: string }) {
  return (
    <h3 className="font-semibold text-sm uppercase tracking-wide text-muted-foreground border-b pb-2 mb-3">
      {title}
    </h3>
  );
}

function DataRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string | React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? "font-medium" : ""}>{value}</span>
    </div>
  );
}

export function ReviewStep({ data, lenders }: ReviewStepProps) {
  const selectedLendersList = lenders.filter((l) =>
    data.selected_lender_ids.includes(l.id)
  );

  const enabledFeatures = (
    Object.keys(data.required_features) as (keyof RequiredFeatures)[]
  ).filter((key) => data.required_features[key]);

  return (
    <div className="space-y-6">
      <div className="rounded-lg bg-muted/50 p-4">
        <p className="text-sm">
          Review the scenario details below before submitting. Once submitted, a
          BID narrative will be generated comparing the selected lenders.
        </p>
      </div>

      {/* Requirements Section */}
      <div className="rounded-lg border p-4">
        <SectionHeader title="Requirements & Objectives" />
        <div className="space-y-1">
          <DataRow
            label="Client Reference"
            value={data.client_reference}
            highlight
          />
          <DataRow
            label="Loan Purpose"
            value={LOAN_PURPOSE_LABELS[data.loan_purpose] || data.loan_purpose}
          />
          <DataRow
            label="Target Loan Amount"
            value={`$${data.target_loan_amount.toLocaleString()}`}
            highlight
          />
          <DataRow label="Loan Term" value={`${data.target_term_years} years`} />
          <DataRow
            label="Repayment Type"
            value={data.repayment_preference === "pi" ? "Principal & Interest" : "Interest Only"}
          />
          {data.repayment_preference === "io" && (
            <DataRow
              label="IO Justification"
              value={
                <span className="max-w-xs text-right text-sm truncate">
                  {data.io_reason}
                </span>
              }
            />
          )}
        </div>

        {/* Features */}
        <div className="mt-4">
          <span className="text-muted-foreground">Required Features:</span>
          <div className="flex flex-wrap gap-2 mt-2">
            {enabledFeatures.length > 0 ? (
              enabledFeatures.map((feature) => (
                <Badge key={feature} variant="secondary">
                  <Check className="h-3 w-3 mr-1" />
                  {FEATURE_LABELS[feature]}
                </Badge>
              ))
            ) : (
              <span className="text-sm text-muted-foreground italic">
                No specific features required
              </span>
            )}
          </div>
        </div>

        {/* Future Changes */}
        <div className="mt-4 pt-3 border-t">
          <span className="text-muted-foreground">Future Plans:</span>
          <p className="mt-1 text-sm bg-muted/50 rounded p-2">
            {data.future_changes}
          </p>
        </div>
      </div>

      {/* Financial Section */}
      <div className="rounded-lg border p-4">
        <SectionHeader title="Financial Snapshot" />
        <div className="space-y-1">
          <DataRow
            label="Income Type"
            value={INCOME_TYPE_LABELS[data.income_type]}
          />
          {data.employment_duration_months !== undefined && (
            <DataRow
              label="Employment Duration"
              value={
                data.employment_duration_months >= 12
                  ? `${Math.floor(data.employment_duration_months / 12)} years ${data.employment_duration_months % 12} months`
                  : `${data.employment_duration_months} months`
              }
            />
          )}
          <DataRow
            label="Gross Annual Income"
            value={`$${data.gross_annual_income.toLocaleString()}`}
            highlight
          />
          {data.deposit_amount !== undefined && (
            <DataRow
              label="Deposit Amount"
              value={`$${data.deposit_amount.toLocaleString()}`}
            />
          )}
          {data.equity_amount !== undefined && (
            <DataRow
              label="Equity Available"
              value={`$${data.equity_amount.toLocaleString()}`}
            />
          )}
          {data.monthly_living_expenses !== undefined && (
            <DataRow
              label="Monthly Expenses"
              value={`$${data.monthly_living_expenses.toLocaleString()}`}
            />
          )}
          {data.existing_debt_monthly !== undefined && (
            <DataRow
              label="Existing Debt Payments"
              value={`$${data.existing_debt_monthly.toLocaleString()}/month`}
            />
          )}
        </div>
      </div>

      {/* Circumstances Section */}
      <div className="rounded-lg border p-4">
        <SectionHeader title="Personal Circumstances" />
        <div className="space-y-1">
          <DataRow
            label="Residency Status"
            value={RESIDENCY_LABELS[data.residency_status]}
          />
          <DataRow
            label="Credit Issues"
            value={
              data.has_credit_issues ? (
                <Badge variant="destructive">Yes</Badge>
              ) : (
                <Badge variant="secondary">
                  <Check className="h-3 w-3 mr-1" />
                  No
                </Badge>
              )
            }
          />
          {data.has_credit_issues && data.credit_issue_description && (
            <div className="mt-2 pt-2 border-t">
              <span className="text-muted-foreground text-sm">Credit Issues:</span>
              <p className="mt-1 text-sm bg-orange-50 dark:bg-orange-950/30 rounded p-2">
                {data.credit_issue_description}
              </p>
            </div>
          )}
          <DataRow
            label="Turnaround Urgency"
            value={URGENCY_LABELS[data.turnaround_urgency]}
          />
        </div>

        {data.additional_circumstances && (
          <div className="mt-4 pt-3 border-t">
            <span className="text-muted-foreground">Additional Notes:</span>
            <p className="mt-1 text-sm bg-muted/50 rounded p-2">
              {data.additional_circumstances}
            </p>
          </div>
        )}
      </div>

      {/* Lenders Section */}
      <div className="rounded-lg border p-4">
        <SectionHeader title="Lenders for Comparison" />
        <div className="flex items-center gap-2 mb-3">
          <Badge variant="default">{selectedLendersList.length} lenders</Badge>
          <span className="text-sm text-muted-foreground">
            will be compared in the narrative
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {selectedLendersList.map((lender) => (
            <Badge key={lender.id} variant="outline" className="py-1.5">
              {lender.name}
            </Badge>
          ))}
        </div>
      </div>

      {/* Submit Info */}
      <div className="rounded-lg bg-green-50 dark:bg-green-950/30 p-4">
        <p className="text-sm text-green-800 dark:text-green-200">
          <strong>Ready to submit.</strong> Click &quot;Create Scenario&quot; to
          save this scenario and proceed to narrative generation.
        </p>
      </div>
    </div>
  );
}
