"use client";

import { useState, useCallback } from "react";
import { GenerateAudioButton } from "./GenerateAudioButton";
import { AudioPlayer } from "./AudioPlayer";
import { useRouter } from "next/navigation";

interface AudioSectionProps {
  narrativeId: string;
  initialStatus: string | null;
  initialDuration: number | null;
  initialVoice: string | null;
}

export function AudioSection({
  narrativeId,
  initialStatus,
  initialDuration,
  initialVoice,
}: AudioSectionProps) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [duration, setDuration] = useState(initialDuration);
  const [voice, setVoice] = useState(initialVoice);

  const handleAudioGenerated = useCallback(() => {
    // Refresh the page data to get updated audio status
    router.refresh();
    setStatus("generated");
  }, [router]);

  const handleRegenerate = useCallback(() => {
    setStatus(null);
  }, []);

  // Show player if audio exists, otherwise show generate button
  if (status === "generated") {
    return (
      <div className="space-y-4">
        <AudioPlayer
          narrativeId={narrativeId}
          status={status}
          durationSeconds={duration}
          voiceUsed={voice}
          onRegenerate={handleRegenerate}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Show player in loading/error state if applicable */}
      {(status === "generating" || status === "error") && (
        <AudioPlayer
          narrativeId={narrativeId}
          status={status}
          durationSeconds={duration}
          voiceUsed={voice}
          onRegenerate={handleRegenerate}
        />
      )}

      {/* Show generate button when no audio or after regenerate */}
      {(!status || status === "pending" || status === "error") && (
        <div className="flex flex-col items-center gap-4 py-6">
          <p className="text-muted-foreground text-center">
            Generate an audio narration of this BID document.
            <br />
            <span className="text-sm">
              Choose a voice and listen to the narrative or download as MP3.
            </span>
          </p>
          <GenerateAudioButton
            narrativeId={narrativeId}
            onAudioGenerated={handleAudioGenerated}
            currentStatus={status}
          />
        </div>
      )}

      {/* Show generating state */}
      {status === "generating" && (
        <p className="text-center text-sm text-muted-foreground">
          Audio is being generated. This may take a minute...
        </p>
      )}
    </div>
  );
}
