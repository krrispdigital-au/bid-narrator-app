import { getNarrativeAudioStatus } from "@/app/actions/bid";
import { AudioSection } from "./AudioSection";

interface AudioSectionServerProps {
  narrativeId: string;
}

/**
 * Server component that fetches audio status and renders AudioSection
 * Can be wrapped in Suspense for independent loading
 */
export async function AudioSectionServer({
  narrativeId,
}: AudioSectionServerProps) {
  const audioStatusResult = await getNarrativeAudioStatus(narrativeId);
  const audioStatus = audioStatusResult.success ? audioStatusResult.data : null;

  return (
    <AudioSection
      narrativeId={narrativeId}
      initialStatus={audioStatus?.status || null}
      initialDuration={audioStatus?.durationSeconds || null}
      initialVoice={audioStatus?.voiceUsed || null}
    />
  );
}
