/**
 * BID Narrative Audio API
 *
 * Generates and serves audio narration for BID narratives using Google Cloud TTS.
 *
 * POST: Generate audio narration (async)
 * GET: Stream/download audio file or get status
 */

import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserId } from "@/lib/auth";
import { db } from "@/lib/drizzle/db";
import { bidNarratives, clientScenarios } from "@/lib/drizzle/schema";
import { eq, and } from "drizzle-orm";
import {
  generateNarrativeAudio,
  getAudioSignedUrl,
  TTS_VOICES,
  DEFAULT_VOICE,
  type VoiceName,
} from "@/lib/services/tts-service";

// Set max duration for audio generation (can take longer than PDF)
export const maxDuration = 60;

interface RouteParams {
  params: Promise<{ narrativeId: string }>;
}

/**
 * POST: Generate audio narration for a narrative
 *
 * Body: { voice?: VoiceName }
 */
export async function POST(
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

    // Parse request body for voice selection
    let voice: VoiceName = DEFAULT_VOICE;
    try {
      const body = await request.json();
      if (body.voice && body.voice in TTS_VOICES) {
        voice = body.voice as VoiceName;
      }
    } catch {
      // No body or invalid JSON, use default voice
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

    // Check if narrative has content
    if (!narrative.full_markdown) {
      return NextResponse.json(
        { error: "Narrative has no content to narrate" },
        { status: 400 }
      );
    }

    // Check if audio is already being generated
    if (narrative.audio_status === "generating") {
      return NextResponse.json(
        { error: "Audio generation already in progress" },
        { status: 409 }
      );
    }

    // Update status to generating
    await db
      .update(bidNarratives)
      .set({
        audio_status: "generating",
        selected_voice: voice,
        audio_error_message: null,
        updated_at: new Date(),
      })
      .where(eq(bidNarratives.id, narrativeId));

    console.log(`[AUDIO-API] Starting audio generation for narrative ${narrativeId}`);
    const startTime = performance.now();

    try {
      // Generate audio
      const result = await generateNarrativeAudio(
        narrativeId,
        userId,
        narrative.full_markdown,
        voice
      );

      const duration = Math.round(performance.now() - startTime);
      console.log(`[AUDIO-API] Audio generated in ${duration}ms`);

      // Update narrative with audio info
      await db
        .update(bidNarratives)
        .set({
          audio_status: "generated",
          audio_gcs_path: result.gcsPath,
          audio_generated_at: new Date(),
          audio_duration_seconds: result.durationSeconds.toString(),
          selected_voice: result.voiceUsed,
          updated_at: new Date(),
        })
        .where(eq(bidNarratives.id, narrativeId));

      return NextResponse.json({
        success: true,
        gcsPath: result.gcsPath,
        durationSeconds: result.durationSeconds,
        voiceUsed: result.voiceUsed,
        characterCount: result.characterCount,
      });
    } catch (error) {
      console.error("[AUDIO-API] Audio generation failed:", error);

      // Update status to error
      await db
        .update(bidNarratives)
        .set({
          audio_status: "error",
          audio_error_message:
            error instanceof Error ? error.message : "Unknown error",
          updated_at: new Date(),
        })
        .where(eq(bidNarratives.id, narrativeId));

      throw error;
    }
  } catch (error) {
    console.error("[AUDIO-API] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to generate audio",
      },
      { status: 500 }
    );
  }
}

/**
 * GET: Get audio file or status
 *
 * Query params:
 * - download=true: Return redirect to signed download URL
 * - status=true: Return just the status (not the audio)
 */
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
    const searchParams = request.nextUrl.searchParams;
    const statusOnly = searchParams.get("status") === "true";
    const download = searchParams.get("download") === "true";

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

    // Return status only if requested
    if (statusOnly) {
      return NextResponse.json({
        status: narrative.audio_status || "pending",
        gcsPath: narrative.audio_gcs_path,
        durationSeconds: narrative.audio_duration_seconds
          ? parseInt(narrative.audio_duration_seconds)
          : null,
        voiceUsed: narrative.selected_voice,
        generatedAt: narrative.audio_generated_at,
        errorMessage: narrative.audio_error_message,
      });
    }

    // Check if audio exists
    if (!narrative.audio_gcs_path || narrative.audio_status !== "generated") {
      return NextResponse.json(
        {
          error: "Audio not available",
          status: narrative.audio_status || "pending",
          errorMessage: narrative.audio_error_message,
        },
        { status: 404 }
      );
    }

    // Generate signed URL for download/streaming
    const signedUrl = await getAudioSignedUrl(
      narrative.audio_gcs_path,
      download ? 3600 : 300 // 1 hour for download, 5 min for streaming
    );

    // For download, redirect to signed URL
    if (download) {
      // Fetch scenario for filename
      const [scenario] = await db
        .select()
        .from(clientScenarios)
        .where(eq(clientScenarios.id, narrative.scenario_id));

      const sanitizedReference = (scenario?.client_reference || "narrative")
        .replace(/[^a-zA-Z0-9-_]/g, "_")
        .substring(0, 50);
      const dateStr = new Date().toISOString().split("T")[0];
      const filename = `BID_Audio_${sanitizedReference}_${dateStr}.mp3`;

      // Return download info instead of redirect for better UX
      return NextResponse.json({
        downloadUrl: signedUrl,
        filename,
        durationSeconds: narrative.audio_duration_seconds
          ? parseInt(narrative.audio_duration_seconds)
          : null,
      });
    }

    // For streaming, return the signed URL
    return NextResponse.json({
      streamUrl: signedUrl,
      durationSeconds: narrative.audio_duration_seconds
        ? parseInt(narrative.audio_duration_seconds)
        : null,
      voiceUsed: narrative.selected_voice,
    });
  } catch (error) {
    console.error("[AUDIO-API] Error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Failed to get audio",
      },
      { status: 500 }
    );
  }
}
