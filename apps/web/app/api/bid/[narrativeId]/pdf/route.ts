/**
 * BID Narrative PDF Export API
 *
 * Generates a PDF document from a BID narrative for compliance and record-keeping.
 */

import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/drizzle/db";
import { bidNarratives, clientScenarios } from "@/lib/drizzle/schema";
import { eq, and } from "drizzle-orm";
import { BIDNarrativePDF } from "@/lib/bid/pdf-template";

// Set max duration for PDF generation
export const maxDuration = 30;

interface RouteParams {
  params: Promise<{ narrativeId: string }>;
}

export async function GET(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse> {
  try {
    const userId = await getCurrentUserId();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { narrativeId } = await params;

    if (!narrativeId) {
      return NextResponse.json(
        { error: "Narrative ID is required" },
        { status: 400 }
      );
    }

    // Fetch the narrative with ownership check
    const [narrative] = await db
      .select()
      .from(bidNarratives)
      .where(
        and(eq(bidNarratives.id, narrativeId), eq(bidNarratives.user_id, userId))
      );

    if (!narrative) {
      return NextResponse.json(
        { error: "Narrative not found" },
        { status: 404 }
      );
    }

    // Fetch the associated scenario for client reference
    const [scenario] = await db
      .select()
      .from(clientScenarios)
      .where(eq(clientScenarios.id, narrative.scenario_id));

    if (!scenario) {
      return NextResponse.json(
        { error: "Associated scenario not found" },
        { status: 404 }
      );
    }

    // Generate the PDF
    console.log(`[PDF-EXPORT] Generating PDF for narrative ${narrativeId}`);
    const startTime = performance.now();

    const pdfDocument = BIDNarrativePDF({
      narrative,
      clientReference: scenario.client_reference,
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pdfBuffer = await renderToBuffer(pdfDocument as any);

    const duration = Math.round(performance.now() - startTime);
    console.log(`[PDF-EXPORT] PDF generated in ${duration}ms`);

    // Update narrative with export timestamp
    await db
      .update(bidNarratives)
      .set({
        pdf_exported_at: new Date(),
        status: "exported",
        updated_at: new Date(),
      })
      .where(eq(bidNarratives.id, narrativeId));

    // Generate filename
    const sanitizedReference = scenario.client_reference
      .replace(/[^a-zA-Z0-9-_]/g, "_")
      .substring(0, 50);
    const dateStr = new Date().toISOString().split("T")[0];
    const filename = `BID_Narrative_${sanitizedReference}_${dateStr}.pdf`;

    // Return PDF as downloadable file
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": pdfBuffer.length.toString(),
        "Cache-Control": "no-cache, no-store, must-revalidate",
      },
    });
  } catch (error) {
    console.error("[PDF-EXPORT] Error generating PDF:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to generate PDF",
      },
      { status: 500 }
    );
  }
}
