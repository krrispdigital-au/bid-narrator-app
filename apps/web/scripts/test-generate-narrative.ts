import { db } from "../lib/drizzle/db";
import { clientScenarios, bidNarratives } from "../lib/drizzle/schema";
import { eq } from "drizzle-orm";
import { generateBIDNarrative } from "../lib/bid/narrative-generator";
import { getLenderContextForScenario } from "../lib/bid/lender-context-service";

const scenarioId = "94853dd2-acc6-438c-9755-d78269bf565d";
const userId = "f9f77739-f5a6-4dfa-9d86-fa149388aa9e";

async function generateNarrative() {
  console.log("Starting narrative generation...");

  // Get the scenario
  const [scenario] = await db
    .select()
    .from(clientScenarios)
    .where(eq(clientScenarios.id, scenarioId));

  if (!scenario) {
    throw new Error("Scenario not found");
  }
  console.log("Scenario:", scenario.client_reference);
  console.log("Selected lenders:", scenario.selected_lender_ids);

  // Update status to generating
  await db
    .update(clientScenarios)
    .set({ status: "generating", updated_at: new Date() })
    .where(eq(clientScenarios.id, scenarioId));
  console.log("Status updated to: generating");

  // Get lender context
  console.log("\nFetching lender context...");
  const lenderContext = await getLenderContextForScenario(scenario);
  console.log(
    "Lender context retrieved for",
    lenderContext.structuredData.lenders.length,
    "lenders"
  );

  // Generate narrative
  console.log("\nGenerating BID narrative with AI...");
  const narrative = await generateBIDNarrative(scenario);
  console.log("Narrative generated!");
  console.log("Recommended lender:", narrative.recommended_lender_id);
  console.log("Has commission conflict:", narrative.has_commission_conflict);

  // Save to database
  console.log("\nSaving narrative to database...");

  if (!narrative.recommended_lender_id) {
    throw new Error("No lender recommended");
  }

  const [saved] = await db
    .insert(bidNarratives)
    .values({
      user_id: userId,
      scenario_id: scenarioId,
      executive_summary: narrative.executive_summary,
      goals_objectives_markdown: narrative.goals_objectives_markdown,
      comparison_matrix_markdown: narrative.comparison_matrix_markdown,
      best_interests_evidence: narrative.best_interests_evidence,
      conflict_priority_disclosure: narrative.conflict_priority_disclosure || null,
      full_markdown: narrative.full_markdown,
      recommended_lender_id: narrative.recommended_lender_id as string,
      has_commission_conflict: narrative.has_commission_conflict,
      prompt_version: "v1.0",
      model_used: "gemini-2.0-flash",
      lender_snapshots: narrative.lender_snapshots as unknown as typeof bidNarratives.$inferInsert["lender_snapshots"],
      rag_sources_used: (narrative.rag_sources_used || null) as unknown as typeof bidNarratives.$inferInsert["rag_sources_used"],
      generation_metrics: (narrative.metrics || null) as unknown as typeof bidNarratives.$inferInsert["generation_metrics"],
      status: "generated",
    })
    .returning();

  // Update scenario status
  await db
    .update(clientScenarios)
    .set({ status: "narrative_generated", updated_at: new Date() })
    .where(eq(clientScenarios.id, scenarioId));

  console.log("\n✅ Narrative saved!");
  console.log("Narrative ID:", saved.id);
  console.log("\n--- EXECUTIVE SUMMARY ---");
  console.log(narrative.executive_summary);
  console.log("\n--- COMPARISON MATRIX ---");
  console.log(narrative.comparison_matrix_markdown);

  process.exit(0);
}

generateNarrative().catch((e) => {
  console.error("Error:", e);
  process.exit(1);
});
