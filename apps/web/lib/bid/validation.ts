import { z } from "zod";

// ================================================================
// REQUIRED FEATURES SCHEMA
// ================================================================
export const requiredFeaturesSchema = z.object({
  offset_account: z.boolean(),
  redraw_facility: z.boolean(),
  split_loan: z.boolean(),
  portable: z.boolean(),
  extra_repayments: z.boolean(),
  repayment_holiday: z.boolean(),
});

export type RequiredFeaturesInput = z.infer<typeof requiredFeaturesSchema>;

// ================================================================
// CLIENT SCENARIO VALIDATION SCHEMAS
// ================================================================

// Step 1: Requirements & Objectives
export const requirementsStepSchema = z
  .object({
    loan_purpose: z
      .string()
      .min(1, "Loan purpose is required"),
    target_loan_amount: z
      .number()
      .min(10000, "Minimum loan amount is $10,000")
      .max(50000000, "Maximum loan amount is $50,000,000"),
    target_term_years: z
      .number()
      .min(1, "Minimum term is 1 year")
      .max(30, "Maximum term is 30 years"),
    repayment_preference: z.enum(["pi", "io"], {
      required_error: "Repayment preference is required",
    }),
    io_reason: z.string().optional(),
    required_features: requiredFeaturesSchema,
    future_changes: z
      .string()
      .min(1, "Future changes/intentions is required for RG 273 compliance"),
  })
  .refine(
    (data) => {
      // If IO is selected, reason is required
      if (data.repayment_preference === "io" && !data.io_reason) {
        return false;
      }
      return true;
    },
    {
      message: "Interest-only reason is required when IO is selected",
      path: ["io_reason"],
    }
  );

export type RequirementsStepInput = z.infer<typeof requirementsStepSchema>;

// Step 2: Financial Snapshot
export const financialStepSchema = z.object({
  income_type: z.enum(["payg", "self_employed", "contractor", "mixed"], {
    required_error: "Income type is required",
  }),
  employment_duration_months: z
    .number()
    .min(0, "Employment duration cannot be negative")
    .optional(),
  gross_annual_income: z
    .number()
    .min(1, "Gross annual income is required")
    .max(100000000, "Please enter a valid income"),
  // New APRA-compliant fields
  other_income_annual: z
    .number()
    .min(0, "Other income cannot be negative")
    .default(0),
  dependents: z
    .number()
    .min(0, "Number of dependents cannot be negative")
    .max(15, "Please enter a valid number of dependents")
    .default(0),
  credit_card_limits: z
    .number()
    .min(0, "Credit card limits cannot be negative")
    .max(1000000, "Please enter a valid credit limit")
    .default(0),
  has_hecs_debt: z.boolean().default(false),
  // Existing fields
  deposit_amount: z.number().min(0).optional(),
  equity_amount: z.number().min(0).optional(),
  monthly_living_expenses: z.number().min(0).optional(),
  existing_debt_monthly: z.number().min(0).optional(),
});

export type FinancialStepInput = z.infer<typeof financialStepSchema>;

// Step 3: Personal Circumstances
export const circumstancesStepSchema = z
  .object({
    residency_status: z.enum(
      ["citizen", "permanent_resident", "visa_holder", "foreign"],
      {
        required_error: "Residency status is required",
      }
    ),
    has_credit_issues: z.boolean().default(false),
    credit_issue_description: z.string().optional(),
    turnaround_urgency: z
      .enum(["urgent", "standard", "flexible"])
      .default("standard"),
    additional_circumstances: z.string().optional(),
  })
  .refine(
    (data) => {
      // If has_credit_issues is true, description is required
      if (data.has_credit_issues && !data.credit_issue_description) {
        return false;
      }
      return true;
    },
    {
      message: "Credit issue description is required when credit issues exist",
      path: ["credit_issue_description"],
    }
  );

export type CircumstancesStepInput = z.infer<typeof circumstancesStepSchema>;

// Step 4: Lender Selection
export const lenderSelectionStepSchema = z.object({
  selected_lender_ids: z
    .array(z.string().uuid())
    .min(3, "Minimum 3 lenders required for BID comparison"),
});

export type LenderSelectionStepInput = z.infer<typeof lenderSelectionStepSchema>;

// Complete Client Scenario Schema
export const clientScenarioSchema = z
  .object({
    client_reference: z.string().min(1, "Client reference is required"),
    // Cluster 1: Requirements & Objectives
    loan_purpose: z.string().min(1, "Loan purpose is required"),
    target_loan_amount: z.number().min(10000).max(50000000),
    target_term_years: z.number().min(1).max(30),
    repayment_preference: z.enum(["pi", "io"]),
    io_reason: z.string().optional(),
    required_features: requiredFeaturesSchema,
    future_changes: z.string().min(1, "Future changes is required for compliance"),
    // Cluster 2: Financial Snapshot
    income_type: z.enum(["payg", "self_employed", "contractor", "mixed"]),
    employment_duration_months: z.number().min(0).optional(),
    gross_annual_income: z.number().min(1),
    other_income_annual: z.number().min(0).default(0),
    dependents: z.number().min(0).max(15).default(0),
    credit_card_limits: z.number().min(0).default(0),
    has_hecs_debt: z.boolean().default(false),
    deposit_amount: z.number().min(0).optional(),
    equity_amount: z.number().min(0).optional(),
    monthly_living_expenses: z.number().min(0).optional(),
    existing_debt_monthly: z.number().min(0).optional(),
    // Cluster 3: Personal Circumstances
    residency_status: z.enum([
      "citizen",
      "permanent_resident",
      "visa_holder",
      "foreign",
    ]),
    has_credit_issues: z.boolean().default(false),
    credit_issue_description: z.string().optional(),
    turnaround_urgency: z.enum(["urgent", "standard", "flexible"]).default("standard"),
    additional_circumstances: z.string().optional(),
    // Cluster 4: Lender Selection
    selected_lender_ids: z.array(z.string().uuid()).min(3),
  })
  .refine(
    (data) => {
      if (data.repayment_preference === "io" && !data.io_reason) {
        return false;
      }
      return true;
    },
    {
      message: "Interest-only reason is required when IO is selected",
      path: ["io_reason"],
    }
  )
  .refine(
    (data) => {
      if (data.has_credit_issues && !data.credit_issue_description) {
        return false;
      }
      return true;
    },
    {
      message: "Credit issue description is required when credit issues exist",
      path: ["credit_issue_description"],
    }
  );

export type ClientScenarioInput = z.infer<typeof clientScenarioSchema>;

// ================================================================
// LENDER VALIDATION SCHEMAS
// ================================================================

export const lenderSchema = z.object({
  name: z.string().min(1, "Lender name is required"),
  short_name: z.string().min(1, "Short name is required").max(10, "Short name max 10 characters"),
  bdm_contact_name: z.string().optional(),
  bdm_contact_email: z.string().email("Invalid email").optional().or(z.literal("")),
  bdm_contact_phone: z.string().optional(),
  accreditation_number: z.string().optional(),
  is_active: z.boolean().default(true),
});

export type LenderInput = z.infer<typeof lenderSchema>;

// ================================================================
// LENDER PRODUCT VALIDATION SCHEMAS
// ================================================================

export const lenderProductFeaturesSchema = z.object({
  offset_account: z.boolean(),
  redraw_facility: z.boolean(),
  split_loan: z.boolean(),
  portable: z.boolean(),
  extra_repayments: z.boolean(),
  repayment_holiday: z.boolean(),
});

export const lenderProductSchema = z.object({
  lender_id: z.string().uuid("Invalid lender ID"),
  product_name: z.string().min(1, "Product name is required"),

  // Pricing
  interest_rate: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, "Invalid rate format (e.g., 6.1234)")
    .refine(
      (val) => parseFloat(val) >= 0 && parseFloat(val) <= 30,
      "Rate must be between 0% and 30%"
    ),
  comparison_rate: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, "Invalid rate format")
    .optional()
    .or(z.literal("")),

  // Fees
  application_fee: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid fee format").default("0"),
  annual_fee: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid fee format").default("0"),
  monthly_fee: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid fee format").default("0"),
  discharge_fee: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid fee format").default("0"),

  // Loan Parameters
  min_loan_amount: z.number().min(0).optional(),
  max_loan_amount: z.number().min(0).optional(),
  max_lvr: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Invalid LVR format")
    .refine(
      (val) => parseFloat(val) >= 0 && parseFloat(val) <= 100,
      "LVR must be between 0% and 100%"
    )
    .optional()
    .or(z.literal("")),

  // Types
  repayment_type: z.enum(["pi", "io", "both"]),
  loan_purpose: z.enum(["owner_occupied", "investment", "both"]),
  rate_type: z.enum(["variable", "fixed_1yr", "fixed_2yr", "fixed_3yr", "fixed_5yr"]),

  // Features
  features: lenderProductFeaturesSchema,

  // SLA
  typical_turnaround_days: z.number().min(0).optional(),

  // Commission (critical for conflict disclosure)
  upfront_commission_percentage: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, "Invalid commission format")
    .optional()
    .or(z.literal("")),
  trail_commission_percentage: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, "Invalid commission format")
    .optional()
    .or(z.literal("")),

  is_active: z.boolean().default(true),
});

export type LenderProductInput = z.infer<typeof lenderProductSchema>;

// ================================================================
// LENDER POLICY VALIDATION SCHEMAS
// ================================================================

export const lenderPolicySchema = z.object({
  lender_id: z.string().uuid("Invalid lender ID"),
  document_id: z.string().uuid("Invalid document ID"),
  policy_type: z.enum([
    "credit_guide",
    "bdm_email",
    "niche_policy",
    "product_disclosure",
    "rate_sheet",
    "other",
  ]),
  version: z.string().optional(),
});

export type LenderPolicyInput = z.infer<typeof lenderPolicySchema>;

// ================================================================
// NARRATIVE GENERATION VALIDATION
// ================================================================

export const generateNarrativeSchema = z.object({
  scenario_id: z.string().uuid("Invalid scenario ID"),
});

export type GenerateNarrativeInput = z.infer<typeof generateNarrativeSchema>;

// ================================================================
// VALIDATION HELPERS
// ================================================================

/**
 * Validates a client scenario and returns specific compliance warnings
 */
export function validateScenarioCompliance(data: Partial<ClientScenarioInput>): string[] {
  const warnings: string[] = [];

  // Check for missing future changes (critical for RG 273)
  if (!data.future_changes || data.future_changes.trim().length < 10) {
    warnings.push(
      "Warning: 'Future Changes' field is too brief. ASIC audits require detailed client intentions (e.g., 'Planning to start a family in 2 years')."
    );
  }

  // Check for at least one required feature
  const features = data.required_features;
  if (features && !Object.values(features).some((v) => v === true)) {
    warnings.push(
      "Recommendation: Select at least one required feature to strengthen the 'Best Interests' justification."
    );
  }

  // Check IO without strong reason
  if (data.repayment_preference === "io" && data.io_reason && data.io_reason.length < 20) {
    warnings.push(
      "Warning: Interest-only reason is too brief. ASIC requires clear justification for IO loans."
    );
  }

  // Check minimum lenders
  if (!data.selected_lender_ids || data.selected_lender_ids.length < 3) {
    warnings.push(
      "Error: Minimum 3 lenders required for a valid BID comparison under RG 273."
    );
  }

  return warnings;
}

/**
 * Formats currency for display
 */
export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

/**
 * Formats percentage for display
 */
export function formatPercentage(value: string | number, decimals = 2): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  return `${num.toFixed(decimals)}%`;
}
