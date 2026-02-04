import {
  pgTable,
  text,
  timestamp,
  uuid,
  decimal,
  integer,
  jsonb,
  index,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { InferSelectModel } from "drizzle-orm";
import { lenders } from "./lenders";

// Enums for lender products
export const repaymentTypeEnum = pgEnum("repayment_type", ["pi", "io", "both"]);
export const loanPurposeEnum = pgEnum("loan_purpose", [
  "owner_occupied",
  "investment",
  "both",
]);
export const rateTypeEnum = pgEnum("rate_type", [
  "variable",
  "fixed_1yr",
  "fixed_2yr",
  "fixed_3yr",
  "fixed_5yr",
]);

// Product features interface for JSONB storage
export interface LenderProductFeatures {
  offset_account: boolean;
  redraw_facility: boolean;
  split_loan: boolean;
  portable: boolean;
  extra_repayments: boolean;
  repayment_holiday: boolean;
}

// Default features
export const DEFAULT_PRODUCT_FEATURES: LenderProductFeatures = {
  offset_account: false,
  redraw_facility: false,
  split_loan: false,
  portable: false,
  extra_repayments: false,
  repayment_holiday: false,
};

// Lender Products table - real-time pricing layer
export const lenderProducts = pgTable(
  "lender_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lender_id: uuid("lender_id")
      .notNull()
      .references(() => lenders.id, { onDelete: "cascade" }),
    product_name: text("product_name").notNull(),

    // Pricing - using decimal for precision with rates
    interest_rate: decimal("interest_rate", { precision: 5, scale: 4 }).notNull(), // e.g., 6.1234%
    comparison_rate: decimal("comparison_rate", { precision: 5, scale: 4 }),

    // Fees
    application_fee: decimal("application_fee", { precision: 10, scale: 2 }).default("0"),
    annual_fee: decimal("annual_fee", { precision: 10, scale: 2 }).default("0"),
    monthly_fee: decimal("monthly_fee", { precision: 10, scale: 2 }).default("0"),
    discharge_fee: decimal("discharge_fee", { precision: 10, scale: 2 }).default("0"),

    // Loan Parameters
    min_loan_amount: integer("min_loan_amount"),
    max_loan_amount: integer("max_loan_amount"),
    max_lvr: decimal("max_lvr", { precision: 5, scale: 2 }), // e.g., 80.00%

    // Types
    repayment_type: repaymentTypeEnum("repayment_type").notNull(),
    loan_purpose: loanPurposeEnum("loan_purpose").notNull(),
    rate_type: rateTypeEnum("rate_type").notNull(),

    // Features stored as JSONB for flexibility
    features: jsonb("features").$type<LenderProductFeatures>().default(DEFAULT_PRODUCT_FEATURES),

    // SLA / Turnaround
    typical_turnaround_days: integer("typical_turnaround_days"),

    // Commission (for conflict disclosure - critical for RG 273 compliance)
    upfront_commission_percentage: decimal("upfront_commission_percentage", {
      precision: 5,
      scale: 4,
    }),
    trail_commission_percentage: decimal("trail_commission_percentage", {
      precision: 5,
      scale: 4,
    }),

    // Product status
    is_active: boolean("is_active").default(true).notNull(),

    // Effective dates for version control
    effective_from: timestamp("effective_from", { withTimezone: true })
      .defaultNow()
      .notNull(),
    effective_to: timestamp("effective_to", { withTimezone: true }),

    // Timestamps
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("lender_products_lender_id_idx").on(table.lender_id),
    index("lender_products_rate_type_idx").on(table.rate_type),
    index("lender_products_loan_purpose_idx").on(table.loan_purpose),
    index("lender_products_repayment_type_idx").on(table.repayment_type),
    index("lender_products_effective_dates_idx").on(
      table.effective_from,
      table.effective_to
    ),
    index("lender_products_is_active_idx").on(table.is_active),
  ]
);

// Zod schemas
export const insertLenderProductSchema = createInsertSchema(lenderProducts);
export const selectLenderProductSchema = createSelectSchema(lenderProducts);

// TypeScript types
export type LenderProduct = InferSelectModel<typeof lenderProducts>;
export type NewLenderProduct = typeof lenderProducts.$inferInsert;
export type RepaymentType = (typeof repaymentTypeEnum.enumValues)[number];
export type LoanPurpose = (typeof loanPurposeEnum.enumValues)[number];
export type RateType = (typeof rateTypeEnum.enumValues)[number];
