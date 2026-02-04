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
  decimal,
} from "drizzle-orm/pg-core";
import type { InferSelectModel } from "drizzle-orm";

// CDR Bank identifiers
export const cdrBankEnum = pgEnum("cdr_bank", [
  "cba",
  "nab",
  "westpac",
  "anz",
  "macquarie",
]);

// Sync status enum
export const cdrSyncStatusEnum = pgEnum("cdr_sync_status", [
  "success",
  "partial",
  "failed",
  "version_mismatch",
]);

// CDR Sync Log - tracks each sync attempt
export const cdrSyncLogs = pgTable(
  "cdr_sync_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bank: cdrBankEnum("bank").notNull(),

    // Sync metadata
    sync_started_at: timestamp("sync_started_at", { withTimezone: true }).notNull(),
    sync_completed_at: timestamp("sync_completed_at", { withTimezone: true }),
    status: cdrSyncStatusEnum("status").notNull(),

    // Version negotiation
    requested_version: text("requested_version").notNull(),
    actual_version: text("actual_version"),
    min_supported_version: text("min_supported_version"),
    max_supported_version: text("max_supported_version"),

    // Results
    products_fetched: integer("products_fetched").default(0),
    products_created: integer("products_created").default(0),
    products_updated: integer("products_updated").default(0),

    // Errors
    error_code: text("error_code"),
    error_message: text("error_message"),

    // Response metadata
    response_headers: jsonb("response_headers").$type<Record<string, string>>(),

    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("cdr_sync_logs_bank_idx").on(table.bank),
    index("cdr_sync_logs_status_idx").on(table.status),
    index("cdr_sync_logs_started_at_idx").on(table.sync_started_at),
  ]
);

// CDR Bank Health - current status of each bank connection
export const cdrBankHealth = pgTable(
  "cdr_bank_health",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bank: cdrBankEnum("bank").notNull().unique(),

    // Connection status
    is_healthy: boolean("is_healthy").default(false).notNull(),
    last_successful_sync: timestamp("last_successful_sync", { withTimezone: true }),
    last_sync_attempt: timestamp("last_sync_attempt", { withTimezone: true }),
    consecutive_failures: integer("consecutive_failures").default(0).notNull(),

    // Current API version in use
    current_api_version: text("current_api_version"),

    // Data freshness
    products_count: integer("products_count").default(0),
    last_rate_change: timestamp("last_rate_change", { withTimezone: true }),

    // Latency tracking
    avg_response_time_ms: integer("avg_response_time_ms"),

    updated_at: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("cdr_bank_health_bank_idx").on(table.bank),
    index("cdr_bank_health_is_healthy_idx").on(table.is_healthy),
  ]
);

// CDR Rate Change Alerts - tracks rate/fee changes for alerting
export const cdrRateAlerts = pgTable(
  "cdr_rate_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),

    // Reference
    bank: cdrBankEnum("bank").notNull(),
    product_id: uuid("product_id"),
    product_name: text("product_name").notNull(),

    // Change details
    change_type: text("change_type").notNull(), // "rate" | "fee" | "feature"
    field_changed: text("field_changed").notNull(),
    old_value: text("old_value"),
    new_value: text("new_value"),
    change_percentage: decimal("change_percentage", { precision: 10, scale: 4 }),

    // Alert status
    alert_sent: boolean("alert_sent").default(false).notNull(),
    alert_sent_at: timestamp("alert_sent_at", { withTimezone: true }),
    acknowledged: boolean("acknowledged").default(false).notNull(),
    acknowledged_by: uuid("acknowledged_by"),
    acknowledged_at: timestamp("acknowledged_at", { withTimezone: true }),

    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("cdr_rate_alerts_bank_idx").on(table.bank),
    index("cdr_rate_alerts_alert_sent_idx").on(table.alert_sent),
    index("cdr_rate_alerts_acknowledged_idx").on(table.acknowledged),
    index("cdr_rate_alerts_created_at_idx").on(table.created_at),
  ]
);

// TypeScript types
export type CdrSyncLog = InferSelectModel<typeof cdrSyncLogs>;
export type CdrBankHealth = InferSelectModel<typeof cdrBankHealth>;
export type CdrRateAlert = InferSelectModel<typeof cdrRateAlerts>;
export type CdrBank = (typeof cdrBankEnum.enumValues)[number];
export type CdrSyncStatus = (typeof cdrSyncStatusEnum.enumValues)[number];
