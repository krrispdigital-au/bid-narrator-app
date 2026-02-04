import {
  pgTable,
  text,
  timestamp,
  uuid,
  integer,
  jsonb,
  index,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { InferSelectModel } from "drizzle-orm";
import { users } from "./users";

// Enums for client scenarios
export const incomeTypeEnum = pgEnum("income_type", [
  "payg",
  "self_employed",
  "contractor",
  "mixed",
]);

export const residencyStatusEnum = pgEnum("residency_status", [
  "citizen",
  "permanent_resident",
  "visa_holder",
  "foreign",
]);

export const scenarioStatusEnum = pgEnum("scenario_status", [
  "draft",
  "submitted",
  "generating",
  "narrative_generated",
  "error",
]);

export const turnaroundUrgencyEnum = pgEnum("turnaround_urgency", [
  "urgent",
  "standard",
  "flexible",
]);

// Required features interface - matches lender product features
export interface RequiredFeatures {
  offset_account: boolean;
  redraw_facility: boolean;
  split_loan: boolean;
  portable: boolean;
  extra_repayments: boolean;
  repayment_holiday: boolean;
}

// Default required features (all false)
export const DEFAULT_REQUIRED_FEATURES: RequiredFeatures = {
  offset_account: false,
  redraw_facility: false,
  split_loan: false,
  portable: false,
  extra_repayments: false,
  repayment_holiday: false,
};

// Client Scenarios table - stores all 4 clusters of client data
export const clientScenarios = pgTable(
  "client_scenarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // Client identification (de-identified - internal reference only)
    client_reference: text("client_reference").notNull(),

    // ================================================================
    // CLUSTER 1: Requirements & Objectives (The "Why")
    // Most scrutinized in ASIC audits - captures client intent
    // ================================================================
    loan_purpose: text("loan_purpose").notNull(), // "Purchase - Owner Occupied", "Refinance - Investment", etc.
    target_loan_amount: integer("target_loan_amount").notNull(),
    target_term_years: integer("target_term_years").notNull(),
    repayment_preference: text("repayment_preference").notNull(), // "pi" or "io"
    io_reason: text("io_reason"), // Required if IO selected - explains why IO is appropriate

    // Required features (critical for "better off" test)
    required_features: jsonb("required_features")
      .$type<RequiredFeatures>()
      .default(DEFAULT_REQUIRED_FEATURES)
      .notNull(),

    // Future changes - CRITICAL for RG 273 compliance
    // Must capture: "Planning a family", "Retiring soon", "Expecting inheritance"
    future_changes: text("future_changes"),

    // ================================================================
    // CLUSTER 2: Financial Snapshot (The "Capacity")
    // Used to justify why certain lenders were excluded
    // ================================================================
    income_type: incomeTypeEnum("income_type").notNull(),
    employment_duration_months: integer("employment_duration_months"),
    gross_annual_income: integer("gross_annual_income").notNull(),
    deposit_amount: integer("deposit_amount"),
    equity_amount: integer("equity_amount"),
    monthly_living_expenses: integer("monthly_living_expenses"),
    existing_debt_monthly: integer("existing_debt_monthly"),

    // ================================================================
    // CLUSTER 3: Personal Circumstances (The "Fit")
    // Affects lender eligibility (visa restrictions, credit issues)
    // ================================================================
    residency_status: residencyStatusEnum("residency_status").notNull(),
    has_credit_issues: boolean("has_credit_issues").default(false),
    credit_issue_description: text("credit_issue_description"),

    // Turnaround urgency - can justify excluding cheaper but slower lenders
    turnaround_urgency: turnaroundUrgencyEnum("turnaround_urgency").default("standard"),
    additional_circumstances: text("additional_circumstances"),

    // ================================================================
    // CLUSTER 4: Comparison Data (The "Market Reality")
    // Minimum 3 lenders required for valid BID comparison
    // ================================================================
    selected_lender_ids: jsonb("selected_lender_ids")
      .$type<string[]>()
      .default([])
      .notNull(),

    // Status tracking
    status: scenarioStatusEnum("status").default("draft").notNull(),

    // Timestamps
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("client_scenarios_user_id_idx").on(table.user_id),
    index("client_scenarios_status_idx").on(table.status),
    index("client_scenarios_created_at_idx").on(table.created_at),
  ]
);

// Zod schemas
export const insertClientScenarioSchema = createInsertSchema(clientScenarios);
export const selectClientScenarioSchema = createSelectSchema(clientScenarios);

// TypeScript types
export type ClientScenario = InferSelectModel<typeof clientScenarios>;
export type NewClientScenario = typeof clientScenarios.$inferInsert;
export type IncomeType = (typeof incomeTypeEnum.enumValues)[number];
export type ResidencyStatus = (typeof residencyStatusEnum.enumValues)[number];
export type ScenarioStatus = (typeof scenarioStatusEnum.enumValues)[number];
export type TurnaroundUrgency = (typeof turnaroundUrgencyEnum.enumValues)[number];
