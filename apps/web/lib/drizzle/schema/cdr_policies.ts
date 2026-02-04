import {
  pgTable,
  text,
  timestamp,
  uuid,
  index,
  pgEnum,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { InferSelectModel } from "drizzle-orm";
import { cdrBankEnum } from "./cdr_sync";

// CDR Policy type enum - maps to CDR additionalInformation fields
export const cdrPolicyTypeEnum = pgEnum("cdr_policy_type", [
  "overview",           // overviewUri - Product overview/summary
  "terms",              // termsUri - Terms and conditions
  "eligibility",        // eligibilityUri - Eligibility criteria
  "fees_and_pricing",   // feesAndPricingUri - Fee schedule
  "bundle",             // bundleUri - Bundle information
  "application",        // applicationUri - Application process
]);

// CDR-sourced policies - real-time links from bank APIs
export const cdrPolicies = pgTable(
  "cdr_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // Bank and product reference
    bank: cdrBankEnum("bank").notNull(),
    external_product_id: text("external_product_id").notNull(),
    product_name: text("product_name").notNull(),

    // Policy type and URL
    policy_type: cdrPolicyTypeEnum("policy_type").notNull(),
    policy_url: text("policy_url").notNull(),

    // Display info
    title: text("title").notNull(), // e.g., "CBA Basic Home Loan - Terms & Conditions"

    // Tracking
    is_active: boolean("is_active").default(true).notNull(),
    last_verified_at: timestamp("last_verified_at", { withTimezone: true }),
    last_http_status: text("last_http_status"), // "200", "404", etc.

    // CDR metadata
    cdr_last_updated: timestamp("cdr_last_updated", { withTimezone: true }),

    // Timestamps
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("cdr_policies_bank_idx").on(table.bank),
    index("cdr_policies_product_id_idx").on(table.external_product_id),
    index("cdr_policies_policy_type_idx").on(table.policy_type),
    index("cdr_policies_is_active_idx").on(table.is_active),
    // Unique constraint: one policy type per product
    index("cdr_policies_unique_idx").on(
      table.bank,
      table.external_product_id,
      table.policy_type
    ),
  ]
);

// CDR Policy sync log - tracks when policies were synced
export const cdrPolicySyncLogs = pgTable(
  "cdr_policy_sync_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bank: cdrBankEnum("bank").notNull(),

    // Sync results
    policies_found: text("policies_found").notNull().default("0"),
    policies_created: text("policies_created").notNull().default("0"),
    policies_updated: text("policies_updated").notNull().default("0"),
    policies_deactivated: text("policies_deactivated").notNull().default("0"),

    // Status
    status: text("status").notNull(), // "success", "partial", "failed"
    error_message: text("error_message"),

    // Duration
    sync_started_at: timestamp("sync_started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    sync_completed_at: timestamp("sync_completed_at", { withTimezone: true }),
  },
  (table) => [
    index("cdr_policy_sync_logs_bank_idx").on(table.bank),
    index("cdr_policy_sync_logs_started_at_idx").on(table.sync_started_at),
  ]
);

// Zod schemas
export const insertCdrPolicySchema = createInsertSchema(cdrPolicies);
export const selectCdrPolicySchema = createSelectSchema(cdrPolicies);

// TypeScript types
export type CdrPolicy = InferSelectModel<typeof cdrPolicies>;
export type NewCdrPolicy = typeof cdrPolicies.$inferInsert;
export type CdrPolicyType = (typeof cdrPolicyTypeEnum.enumValues)[number];

export type CdrPolicySyncLog = InferSelectModel<typeof cdrPolicySyncLogs>;
export type NewCdrPolicySyncLog = typeof cdrPolicySyncLogs.$inferInsert;
