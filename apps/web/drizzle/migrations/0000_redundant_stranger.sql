DO $$ BEGIN CREATE TYPE "public"."narrative_status" AS ENUM('generating', 'generated', 'approved', 'exported', 'error'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."income_type" AS ENUM('payg', 'self_employed', 'contractor', 'mixed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."residency_status" AS ENUM('citizen', 'permanent_resident', 'visa_holder', 'foreign'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."scenario_status" AS ENUM('draft', 'submitted', 'generating', 'narrative_generated', 'error'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."turnaround_urgency" AS ENUM('urgent', 'standard', 'flexible'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."document_processing_job_status" AS ENUM('pending', 'processing', 'processed', 'error', 'retry_pending', 'cancelled', 'partially_processed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."document_status" AS ENUM('uploading', 'processing', 'completed', 'error'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."file_category" AS ENUM('documents', 'images', 'videos', 'audio'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."message_sender" AS ENUM('user', 'assistant'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."message_status" AS ENUM('success', 'error'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."loan_purpose" AS ENUM('owner_occupied', 'investment', 'both'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."rate_type" AS ENUM('variable', 'fixed_1yr', 'fixed_2yr', 'fixed_3yr', 'fixed_5yr'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."repayment_type" AS ENUM('pi', 'io', 'both'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN CREATE TYPE "public"."policy_type" AS ENUM('credit_guide', 'bdm_email', 'niche_policy', 'product_disclosure', 'rate_sheet', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE TABLE "bid_narratives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"executive_summary" text NOT NULL,
	"goals_objectives_markdown" text NOT NULL,
	"comparison_matrix_markdown" text NOT NULL,
	"best_interests_evidence" text NOT NULL,
	"conflict_priority_disclosure" text,
	"full_markdown" text NOT NULL,
	"recommended_lender_id" uuid NOT NULL,
	"has_commission_conflict" boolean DEFAULT false NOT NULL,
	"prompt_version" text NOT NULL,
	"model_used" text NOT NULL,
	"lender_snapshots" jsonb NOT NULL,
	"rag_sources_used" jsonb,
	"status" "narrative_status" DEFAULT 'generating' NOT NULL,
	"pdf_gcs_path" text,
	"pdf_exported_at" timestamp with time zone,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_scenarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"client_reference" text NOT NULL,
	"loan_purpose" text NOT NULL,
	"target_loan_amount" integer NOT NULL,
	"target_term_years" integer NOT NULL,
	"repayment_preference" text NOT NULL,
	"io_reason" text,
	"required_features" jsonb DEFAULT '{"offset_account":false,"redraw_facility":false,"split_loan":false,"portable":false,"extra_repayments":false,"repayment_holiday":false}'::jsonb NOT NULL,
	"future_changes" text,
	"income_type" "income_type" NOT NULL,
	"employment_duration_months" integer,
	"gross_annual_income" integer NOT NULL,
	"deposit_amount" integer,
	"equity_amount" integer,
	"monthly_living_expenses" integer,
	"existing_debt_monthly" integer,
	"residency_status" "residency_status" NOT NULL,
	"has_credit_issues" boolean DEFAULT false,
	"credit_issue_description" text,
	"turnaround_urgency" "turnaround_urgency" DEFAULT 'standard',
	"additional_circumstances" text,
	"selected_lender_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "scenario_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"content" text NOT NULL,
	"context" text,
	"chunk_index" integer NOT NULL,
	"metadata" jsonb NOT NULL,
	"text_embedding" vector(768),
	"multimodal_embedding" vector(1408),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_processing_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"status" "document_processing_job_status" DEFAULT 'pending' NOT NULL,
	"processing_stage" text DEFAULT 'pending' NOT NULL,
	"file_size" bigint,
	"file_type" text NOT NULL,
	"file_path" text NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"processing_started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_processing_jobs_file_path_unique" UNIQUE("file_path")
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"filename" text NOT NULL,
	"original_filename" text NOT NULL,
	"file_size" integer NOT NULL,
	"mime_type" text NOT NULL,
	"file_category" "file_category" NOT NULL,
	"gcs_bucket" text NOT NULL,
	"gcs_path" text NOT NULL,
	"status" "document_status" DEFAULT 'uploading' NOT NULL,
	"chunk_count" integer DEFAULT 0,
	"processing_error" text,
	"processing_metadata" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "documents_gcs_path_unique" UNIQUE("gcs_path")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender" "message_sender" NOT NULL,
	"content" text NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb,
	"status" "message_status" DEFAULT 'success' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"full_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"stripe_customer_id" text,
	"role" text DEFAULT 'member' NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lenders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"bdm_contact_name" text,
	"bdm_contact_email" text,
	"bdm_contact_phone" text,
	"accreditation_number" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lender_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lender_id" uuid NOT NULL,
	"product_name" text NOT NULL,
	"interest_rate" numeric(5, 4) NOT NULL,
	"comparison_rate" numeric(5, 4),
	"application_fee" numeric(10, 2) DEFAULT '0',
	"annual_fee" numeric(10, 2) DEFAULT '0',
	"monthly_fee" numeric(10, 2) DEFAULT '0',
	"discharge_fee" numeric(10, 2) DEFAULT '0',
	"min_loan_amount" integer,
	"max_loan_amount" integer,
	"max_lvr" numeric(5, 2),
	"repayment_type" "repayment_type" NOT NULL,
	"loan_purpose" "loan_purpose" NOT NULL,
	"rate_type" "rate_type" NOT NULL,
	"features" jsonb DEFAULT '{"offset_account":false,"redraw_facility":false,"split_loan":false,"portable":false,"extra_repayments":false,"repayment_holiday":false}'::jsonb,
	"typical_turnaround_days" integer,
	"upfront_commission_percentage" numeric(5, 4),
	"trail_commission_percentage" numeric(5, 4),
	"is_active" boolean DEFAULT true NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lender_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lender_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"policy_type" "policy_type" NOT NULL,
	"version" text,
	"is_current" boolean DEFAULT true NOT NULL,
	"superseded_by" uuid,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD CONSTRAINT "bid_narratives_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD CONSTRAINT "bid_narratives_scenario_id_client_scenarios_id_fk" FOREIGN KEY ("scenario_id") REFERENCES "public"."client_scenarios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_narratives" ADD CONSTRAINT "bid_narratives_recommended_lender_id_lenders_id_fk" FOREIGN KEY ("recommended_lender_id") REFERENCES "public"."lenders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_scenarios" ADD CONSTRAINT "client_scenarios_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_processing_jobs" ADD CONSTRAINT "document_processing_jobs_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_usage_events" ADD CONSTRAINT "user_usage_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lender_products" ADD CONSTRAINT "lender_products_lender_id_lenders_id_fk" FOREIGN KEY ("lender_id") REFERENCES "public"."lenders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lender_policies" ADD CONSTRAINT "lender_policies_lender_id_lenders_id_fk" FOREIGN KEY ("lender_id") REFERENCES "public"."lenders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lender_policies" ADD CONSTRAINT "lender_policies_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lender_policies" ADD CONSTRAINT "lender_policies_superseded_by_lender_policies_id_fk" FOREIGN KEY ("superseded_by") REFERENCES "public"."lender_policies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bid_narratives_user_id_idx" ON "bid_narratives" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "bid_narratives_scenario_id_idx" ON "bid_narratives" USING btree ("scenario_id");--> statement-breakpoint
CREATE INDEX "bid_narratives_status_idx" ON "bid_narratives" USING btree ("status");--> statement-breakpoint
CREATE INDEX "bid_narratives_created_at_idx" ON "bid_narratives" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "bid_narratives_recommended_lender_id_idx" ON "bid_narratives" USING btree ("recommended_lender_id");--> statement-breakpoint
CREATE INDEX "client_scenarios_user_id_idx" ON "client_scenarios" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "client_scenarios_status_idx" ON "client_scenarios" USING btree ("status");--> statement-breakpoint
CREATE INDEX "client_scenarios_created_at_idx" ON "client_scenarios" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "document_chunks_user_id_idx" ON "document_chunks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "document_chunks_document_id_idx" ON "document_chunks" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "document_chunks_text_embedding_idx" ON "document_chunks" USING hnsw ("text_embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "document_chunks_multimodal_embedding_idx" ON "document_chunks" USING hnsw ("multimodal_embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "document_processing_jobs_document_id_idx" ON "document_processing_jobs" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "document_processing_jobs_status_idx" ON "document_processing_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "document_processing_jobs_updated_at_idx" ON "document_processing_jobs" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "document_processing_jobs_status_updated_at_idx" ON "document_processing_jobs" USING btree ("status","updated_at");--> statement-breakpoint
CREATE INDEX "documents_user_id_idx" ON "documents" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "documents_status_idx" ON "documents" USING btree ("status");--> statement-breakpoint
CREATE INDEX "documents_file_category_idx" ON "documents" USING btree ("file_category");--> statement-breakpoint
CREATE INDEX "documents_created_at_idx" ON "documents" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "conversation_id_idx" ON "messages" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "messages_attachments_gin_idx" ON "messages" USING gin ("attachments");--> statement-breakpoint
CREATE INDEX "messages_status_idx" ON "messages" USING btree ("status");--> statement-breakpoint
CREATE INDEX "role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "idx_user_usage_events_user_id_type_time" ON "user_usage_events" USING btree ("user_id","event_type","created_at");--> statement-breakpoint
CREATE INDEX "lenders_name_idx" ON "lenders" USING btree ("name");--> statement-breakpoint
CREATE INDEX "lenders_is_active_idx" ON "lenders" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "lender_products_lender_id_idx" ON "lender_products" USING btree ("lender_id");--> statement-breakpoint
CREATE INDEX "lender_products_rate_type_idx" ON "lender_products" USING btree ("rate_type");--> statement-breakpoint
CREATE INDEX "lender_products_loan_purpose_idx" ON "lender_products" USING btree ("loan_purpose");--> statement-breakpoint
CREATE INDEX "lender_products_repayment_type_idx" ON "lender_products" USING btree ("repayment_type");--> statement-breakpoint
CREATE INDEX "lender_products_effective_dates_idx" ON "lender_products" USING btree ("effective_from","effective_to");--> statement-breakpoint
CREATE INDEX "lender_products_is_active_idx" ON "lender_products" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "lender_policies_lender_id_idx" ON "lender_policies" USING btree ("lender_id");--> statement-breakpoint
CREATE INDEX "lender_policies_document_id_idx" ON "lender_policies" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "lender_policies_is_current_idx" ON "lender_policies" USING btree ("is_current");--> statement-breakpoint
CREATE INDEX "lender_policies_policy_type_idx" ON "lender_policies" USING btree ("policy_type");--> statement-breakpoint
CREATE INDEX "lender_policies_effective_dates_idx" ON "lender_policies" USING btree ("effective_from","effective_to");