import {
  pgTable,
  text,
  timestamp,
  uuid,
  index,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { InferSelectModel } from "drizzle-orm";
import { lenders } from "./lenders";
import { documents } from "./documents";

// Policy type enum for categorizing lender documents
export const policyTypeEnum = pgEnum("policy_type", [
  "credit_guide",
  "bdm_email",
  "niche_policy",
  "product_disclosure",
  "rate_sheet",
  "other",
]);

// Lender Policies table - links RAG documents to lenders with versioning
// This is critical for audit compliance - policies must be version-controlled
export const lenderPolicies = pgTable(
  "lender_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lender_id: uuid("lender_id")
      .notNull()
      .references(() => lenders.id, { onDelete: "cascade" }),
    document_id: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),

    // Policy categorization
    policy_type: policyTypeEnum("policy_type").notNull(),
    version: text("version"), // e.g., "v2.3" or "2024-01"

    // Version control - critical for audit trail
    // When new policy uploaded, old one is archived (is_current = false)
    is_current: boolean("is_current").default(true).notNull(),
    // Self-reference for tracking which policy replaced this one
    superseded_by: uuid("superseded_by"),

    // Effective dates - for time-based policy lookup during audits
    effective_from: timestamp("effective_from", { withTimezone: true })
      .defaultNow()
      .notNull(),
    effective_to: timestamp("effective_to", { withTimezone: true }),

    // Timestamps
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("lender_policies_lender_id_idx").on(table.lender_id),
    index("lender_policies_document_id_idx").on(table.document_id),
    index("lender_policies_is_current_idx").on(table.is_current),
    index("lender_policies_policy_type_idx").on(table.policy_type),
    index("lender_policies_effective_dates_idx").on(
      table.effective_from,
      table.effective_to
    ),
  ]
);

// Zod schemas
export const insertLenderPolicySchema = createInsertSchema(lenderPolicies);
export const selectLenderPolicySchema = createSelectSchema(lenderPolicies);

// TypeScript types
export type LenderPolicy = InferSelectModel<typeof lenderPolicies>;
export type NewLenderPolicy = typeof lenderPolicies.$inferInsert;
export type PolicyType = (typeof policyTypeEnum.enumValues)[number];
