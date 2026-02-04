CREATE TYPE "public"."audio_status" AS ENUM('pending', 'generating', 'generated', 'error');--> statement-breakpoint
ALTER TYPE "public"."cdr_bank" ADD VALUE 'anz' BEFORE 'macquarie';--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "audio_status" "audio_status";--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "audio_gcs_path" text;--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "audio_generated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "selected_voice" text;--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "audio_duration_seconds" text;--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD COLUMN "audio_error_message" text;