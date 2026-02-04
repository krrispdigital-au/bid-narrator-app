"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { createScenario } from "@/app/actions/bid";
import { validateScenarioCompliance } from "@/lib/bid/validation";
import { toast } from "sonner";
import { Loader2, ChevronLeft, ChevronRight, Check, AlertTriangle } from "lucide-react";
import { RequirementsStep } from "./steps/RequirementsStep";
import { FinancialStep } from "./steps/FinancialStep";
import { CircumstancesStep } from "./steps/CircumstancesStep";
import { LenderSelectionStep } from "./steps/LenderSelectionStep";
import { ReviewStep } from "./steps/ReviewStep";
import type { Lender } from "@/lib/drizzle/schema";
import type { RequiredFeatures } from "@/lib/drizzle/schema/client_scenarios";

export type WizardStep = "requirements" | "financial" | "circumstances" | "lenders" | "review";

const STEPS: { id: WizardStep; label: string; shortLabel: string }[] = [
  { id: "requirements", label: "Requirements & Objectives", shortLabel: "Requirements" },
  { id: "financial", label: "Financial Snapshot", shortLabel: "Financial" },
  { id: "circumstances", label: "Personal Circumstances", shortLabel: "Circumstances" },
  { id: "lenders", label: "Lender Selection", shortLabel: "Lenders" },
  { id: "review", label: "Review & Submit", shortLabel: "Review" },
];

export interface ScenarioFormData {
  // Client reference
  client_reference: string;
  // Cluster 1: Requirements
  loan_purpose: string;
  target_loan_amount: number;
  target_term_years: number;
  repayment_preference: "pi" | "io";
  io_reason: string;
  required_features: RequiredFeatures;
  future_changes: string;
  // Cluster 2: Financial
  income_type: "payg" | "self_employed" | "contractor" | "mixed";
  employment_duration_months: number | undefined;
  gross_annual_income: number;
  other_income_annual: number;
  dependents: number;
  credit_card_limits: number;
  has_hecs_debt: boolean;
  deposit_amount: number | undefined;
  equity_amount: number | undefined;
  monthly_living_expenses: number | undefined;
  existing_debt_monthly: number | undefined;
  // Cluster 3: Circumstances
  residency_status: "citizen" | "permanent_resident" | "visa_holder" | "foreign";
  has_credit_issues: boolean;
  credit_issue_description: string;
  turnaround_urgency: "urgent" | "standard" | "flexible";
  additional_circumstances: string;
  // Cluster 4: Lenders
  selected_lender_ids: string[];
}

const DEFAULT_FORM_DATA: ScenarioFormData = {
  client_reference: "",
  loan_purpose: "",
  target_loan_amount: 500000,
  target_term_years: 30,
  repayment_preference: "pi",
  io_reason: "",
  required_features: {
    offset_account: false,
    redraw_facility: false,
    split_loan: false,
    portable: false,
    extra_repayments: false,
    repayment_holiday: false,
  },
  future_changes: "",
  income_type: "payg",
  employment_duration_months: undefined,
  gross_annual_income: 100000,
  other_income_annual: 0,
  dependents: 0,
  credit_card_limits: 0,
  has_hecs_debt: false,
  deposit_amount: undefined,
  equity_amount: undefined,
  monthly_living_expenses: undefined,
  existing_debt_monthly: undefined,
  residency_status: "citizen",
  has_credit_issues: false,
  credit_issue_description: "",
  turnaround_urgency: "standard",
  additional_circumstances: "",
  selected_lender_ids: [],
};

interface ScenarioWizardProps {
  lenders: Lender[];
}

export function ScenarioWizard({ lenders }: ScenarioWizardProps) {
  const router = useRouter();
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [formData, setFormData] = useState<ScenarioFormData>(DEFAULT_FORM_DATA);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const currentStep = STEPS[currentStepIndex];
  const progress = ((currentStepIndex + 1) / STEPS.length) * 100;

  const updateFormData = (updates: Partial<ScenarioFormData>) => {
    setFormData((prev) => ({ ...prev, ...updates }));
    // Clear errors for updated fields
    const clearedErrors = { ...errors };
    Object.keys(updates).forEach((key) => {
      delete clearedErrors[key];
    });
    setErrors(clearedErrors);
  };

  const validateCurrentStep = (): boolean => {
    const newErrors: Record<string, string> = {};

    switch (currentStep.id) {
      case "requirements":
        if (!formData.client_reference.trim()) {
          newErrors.client_reference = "Client reference is required";
        }
        if (!formData.loan_purpose) {
          newErrors.loan_purpose = "Loan purpose is required";
        }
        if (formData.target_loan_amount < 10000) {
          newErrors.target_loan_amount = "Minimum loan amount is $10,000";
        }
        if (!formData.future_changes.trim()) {
          newErrors.future_changes = "Future changes is required for RG 273 compliance";
        }
        if (formData.repayment_preference === "io" && !formData.io_reason.trim()) {
          newErrors.io_reason = "Interest-only reason is required";
        }
        break;

      case "financial":
        if (formData.gross_annual_income < 1) {
          newErrors.gross_annual_income = "Gross annual income is required";
        }
        break;

      case "circumstances":
        if (formData.has_credit_issues && !formData.credit_issue_description.trim()) {
          newErrors.credit_issue_description = "Please describe the credit issues";
        }
        break;

      case "lenders":
        if (formData.selected_lender_ids.length < 3) {
          newErrors.selected_lender_ids = "Select at least 3 lenders for BID comparison";
        }
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      if (currentStepIndex < STEPS.length - 1) {
        setCurrentStepIndex(currentStepIndex + 1);
      }
    }
  };

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
    }
  };

  const handleStepClick = (index: number) => {
    // Only allow going back or to completed steps
    if (index < currentStepIndex) {
      setCurrentStepIndex(index);
    }
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) return;

    // Check compliance warnings
    const warnings = validateScenarioCompliance(formData);
    const criticalWarnings = warnings.filter((w) => w.startsWith("Error:"));
    if (criticalWarnings.length > 0) {
      toast.error(criticalWarnings[0].replace("Error: ", ""));
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await createScenario({
        ...formData,
        required_features: formData.required_features,
      });

      if (result.success) {
        toast.success("Scenario created successfully");
        router.push(`/bid/${result.data.id}`);
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error("Failed to create scenario");
    } finally {
      setIsSubmitting(false);
    }
  };

  const complianceWarnings = validateScenarioCompliance(formData);

  return (
    <div className="space-y-6">
      {/* Progress Header */}
      <div className="space-y-4">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">{currentStep.label}</span>
          <span className="text-muted-foreground">
            Step {currentStepIndex + 1} of {STEPS.length}
          </span>
        </div>
        <Progress value={progress} className="h-2" />

        {/* Step Indicators */}
        <div className="flex justify-between">
          {STEPS.map((step, index) => (
            <button
              key={step.id}
              onClick={() => handleStepClick(index)}
              disabled={index > currentStepIndex}
              className={`flex items-center gap-2 text-xs transition-colors ${
                index === currentStepIndex
                  ? "text-primary font-medium"
                  : index < currentStepIndex
                    ? "text-muted-foreground hover:text-primary cursor-pointer"
                    : "text-muted-foreground/50 cursor-not-allowed"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${
                  index < currentStepIndex
                    ? "bg-primary text-primary-foreground"
                    : index === currentStepIndex
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {index < currentStepIndex ? (
                  <Check className="h-3 w-3" />
                ) : (
                  index + 1
                )}
              </div>
              <span className="hidden md:inline">{step.shortLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Compliance Warnings */}
      {currentStep.id === "review" && complianceWarnings.length > 0 && (
        <Card className="border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950">
          <CardContent className="py-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-orange-600 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium text-orange-800 dark:text-orange-200">
                  Compliance Warnings
                </p>
                <ul className="text-sm text-orange-700 dark:text-orange-300 space-y-1">
                  {complianceWarnings.map((warning, i) => (
                    <li key={i}>{warning}</li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step Content */}
      <Card>
        <CardContent className="pt-6">
          {currentStep.id === "requirements" && (
            <RequirementsStep
              data={formData}
              errors={errors}
              onChange={updateFormData}
            />
          )}
          {currentStep.id === "financial" && (
            <FinancialStep
              data={formData}
              errors={errors}
              onChange={updateFormData}
            />
          )}
          {currentStep.id === "circumstances" && (
            <CircumstancesStep
              data={formData}
              errors={errors}
              onChange={updateFormData}
            />
          )}
          {currentStep.id === "lenders" && (
            <LenderSelectionStep
              data={formData}
              errors={errors}
              onChange={updateFormData}
              lenders={lenders}
            />
          )}
          {currentStep.id === "review" && (
            <ReviewStep data={formData} lenders={lenders} />
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={handleBack}
          disabled={currentStepIndex === 0}
        >
          <ChevronLeft className="h-4 w-4 mr-2" />
          Back
        </Button>

        {currentStep.id === "review" ? (
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Create Scenario
          </Button>
        ) : (
          <Button onClick={handleNext}>
            Next
            <ChevronRight className="h-4 w-4 ml-2" />
          </Button>
        )}
      </div>
    </div>
  );
}
