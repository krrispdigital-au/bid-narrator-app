import {
  pgTable,
  text,
  timestamp,
  uuid,
  boolean,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { InferSelectModel } from "drizzle-orm";

// Lenders table - core lender entity for BID Narrator
export const lenders = pgTable(
  "lenders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    short_name: text("short_name").notNull(), // For comparison tables (e.g., "CBA", "ANZ")

    // BDM Contact Information
    bdm_contact_name: text("bdm_contact_name"),
    bdm_contact_email: text("bdm_contact_email"),
    bdm_contact_phone: text("bdm_contact_phone"),

    // Accreditation
    accreditation_number: text("accreditation_number"),

    // Status
    is_active: boolean("is_active").default(true).notNull(),

    // Timestamps
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("lenders_name_idx").on(table.name),
    index("lenders_is_active_idx").on(table.is_active),
  ]
);

// Zod schemas
export const insertLenderSchema = createInsertSchema(lenders);
export const selectLenderSchema = createSelectSchema(lenders);

// TypeScript types
export type Lender = InferSelectModel<typeof lenders>;
export type NewLender = typeof lenders.$inferInsert;
