import {
  pgTable,
  text,
  timestamp,
  uuid,
  jsonb,
  index,
  pgEnum,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import type { InferSelectModel } from "drizzle-orm";
import { users } from "./users";
import { clientScenarios } from "./client_scenarios";
import { lenders } from "./lenders";
import type { LenderProductFeatures } from "./lender_products";

// Narrative status enum
export const narrativeStatusEnum = pgEnum("narrative_status", [
  "generating",
  "generated",
  "approved",
  "exported",
  "error",
]);

// Audio generation status enum
export const audioStatusEnum = pgEnum("audio_status", [
  "pending",
  "generating",
  "generated",
  "error",
]);

// Lender snapshot interface - captures exactly what AI saw at generation time
// Critical for audit defense - proves data accuracy at advice time
export interface LenderSnapshot {
  lender_id: string;
  lender_name: string;
  product_id: string;
  product_name: string;
  interest_rate: string;
  comparison_rate: string | null;
  fees: {
    application: string;
    annual: string;
    monthly: string;
    discharge: string;
  };
  features: LenderProductFeatures;
  commission: {
    upfront_percentage: string | null;
    trail_percentage: string | null;
  };
  typical_turnaround_days: number | null;
  snapshot_timestamp: string; // ISO timestamp
}

// RAG source tracking - for audit trail
export interface RAGSourceUsed {
  document_id: string;
  document_filename: string;
  policy_type: string;
  chunk_ids: string[];
  similarity_scores: number[];
}

// Generation metrics for performance monitoring
export interface GenerationMetrics {
  total_duration_ms: number;
  context_fetch_ms: number;
  ai_generation_ms: number;
  parsing_ms: number;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  lender_count: number;
  product_count: number;
  policy_chunks_count: number;
}

// BID Narratives table - generated audit-ready documentation
export const bidNarratives = pgTable(
  "bid_narratives",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scenario_id: uuid("scenario_id")
      .notNull()
      .references(() => clientScenarios.id, { onDelete: "cascade" }),

    // ================================================================
    // GENERATED CONTENT SECTIONS (all markdown for preview + PDF)
    // Structure follows RG 273 Record of Advice format
    // ================================================================

    // Part 1: Executive Summary (3-5 sentences, active language)
    // Explicitly states why recommendation is in client's best interest
    executive_summary: text("executive_summary").notNull(),

    // Part 2: Client Goals & Objectives table
    goals_objectives_markdown: text("goals_objectives_markdown").notNull(),

    // Part 3: Product Comparison Matrix (min 3 lenders)
    comparison_matrix_markdown: text("comparison_matrix_markdown").notNull(),

    // Part 4: Evidence of Best Interests ("Why" justification)
    // Includes exclusion logic for cheaper alternatives
    best_interests_evidence: text("best_interests_evidence").notNull(),

    // Part 5: Conflict Priority Disclosure (only if commission conflict exists)
    conflict_priority_disclosure: text("conflict_priority_disclosure"),

    // Combined full markdown for preview/export
    full_markdown: text("full_markdown").notNull(),

    // ================================================================
    // RECOMMENDATION & CONFLICT TRACKING
    // ================================================================
    recommended_lender_id: uuid("recommended_lender_id")
      .notNull()
      .references(() => lenders.id),

    // True if recommended lender has higher commission than cheapest alternative
    has_commission_conflict: boolean("has_commission_conflict")
      .default(false)
      .notNull(),

    // ================================================================
    // AUDIT TRAIL - Critical for RG 273 compliance
    // ================================================================

    // AI prompt version used (e.g., "1.0.0")
    // Allows recreation of narrative with same prompt if audited
    prompt_version: text("prompt_version").notNull(),

    // AI model used for generation
    model_used: text("model_used").notNull(),

    // Lender snapshots - EXACTLY what AI saw at generation time
    // Stored as JSONB array of LenderSnapshot objects
    lender_snapshots: jsonb("lender_snapshots")
      .$type<LenderSnapshot[]>()
      .notNull(),

    // RAG sources used - which policy documents were retrieved
    rag_sources_used: jsonb("rag_sources_used").$type<RAGSourceUsed[]>(),

    // Generation metrics for performance monitoring
    generation_metrics: jsonb("generation_metrics").$type<GenerationMetrics>(),

    // ================================================================
    // STATUS & EXPORT
    // ================================================================
    status: narrativeStatusEnum("status").default("generating").notNull(),

    // PDF export tracking
    pdf_gcs_path: text("pdf_gcs_path"),
    pdf_exported_at: timestamp("pdf_exported_at", { withTimezone: true }),

    // ================================================================
    // AUDIO NARRATION - Text-to-Speech export
    // ================================================================
    audio_status: audioStatusEnum("audio_status"),
    audio_gcs_path: text("audio_gcs_path"),
    audio_generated_at: timestamp("audio_generated_at", { withTimezone: true }),
    // Voice used for TTS (e.g., "en-US-Journey-F", "en-AU-Neural2-A")
    selected_voice: text("selected_voice"),
    // Audio generation metrics for monitoring
    audio_duration_seconds: text("audio_duration_seconds"),

    // Error tracking
    error_message: text("error_message"),
    audio_error_message: text("audio_error_message"),

    // Timestamps
    created_at: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("bid_narratives_user_id_idx").on(table.user_id),
    index("bid_narratives_scenario_id_idx").on(table.scenario_id),
    index("bid_narratives_status_idx").on(table.status),
    index("bid_narratives_created_at_idx").on(table.created_at),
    index("bid_narratives_recommended_lender_id_idx").on(
      table.recommended_lender_id
    ),
  ]
);

// Zod schemas
export const insertBidNarrativeSchema = createInsertSchema(bidNarratives);
export const selectBidNarrativeSchema = createSelectSchema(bidNarratives);

// TypeScript types
export type BidNarrative = InferSelectModel<typeof bidNarratives>;
export type NewBidNarrative = typeof bidNarratives.$inferInsert;
export type NarrativeStatus = (typeof narrativeStatusEnum.enumValues)[number];
export type AudioStatus = (typeof audioStatusEnum.enumValues)[number];
