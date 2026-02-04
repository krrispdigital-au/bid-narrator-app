"use server";

import { db } from "@/lib/drizzle/db";
import { getCurrentUserId, requireAdminAccess } from "@/lib/auth";
import {
  lenders,
  lenderProducts,
  lenderPolicies,
  clientScenarios,
  bidNarratives,
  documents,
  type Lender,
  type LenderProduct,
  type LenderPolicy,
  type ClientScenario,
  type BidNarrative,
} from "@/lib/drizzle/schema";
import { eq, and, desc, inArray, isNull, sql, or, lte, gte, getTableColumns } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  lenderSchema,
  lenderProductSchema,
  clientScenarioSchema,
  type LenderInput,
  type LenderProductInput,
  type ClientScenarioInput,
} from "@/lib/bid/validation";
import {
  generateBIDNarrative,
  PROMPT_VERSION,
} from "@/lib/bid/narrative-generator";

// ================================================================
// RESPONSE TYPES
// ================================================================

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

// ================================================================
// LENDER ACTIONS (Admin Only)
// ================================================================

/**
 * Get all lenders (admin only)
 */
export async function getLendersAdmin(): Promise<ActionResult<Lender[]>> {
  try {
    await requireAdminAccess();

    const result = await db
      .select()
      .from(lenders)
      .orderBy(desc(lenders.created_at));

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch lenders:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch lenders",
    };
  }
}

/**
 * Get active lenders (for user selection)
 */
export async function getActiveLenders(): Promise<ActionResult<Lender[]>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const result = await db
      .select()
      .from(lenders)
      .where(eq(lenders.is_active, true))
      .orderBy(lenders.name);

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch active lenders:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch lenders",
    };
  }
}

/**
 * Get a single lender by ID (admin only)
 */
export async function getLenderById(id: string): Promise<ActionResult<Lender>> {
  try {
    await requireAdminAccess();

    const [result] = await db
      .select()
      .from(lenders)
      .where(eq(lenders.id, id));

    if (!result) {
      return { success: false, error: "Lender not found" };
    }

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch lender:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch lender",
    };
  }
}

/**
 * Create a new lender (admin only)
 */
export async function createLender(
  input: LenderInput
): Promise<ActionResult<Lender>> {
  try {
    await requireAdminAccess();

    // Validate input
    const parsed = lenderSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0].message };
    }

    const [result] = await db
      .insert(lenders)
      .values({
        name: parsed.data.name,
        short_name: parsed.data.short_name,
        bdm_contact_name: parsed.data.bdm_contact_name || null,
        bdm_contact_email: parsed.data.bdm_contact_email || null,
        bdm_contact_phone: parsed.data.bdm_contact_phone || null,
        accreditation_number: parsed.data.accreditation_number || null,
        is_active: parsed.data.is_active,
      })
      .returning();

    revalidatePath("/bid/admin/lenders");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to create lender:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create lender",
    };
  }
}

/**
 * Update a lender (admin only)
 */
export async function updateLender(
  id: string,
  input: LenderInput
): Promise<ActionResult<Lender>> {
  try {
    await requireAdminAccess();

    // Validate input
    const parsed = lenderSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0].message };
    }

    const [result] = await db
      .update(lenders)
      .set({
        name: parsed.data.name,
        short_name: parsed.data.short_name,
        bdm_contact_name: parsed.data.bdm_contact_name || null,
        bdm_contact_email: parsed.data.bdm_contact_email || null,
        bdm_contact_phone: parsed.data.bdm_contact_phone || null,
        accreditation_number: parsed.data.accreditation_number || null,
        is_active: parsed.data.is_active,
        updated_at: new Date(),
      })
      .where(eq(lenders.id, id))
      .returning();

    if (!result) {
      return { success: false, error: "Lender not found" };
    }

    revalidatePath("/bid/admin/lenders");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to update lender:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update lender",
    };
  }
}

/**
 * Delete a lender (admin only)
 */
export async function deleteLender(id: string): Promise<ActionResult<void>> {
  try {
    await requireAdminAccess();

    await db.delete(lenders).where(eq(lenders.id, id));

    revalidatePath("/bid/admin/lenders");
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete lender:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete lender",
    };
  }
}

/**
 * Bulk create lenders (admin only)
 * Skips duplicates based on name match
 */
export async function bulkCreateLenders(
  inputs: LenderInput[]
): Promise<ActionResult<{ created: number; skipped: number; lenders: Lender[] }>> {
  try {
    await requireAdminAccess();

    if (inputs.length === 0) {
      return { success: false, error: "No lenders provided" };
    }

    // Validate all inputs first
    const validatedInputs: LenderInput[] = [];
    for (let i = 0; i < inputs.length; i++) {
      const parsed = lenderSchema.safeParse(inputs[i]);
      if (!parsed.success) {
        return {
          success: false,
          error: `Row ${i + 1}: ${parsed.error.errors[0].message}`,
        };
      }
      validatedInputs.push(parsed.data);
    }

    // Get existing lender names to check for duplicates
    const existingLenders = await db
      .select({ name: lenders.name })
      .from(lenders);
    const existingNames = new Set(
      existingLenders.map((l) => l.name.toLowerCase().trim())
    );

    // Filter out duplicates
    const newLenders = validatedInputs.filter(
      (input) => !existingNames.has(input.name.toLowerCase().trim())
    );

    const skippedCount = validatedInputs.length - newLenders.length;

    if (newLenders.length === 0) {
      return {
        success: true,
        data: { created: 0, skipped: skippedCount, lenders: [] },
      };
    }

    // Insert all new lenders
    const insertedLenders = await db
      .insert(lenders)
      .values(
        newLenders.map((input) => ({
          name: input.name,
          short_name: input.short_name,
          bdm_contact_name: input.bdm_contact_name || null,
          bdm_contact_email: input.bdm_contact_email || null,
          bdm_contact_phone: input.bdm_contact_phone || null,
          accreditation_number: input.accreditation_number || null,
          is_active: input.is_active,
        }))
      )
      .returning();

    revalidatePath("/bid/admin/lenders");

    return {
      success: true,
      data: {
        created: insertedLenders.length,
        skipped: skippedCount,
        lenders: insertedLenders,
      },
    };
  } catch (error) {
    console.error("Failed to bulk create lenders:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to bulk create lenders",
    };
  }
}

// ================================================================
// LENDER PRODUCT ACTIONS (Admin Only)
// ================================================================

/**
 * Get all products for a lender (admin only)
 */
export async function getLenderProducts(
  lenderId: string
): Promise<ActionResult<LenderProduct[]>> {
  try {
    await requireAdminAccess();

    const result = await db
      .select()
      .from(lenderProducts)
      .where(eq(lenderProducts.lender_id, lenderId))
      .orderBy(desc(lenderProducts.created_at));

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch lender products:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch products",
    };
  }
}

/**
 * Get all active products (admin only)
 */
export async function getAllProductsAdmin(): Promise<
  ActionResult<(LenderProduct & { lender_name: string })[]>
> {
  try {
    await requireAdminAccess();

    const result = await db
      .select({
        ...getTableColumns(lenderProducts),
        lender_name: lenders.name,
      })
      .from(lenderProducts)
      .innerJoin(lenders, eq(lenderProducts.lender_id, lenders.id))
      .orderBy(lenders.name, lenderProducts.product_name);

    return { success: true, data: result as (LenderProduct & { lender_name: string })[] };
  } catch (error) {
    console.error("Failed to fetch products:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch products",
    };
  }
}

/**
 * Get active products for selected lenders (for comparison)
 */
export async function getActiveProductsForLenders(
  lenderIds: string[]
): Promise<ActionResult<(LenderProduct & { lender_name: string; lender_short_name: string })[]>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const now = new Date();

    const result = await db
      .select({
        ...getTableColumns(lenderProducts),
        lender_name: lenders.name,
        lender_short_name: lenders.short_name,
      })
      .from(lenderProducts)
      .innerJoin(lenders, eq(lenderProducts.lender_id, lenders.id))
      .where(
        and(
          inArray(lenderProducts.lender_id, lenderIds),
          eq(lenderProducts.is_active, true),
          eq(lenders.is_active, true),
          lte(lenderProducts.effective_from, now),
          or(
            isNull(lenderProducts.effective_to),
            gte(lenderProducts.effective_to, now)
          )
        )
      )
      .orderBy(lenders.name, lenderProducts.product_name);

    return { success: true, data: result as (LenderProduct & { lender_name: string; lender_short_name: string })[] };
  } catch (error) {
    console.error("Failed to fetch active products:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch products",
    };
  }
}

/**
 * Create a new product (admin only)
 */
export async function createLenderProduct(
  input: LenderProductInput
): Promise<ActionResult<LenderProduct>> {
  try {
    await requireAdminAccess();

    // Validate input
    const parsed = lenderProductSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0].message };
    }

    const [result] = await db
      .insert(lenderProducts)
      .values({
        lender_id: parsed.data.lender_id,
        product_name: parsed.data.product_name,
        interest_rate: parsed.data.interest_rate,
        comparison_rate: parsed.data.comparison_rate || null,
        application_fee: parsed.data.application_fee,
        annual_fee: parsed.data.annual_fee,
        monthly_fee: parsed.data.monthly_fee,
        discharge_fee: parsed.data.discharge_fee,
        min_loan_amount: parsed.data.min_loan_amount || null,
        max_loan_amount: parsed.data.max_loan_amount || null,
        max_lvr: parsed.data.max_lvr || null,
        repayment_type: parsed.data.repayment_type,
        loan_purpose: parsed.data.loan_purpose,
        rate_type: parsed.data.rate_type,
        features: parsed.data.features,
        typical_turnaround_days: parsed.data.typical_turnaround_days || null,
        upfront_commission_percentage:
          parsed.data.upfront_commission_percentage || null,
        trail_commission_percentage:
          parsed.data.trail_commission_percentage || null,
        is_active: parsed.data.is_active,
      })
      .returning();

    revalidatePath("/bid/admin/products");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to create product:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create product",
    };
  }
}

/**
 * Update a product (admin only)
 */
export async function updateLenderProduct(
  id: string,
  input: LenderProductInput
): Promise<ActionResult<LenderProduct>> {
  try {
    await requireAdminAccess();

    // Validate input
    const parsed = lenderProductSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0].message };
    }

    const [result] = await db
      .update(lenderProducts)
      .set({
        lender_id: parsed.data.lender_id,
        product_name: parsed.data.product_name,
        interest_rate: parsed.data.interest_rate,
        comparison_rate: parsed.data.comparison_rate || null,
        application_fee: parsed.data.application_fee,
        annual_fee: parsed.data.annual_fee,
        monthly_fee: parsed.data.monthly_fee,
        discharge_fee: parsed.data.discharge_fee,
        min_loan_amount: parsed.data.min_loan_amount || null,
        max_loan_amount: parsed.data.max_loan_amount || null,
        max_lvr: parsed.data.max_lvr || null,
        repayment_type: parsed.data.repayment_type,
        loan_purpose: parsed.data.loan_purpose,
        rate_type: parsed.data.rate_type,
        features: parsed.data.features,
        typical_turnaround_days: parsed.data.typical_turnaround_days || null,
        upfront_commission_percentage:
          parsed.data.upfront_commission_percentage || null,
        trail_commission_percentage:
          parsed.data.trail_commission_percentage || null,
        is_active: parsed.data.is_active,
        updated_at: new Date(),
      })
      .where(eq(lenderProducts.id, id))
      .returning();

    if (!result) {
      return { success: false, error: "Product not found" };
    }

    revalidatePath("/bid/admin/products");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to update product:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update product",
    };
  }
}

/**
 * Delete a product (admin only)
 */
export async function deleteLenderProduct(
  id: string
): Promise<ActionResult<void>> {
  try {
    await requireAdminAccess();

    await db.delete(lenderProducts).where(eq(lenderProducts.id, id));

    revalidatePath("/bid/admin/products");
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete product:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete product",
    };
  }
}

// ================================================================
// LENDER POLICY ACTIONS (Admin Only)
// ================================================================

/**
 * Get all policies for a lender (admin only)
 */
export async function getLenderPolicies(
  lenderId: string
): Promise<ActionResult<(LenderPolicy & { document_filename: string })[]>> {
  try {
    await requireAdminAccess();

    const result = await db
      .select({
        ...getTableColumns(lenderPolicies),
        document_filename: documents.original_filename,
      })
      .from(lenderPolicies)
      .innerJoin(documents, eq(lenderPolicies.document_id, documents.id))
      .where(eq(lenderPolicies.lender_id, lenderId))
      .orderBy(desc(lenderPolicies.created_at));

    return { success: true, data: result as (LenderPolicy & { document_filename: string })[] };
  } catch (error) {
    console.error("Failed to fetch lender policies:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch policies",
    };
  }
}

/**
 * Get all policies (admin only)
 */
export async function getAllPoliciesAdmin(): Promise<
  ActionResult<(LenderPolicy & { lender_name: string; document_filename: string })[]>
> {
  try {
    await requireAdminAccess();

    const result = await db
      .select({
        ...getTableColumns(lenderPolicies),
        lender_name: lenders.name,
        document_filename: documents.original_filename,
      })
      .from(lenderPolicies)
      .innerJoin(lenders, eq(lenderPolicies.lender_id, lenders.id))
      .innerJoin(documents, eq(lenderPolicies.document_id, documents.id))
      .orderBy(lenders.name, desc(lenderPolicies.created_at));

    return { success: true, data: result as (LenderPolicy & { lender_name: string; document_filename: string })[] };
  } catch (error) {
    console.error("Failed to fetch policies:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch policies",
    };
  }
}

/**
 * Link a document to a lender as a policy (admin only)
 * This archives any existing current policy of the same type
 */
export async function linkPolicyDocument(input: {
  lender_id: string;
  document_id: string;
  policy_type: string;
  version?: string;
}): Promise<ActionResult<LenderPolicy>> {
  try {
    await requireAdminAccess();

    // Start a transaction to handle archiving
    const result = await db.transaction(async (tx) => {
      // Archive existing current policy of the same type
      const existingPolicies = await tx
        .select()
        .from(lenderPolicies)
        .where(
          and(
            eq(lenderPolicies.lender_id, input.lender_id),
            eq(lenderPolicies.policy_type, input.policy_type as any),
            eq(lenderPolicies.is_current, true)
          )
        );

      if (existingPolicies.length > 0) {
        await tx
          .update(lenderPolicies)
          .set({
            is_current: false,
            effective_to: new Date(),
          })
          .where(eq(lenderPolicies.id, existingPolicies[0].id));
      }

      // Create new policy link
      const [newPolicy] = await tx
        .insert(lenderPolicies)
        .values({
          lender_id: input.lender_id,
          document_id: input.document_id,
          policy_type: input.policy_type as any,
          version: input.version || null,
          is_current: true,
          effective_from: new Date(),
        })
        .returning();

      // Update superseded_by on old policy
      if (existingPolicies.length > 0) {
        await tx
          .update(lenderPolicies)
          .set({ superseded_by: newPolicy.id })
          .where(eq(lenderPolicies.id, existingPolicies[0].id));
      }

      return newPolicy;
    });

    revalidatePath("/bid/admin/policies");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to link policy document:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to link policy",
    };
  }
}

/**
 * Archive a policy (admin only) - does not delete, just marks as not current
 */
export async function archivePolicy(id: string): Promise<ActionResult<void>> {
  try {
    await requireAdminAccess();

    await db
      .update(lenderPolicies)
      .set({
        is_current: false,
        effective_to: new Date(),
      })
      .where(eq(lenderPolicies.id, id));

    revalidatePath("/bid/admin/policies");
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to archive policy:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to archive policy",
    };
  }
}

// ================================================================
// CLIENT SCENARIO ACTIONS
// ================================================================

/**
 * Get all scenarios for the current user
 */
export async function getUserScenarios(): Promise<ActionResult<ClientScenario[]>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const result = await db
      .select()
      .from(clientScenarios)
      .where(eq(clientScenarios.user_id, userId))
      .orderBy(desc(clientScenarios.created_at));

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch scenarios:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch scenarios",
    };
  }
}

/**
 * Get a single scenario by ID
 */
export async function getScenarioById(
  id: string
): Promise<ActionResult<ClientScenario>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const [result] = await db
      .select()
      .from(clientScenarios)
      .where(
        and(eq(clientScenarios.id, id), eq(clientScenarios.user_id, userId))
      );

    if (!result) {
      return { success: false, error: "Scenario not found" };
    }

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch scenario:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch scenario",
    };
  }
}

/**
 * Create a new client scenario
 */
export async function createScenario(
  input: ClientScenarioInput
): Promise<ActionResult<ClientScenario>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    // Validate input
    const parsed = clientScenarioSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0].message };
    }

    const [result] = await db
      .insert(clientScenarios)
      .values({
        user_id: userId,
        client_reference: parsed.data.client_reference,
        loan_purpose: parsed.data.loan_purpose,
        target_loan_amount: parsed.data.target_loan_amount,
        target_term_years: parsed.data.target_term_years,
        repayment_preference: parsed.data.repayment_preference,
        io_reason: parsed.data.io_reason || null,
        required_features: parsed.data.required_features,
        future_changes: parsed.data.future_changes,
        income_type: parsed.data.income_type,
        employment_duration_months: parsed.data.employment_duration_months || null,
        gross_annual_income: parsed.data.gross_annual_income,
        deposit_amount: parsed.data.deposit_amount || null,
        equity_amount: parsed.data.equity_amount || null,
        monthly_living_expenses: parsed.data.monthly_living_expenses || null,
        existing_debt_monthly: parsed.data.existing_debt_monthly || null,
        residency_status: parsed.data.residency_status,
        has_credit_issues: parsed.data.has_credit_issues,
        credit_issue_description: parsed.data.credit_issue_description || null,
        turnaround_urgency: parsed.data.turnaround_urgency,
        additional_circumstances: parsed.data.additional_circumstances || null,
        selected_lender_ids: parsed.data.selected_lender_ids,
        status: "submitted",
      })
      .returning();

    revalidatePath("/bid");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to create scenario:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create scenario",
    };
  }
}

/**
 * Update a scenario
 */
export async function updateScenario(
  id: string,
  input: Partial<ClientScenarioInput>
): Promise<ActionResult<ClientScenario>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    // Verify ownership
    const [existing] = await db
      .select()
      .from(clientScenarios)
      .where(
        and(eq(clientScenarios.id, id), eq(clientScenarios.user_id, userId))
      );

    if (!existing) {
      return { success: false, error: "Scenario not found" };
    }

    const [result] = await db
      .update(clientScenarios)
      .set({
        ...input,
        updated_at: new Date(),
      })
      .where(eq(clientScenarios.id, id))
      .returning();

    revalidatePath("/bid");
    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to update scenario:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update scenario",
    };
  }
}

/**
 * Delete a scenario
 */
export async function deleteScenario(id: string): Promise<ActionResult<void>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    await db
      .delete(clientScenarios)
      .where(
        and(eq(clientScenarios.id, id), eq(clientScenarios.user_id, userId))
      );

    revalidatePath("/bid");
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete scenario:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete scenario",
    };
  }
}

// ================================================================
// BID NARRATIVE ACTIONS
// ================================================================

/**
 * Get all narratives for the current user
 */
export async function getUserNarratives(): Promise<ActionResult<BidNarrative[]>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const result = await db
      .select()
      .from(bidNarratives)
      .where(eq(bidNarratives.user_id, userId))
      .orderBy(desc(bidNarratives.created_at));

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch narratives:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch narratives",
    };
  }
}

/**
 * Get a single narrative by ID
 */
export async function getNarrativeById(
  id: string
): Promise<ActionResult<BidNarrative>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const [result] = await db
      .select()
      .from(bidNarratives)
      .where(
        and(eq(bidNarratives.id, id), eq(bidNarratives.user_id, userId))
      );

    if (!result) {
      return { success: false, error: "Narrative not found" };
    }

    return { success: true, data: result };
  } catch (error) {
    console.error("Failed to fetch narrative:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch narrative",
    };
  }
}

/**
 * Get narrative for a specific scenario
 */
export async function getNarrativeByScenarioId(
  scenarioId: string
): Promise<ActionResult<BidNarrative | null>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const [result] = await db
      .select()
      .from(bidNarratives)
      .where(
        and(
          eq(bidNarratives.scenario_id, scenarioId),
          eq(bidNarratives.user_id, userId)
        )
      );

    return { success: true, data: result || null };
  } catch (error) {
    console.error("Failed to fetch narrative:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch narrative",
    };
  }
}

/**
 * Delete a narrative
 */
export async function deleteNarrative(id: string): Promise<ActionResult<void>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    await db
      .delete(bidNarratives)
      .where(
        and(eq(bidNarratives.id, id), eq(bidNarratives.user_id, userId))
      );

    revalidatePath("/bid");
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to delete narrative:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete narrative",
    };
  }
}

// ================================================================
// BID ADMIN STATS
// ================================================================

/**
 * Get BID statistics for admin dashboard
 */
export async function getBIDStatsForAdmin(): Promise<
  ActionResult<{
    totalLenders: number;
    activeLenders: number;
    totalProducts: number;
    totalPolicies: number;
    totalScenarios: number;
    totalNarratives: number;
  }>
> {
  try {
    await requireAdminAccess();

    const [lendersCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(lenders);

    const [activeLendersCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(lenders)
      .where(eq(lenders.is_active, true));

    const [productsCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(lenderProducts);

    const [policiesCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(lenderPolicies)
      .where(eq(lenderPolicies.is_current, true));

    const [scenariosCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(clientScenarios);

    const [narrativesCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(bidNarratives);

    return {
      success: true,
      data: {
        totalLenders: lendersCount.count,
        activeLenders: activeLendersCount.count,
        totalProducts: productsCount.count,
        totalPolicies: policiesCount.count,
        totalScenarios: scenariosCount.count,
        totalNarratives: narrativesCount.count,
      },
    };
  } catch (error) {
    console.error("Failed to fetch BID stats:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch stats",
    };
  }
}

// ================================================================
// NARRATIVE GENERATION
// ================================================================

/**
 * Generate a BID narrative for a scenario
 */
export async function generateNarrative(
  scenarioId: string
): Promise<ActionResult<BidNarrative>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    // Get the scenario
    const [scenario] = await db
      .select()
      .from(clientScenarios)
      .where(
        and(
          eq(clientScenarios.id, scenarioId),
          eq(clientScenarios.user_id, userId)
        )
      );

    if (!scenario) {
      return { success: false, error: "Scenario not found" };
    }

    // Check if generation is already in progress (server-side deduplication)
    if (scenario.status === "generating") {
      return { success: false, error: "Narrative generation already in progress" };
    }

    // Check if narrative already exists
    const [existingNarrative] = await db
      .select()
      .from(bidNarratives)
      .where(eq(bidNarratives.scenario_id, scenarioId));

    if (existingNarrative) {
      return { success: false, error: "Narrative already exists for this scenario" };
    }

    // Update scenario status to generating (atomic check-and-update for race conditions)
    const [updatedScenario] = await db
      .update(clientScenarios)
      .set({ status: "generating", updated_at: new Date() })
      .where(
        and(
          eq(clientScenarios.id, scenarioId),
          eq(clientScenarios.user_id, userId),
          // Only update if not already generating (optimistic locking)
          inArray(clientScenarios.status, ["draft", "submitted", "error"])
        )
      )
      .returning();

    if (!updatedScenario) {
      return { success: false, error: "Unable to start generation - scenario may be in use" };
    }

    console.log(`[BID-GEN] Starting generation for scenario ${scenarioId}`);

    try {
      // Generate the narrative
      const generated = await generateBIDNarrative(scenario);

      // Validate that a lender was recommended
      if (!generated.recommended_lender_id) {
        throw new Error("AI did not recommend a lender - narrative generation failed");
      }

      // Create narrative record
      const [narrative] = await db
        .insert(bidNarratives)
        .values({
          user_id: userId,
          scenario_id: scenarioId,
          executive_summary: generated.executive_summary,
          goals_objectives_markdown: generated.goals_objectives_markdown,
          comparison_matrix_markdown: generated.comparison_matrix_markdown,
          best_interests_evidence: generated.best_interests_evidence,
          conflict_priority_disclosure: generated.conflict_priority_disclosure,
          full_markdown: generated.full_markdown,
          recommended_lender_id: generated.recommended_lender_id as string,
          has_commission_conflict: generated.has_commission_conflict,
          prompt_version: PROMPT_VERSION,
          model_used: generated.model_used,
          lender_snapshots: generated.lender_snapshots as unknown as typeof bidNarratives.$inferInsert["lender_snapshots"],
          rag_sources_used: generated.rag_sources_used as unknown as typeof bidNarratives.$inferInsert["rag_sources_used"],
          generation_metrics: generated.metrics as unknown as typeof bidNarratives.$inferInsert["generation_metrics"],
          status: "generated",
        })
        .returning();

      // Update scenario status to completed
      await db
        .update(clientScenarios)
        .set({ status: "narrative_generated" })
        .where(eq(clientScenarios.id, scenarioId));

      revalidatePath(`/bid/${scenarioId}`);
      revalidatePath("/bid");

      return { success: true, data: narrative };
    } catch (generationError) {
      // Update scenario status to error
      await db
        .update(clientScenarios)
        .set({ status: "error" })
        .where(eq(clientScenarios.id, scenarioId));

      throw generationError;
    }
  } catch (error) {
    console.error("Failed to generate narrative:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to generate narrative",
    };
  }
}

/**
 * Regenerate a BID narrative (deletes existing and creates new)
 */
export async function regenerateNarrative(
  scenarioId: string
): Promise<ActionResult<BidNarrative>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    console.log(`[BID-GEN] Regenerating narrative for scenario ${scenarioId}`);

    // Delete existing narrative if any
    const deleted = await db
      .delete(bidNarratives)
      .where(
        and(
          eq(bidNarratives.scenario_id, scenarioId),
          eq(bidNarratives.user_id, userId)
        )
      )
      .returning();

    if (deleted.length > 0) {
      console.log(`[BID-GEN] Deleted existing narrative ${deleted[0].id}`);
    }

    // Reset scenario status
    await db
      .update(clientScenarios)
      .set({ status: "submitted", updated_at: new Date() })
      .where(
        and(
          eq(clientScenarios.id, scenarioId),
          eq(clientScenarios.user_id, userId)
        )
      );

    // Generate new narrative
    return await generateNarrative(scenarioId);
  } catch (error) {
    console.error("[BID-GEN] Failed to regenerate narrative:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to regenerate narrative",
    };
  }
}

// ================================================================
// AUDIO NARRATION ACTIONS
// ================================================================

import {
  getAvailableVoices as getTTSVoices,
  type VoiceName,
} from "@/lib/services/tts-service";

/**
 * Get available TTS voices for audio generation
 */
export async function getAvailableVoices(): Promise<
  ActionResult<
    Array<{
      id: VoiceName;
      name: string;
      displayName: string;
      languageCode: string;
      description: string;
    }>
  >
> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const voices = getTTSVoices();
    return { success: true, data: voices };
  } catch (error) {
    console.error("Failed to get available voices:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get voices",
    };
  }
}

/**
 * Get audio status for a narrative
 */
export async function getNarrativeAudioStatus(
  narrativeId: string
): Promise<
  ActionResult<{
    status: string | null;
    gcsPath: string | null;
    durationSeconds: number | null;
    voiceUsed: string | null;
    generatedAt: Date | null;
    errorMessage: string | null;
  }>
> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { success: false, error: "Unauthorized" };
    }

    const [narrative] = await db
      .select({
        audio_status: bidNarratives.audio_status,
        audio_gcs_path: bidNarratives.audio_gcs_path,
        audio_duration_seconds: bidNarratives.audio_duration_seconds,
        selected_voice: bidNarratives.selected_voice,
        audio_generated_at: bidNarratives.audio_generated_at,
        audio_error_message: bidNarratives.audio_error_message,
      })
      .from(bidNarratives)
      .where(
        and(
          eq(bidNarratives.id, narrativeId),
          eq(bidNarratives.user_id, userId)
        )
      );

    if (!narrative) {
      return { success: false, error: "Narrative not found" };
    }

    return {
      success: true,
      data: {
        status: narrative.audio_status,
        gcsPath: narrative.audio_gcs_path,
        durationSeconds: narrative.audio_duration_seconds
          ? parseInt(narrative.audio_duration_seconds)
          : null,
        voiceUsed: narrative.selected_voice,
        generatedAt: narrative.audio_generated_at,
        errorMessage: narrative.audio_error_message,
      },
    };
  } catch (error) {
    console.error("Failed to get audio status:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get audio status",
    };
  }
}
