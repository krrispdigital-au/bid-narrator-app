/**
 * Text-to-Speech Service
 *
 * Generates audio narration for BID narratives using Google Cloud Text-to-Speech.
 * Supports multiple voices optimized for Australian English mortgage content.
 */

import { TextToSpeechClient, protos } from "@google-cloud/text-to-speech";
import { Storage } from "@google-cloud/storage";
import { env } from "@/lib/env";

// Available voice options for BID narration
// Using Journey voices for natural, conversational tone suitable for financial advice
export const TTS_VOICES = {
  // Australian English voices (preferred for Australian mortgage context)
  "en-AU-Journey-F": {
    name: "en-AU-Journey-F",
    displayName: "Australian Female (Journey)",
    languageCode: "en-AU",
    description: "Natural, conversational Australian female voice",
  },
  "en-AU-Journey-D": {
    name: "en-AU-Journey-D",
    displayName: "Australian Male (Journey)",
    languageCode: "en-AU",
    description: "Natural, conversational Australian male voice",
  },
  "en-AU-Neural2-A": {
    name: "en-AU-Neural2-A",
    displayName: "Australian Female (Neural)",
    languageCode: "en-AU",
    description: "Professional Australian female voice",
  },
  "en-AU-Neural2-B": {
    name: "en-AU-Neural2-B",
    displayName: "Australian Male (Neural)",
    languageCode: "en-AU",
    description: "Professional Australian male voice",
  },
  // US English fallback voices
  "en-US-Journey-F": {
    name: "en-US-Journey-F",
    displayName: "US Female (Journey)",
    languageCode: "en-US",
    description: "Natural, conversational US female voice",
  },
  "en-US-Journey-D": {
    name: "en-US-Journey-D",
    displayName: "US Male (Journey)",
    languageCode: "en-US",
    description: "Natural, conversational US male voice",
  },
} as const;

export type VoiceName = keyof typeof TTS_VOICES;
export const DEFAULT_VOICE: VoiceName = "en-AU-Journey-F";

// TTS configuration
const TTS_CONFIG = {
  // Audio encoding: MP3 for broad compatibility
  audioEncoding:
    protos.google.cloud.texttospeech.v1.AudioEncoding.MP3 as number,
  // Speaking rate: slightly slower for clarity on financial content
  speakingRate: 0.95,
  // Pitch: neutral
  pitch: 0,
  // Volume gain: slight boost for clarity
  volumeGainDb: 1.0,
  // Sample rate for high-quality audio
  sampleRateHertz: 24000,
} as const;

// GCS bucket for audio files (using existing storage bucket)
const AUDIO_GCS_PREFIX = "bid-audio";

// Lazy initialization singletons
let ttsClient: TextToSpeechClient | null = null;
let storageClient: Storage | null = null;

/**
 * Get Google Cloud credentials from environment
 */
function getCredentials(): object {
  if (!env.GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY) {
    throw new Error("GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY is not configured");
  }

  try {
    const decoded = Buffer.from(
      env.GOOGLE_CLOUD_SERVICE_ACCOUNT_KEY,
      "base64"
    ).toString("utf8");
    return JSON.parse(decoded);
  } catch (error) {
    console.error("[TTS] Failed to parse service account key:", error);
    throw new Error("Invalid service account key format");
  }
}

/**
 * Get Text-to-Speech client with lazy initialization
 */
function getTTSClient(): TextToSpeechClient {
  if (!ttsClient) {
    console.log("[TTS] Initializing Text-to-Speech client...");
    const credentials = getCredentials();

    ttsClient = new TextToSpeechClient({
      projectId: env.GOOGLE_CLOUD_PROJECT_ID,
      credentials: credentials as { client_email: string; private_key: string },
    });

    console.log("[TTS] Text-to-Speech client initialized");
  }
  return ttsClient;
}

/**
 * Get Storage client with lazy initialization
 */
function getStorageClient(): Storage {
  if (!storageClient) {
    console.log("[TTS] Initializing Storage client...");
    const credentials = getCredentials();

    storageClient = new Storage({
      projectId: env.GOOGLE_CLOUD_PROJECT_ID,
      credentials,
    });

    console.log("[TTS] Storage client initialized");
  }
  return storageClient;
}

/**
 * Result of TTS generation
 */
export interface TTSGenerationResult {
  gcsPath: string;
  durationSeconds: number;
  voiceUsed: VoiceName;
  characterCount: number;
}

/**
 * Prepare narrative text for TTS
 * - Removes markdown formatting
 * - Adds pauses at section boundaries
 * - Cleans up special characters
 */
function prepareTextForTTS(markdown: string): string {
  let text = markdown;

  // Replace markdown headers with pauses
  text = text.replace(/^#{1,6}\s+(.+)$/gm, "\n\n$1.\n\n");

  // Replace markdown bold/italic
  text = text.replace(/\*\*(.+?)\*\*/g, "$1");
  text = text.replace(/\*(.+?)\*/g, "$1");
  text = text.replace(/_(.+?)_/g, "$1");

  // Replace markdown links with just the text
  text = text.replace(/\[(.+?)\]\(.+?\)/g, "$1");

  // Replace markdown tables with readable format
  text = text.replace(/\|/g, ", ");
  text = text.replace(/-{3,}/g, "");

  // Replace bullet points
  text = text.replace(/^[-*]\s+/gm, "");

  // Clean up multiple newlines
  text = text.replace(/\n{3,}/g, "\n\n");

  // Replace currency symbols for better pronunciation
  text = text.replace(/\$(\d+(?:,\d{3})*(?:\.\d{2})?)/g, "$1 dollars");

  // Replace percentage signs
  text = text.replace(/(\d+(?:\.\d+)?)\s*%/g, "$1 percent");

  // Clean up extra whitespace
  text = text.trim();

  return text;
}

/**
 * Estimate audio duration based on character count
 * Average speaking rate is ~150 words per minute
 * Average word length is ~5 characters
 * So ~750 characters per minute
 */
function estimateDuration(characterCount: number): number {
  const charsPerMinute = 750 * TTS_CONFIG.speakingRate;
  return Math.ceil((characterCount / charsPerMinute) * 60);
}

/**
 * Generate audio narration for a BID narrative
 */
export async function generateNarrativeAudio(
  narrativeId: string,
  userId: string,
  fullMarkdown: string,
  voiceName: VoiceName = DEFAULT_VOICE
): Promise<TTSGenerationResult> {
  console.log(`[TTS] Starting audio generation for narrative ${narrativeId}`);

  const voice = TTS_VOICES[voiceName];
  if (!voice) {
    throw new Error(`Invalid voice: ${voiceName}`);
  }

  // Prepare text for TTS
  const text = prepareTextForTTS(fullMarkdown);
  const characterCount = text.length;

  console.log(`[TTS] Prepared text: ${characterCount} characters`);

  // Check character limit (Google TTS limit is 5000 bytes per request)
  // For longer texts, we'll need to split and concatenate
  const MAX_CHARS_PER_REQUEST = 4500;
  const textChunks: string[] = [];

  if (characterCount > MAX_CHARS_PER_REQUEST) {
    // Split by paragraphs to maintain natural breaks
    const paragraphs = text.split(/\n\n+/);
    let currentChunk = "";

    for (const paragraph of paragraphs) {
      if ((currentChunk + paragraph).length > MAX_CHARS_PER_REQUEST) {
        if (currentChunk) {
          textChunks.push(currentChunk.trim());
        }
        currentChunk = paragraph;
      } else {
        currentChunk += (currentChunk ? "\n\n" : "") + paragraph;
      }
    }
    if (currentChunk) {
      textChunks.push(currentChunk.trim());
    }
  } else {
    textChunks.push(text);
  }

  console.log(`[TTS] Split into ${textChunks.length} chunks`);

  // Generate audio for each chunk
  const client = getTTSClient();
  const audioBuffers: Buffer[] = [];

  for (let i = 0; i < textChunks.length; i++) {
    const chunk = textChunks[i];
    console.log(`[TTS] Generating audio for chunk ${i + 1}/${textChunks.length}`);

    const request: protos.google.cloud.texttospeech.v1.ISynthesizeSpeechRequest =
      {
        input: { text: chunk },
        voice: {
          languageCode: voice.languageCode,
          name: voice.name,
        },
        audioConfig: {
          audioEncoding: TTS_CONFIG.audioEncoding,
          speakingRate: TTS_CONFIG.speakingRate,
          pitch: TTS_CONFIG.pitch,
          volumeGainDb: TTS_CONFIG.volumeGainDb,
          sampleRateHertz: TTS_CONFIG.sampleRateHertz,
        },
      };

    const [response] = await client.synthesizeSpeech(request);

    if (!response.audioContent) {
      throw new Error(`TTS failed for chunk ${i + 1}: No audio content returned`);
    }

    audioBuffers.push(
      Buffer.isBuffer(response.audioContent)
        ? response.audioContent
        : Buffer.from(response.audioContent as Uint8Array)
    );
  }

  // Concatenate audio buffers (for MP3, simple concatenation works)
  const fullAudio = Buffer.concat(audioBuffers);
  console.log(`[TTS] Total audio size: ${fullAudio.length} bytes`);

  // Upload to GCS
  const timestamp = Date.now();
  const gcsPath = `${AUDIO_GCS_PREFIX}/${userId}/${narrativeId}-${timestamp}.mp3`;

  const storage = getStorageClient();
  const bucket = storage.bucket(env.GOOGLE_CLOUD_STORAGE_BUCKET);
  const file = bucket.file(gcsPath);

  await file.save(fullAudio, {
    contentType: "audio/mpeg",
    metadata: {
      narrativeId,
      userId,
      voiceUsed: voiceName,
      characterCount: characterCount.toString(),
      generatedAt: new Date().toISOString(),
    },
  });

  console.log(`[TTS] Audio uploaded to GCS: ${gcsPath}`);

  const durationSeconds = estimateDuration(characterCount);

  return {
    gcsPath,
    durationSeconds,
    voiceUsed: voiceName,
    characterCount,
  };
}

/**
 * Generate a signed URL for audio download/streaming
 */
export async function getAudioSignedUrl(
  gcsPath: string,
  expiresInSeconds: number = 3600
): Promise<string> {
  const storage = getStorageClient();
  const bucket = storage.bucket(env.GOOGLE_CLOUD_STORAGE_BUCKET);
  const file = bucket.file(gcsPath);

  const [signedUrl] = await file.getSignedUrl({
    version: "v4",
    action: "read",
    expires: Date.now() + expiresInSeconds * 1000,
  });

  return signedUrl;
}

/**
 * Delete audio file from GCS
 */
export async function deleteAudioFile(gcsPath: string): Promise<void> {
  const storage = getStorageClient();
  const bucket = storage.bucket(env.GOOGLE_CLOUD_STORAGE_BUCKET);
  const file = bucket.file(gcsPath);

  try {
    await file.delete();
    console.log(`[TTS] Deleted audio file: ${gcsPath}`);
  } catch (error) {
    console.error(`[TTS] Failed to delete audio file: ${gcsPath}`, error);
    throw error;
  }
}

/**
 * Get list of available voices for UI
 */
export function getAvailableVoices() {
  return Object.entries(TTS_VOICES).map(([key, voice]) => ({
    id: key as VoiceName,
    ...voice,
  }));
}
