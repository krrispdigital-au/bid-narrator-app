"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Mic, Loader2, ChevronDown, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { getAvailableVoices } from "@/app/actions/bid";

interface GenerateAudioButtonProps {
  narrativeId: string;
  onAudioGenerated?: () => void;
  currentStatus?: string | null;
}

interface Voice {
  id: string;
  name: string;
  displayName: string;
  languageCode: string;
  description: string;
}

export function GenerateAudioButton({
  narrativeId,
  onAudioGenerated,
  currentStatus,
}: GenerateAudioButtonProps) {
  const [isGenerating, setIsGenerating] = useState(
    currentStatus === "generating"
  );
  const [selectedVoice, setSelectedVoice] = useState<string>("en-AU-Journey-F");
  const [voices, setVoices] = useState<Voice[]>([]);
  const [isLoadingVoices, setIsLoadingVoices] = useState(true);

  // Load available voices
  useEffect(() => {
    async function loadVoices() {
      const result = await getAvailableVoices();
      if (result.success && result.data) {
        setVoices(result.data);
      }
      setIsLoadingVoices(false);
    }
    loadVoices();
  }, []);

  // Poll for status if generating
  useEffect(() => {
    if (!isGenerating) return;

    const pollInterval = setInterval(async () => {
      try {
        const response = await fetch(
          `/api/bid/${narrativeId}/audio?status=true`
        );
        const data = await response.json();

        if (data.status === "generated") {
          setIsGenerating(false);
          toast.success("Audio narration generated successfully");
          onAudioGenerated?.();
          clearInterval(pollInterval);
        } else if (data.status === "error") {
          setIsGenerating(false);
          toast.error(data.errorMessage || "Audio generation failed");
          clearInterval(pollInterval);
        }
      } catch (error) {
        console.error("Error polling audio status:", error);
      }
    }, 2000);

    return () => clearInterval(pollInterval);
  }, [isGenerating, narrativeId, onAudioGenerated]);

  const handleGenerate = async () => {
    setIsGenerating(true);

    try {
      const response = await fetch(`/api/bid/${narrativeId}/audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voice: selectedVoice }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to start audio generation");
      }

      const data = await response.json();

      if (data.success) {
        toast.success("Audio narration generated successfully");
        setIsGenerating(false);
        onAudioGenerated?.();
      }
    } catch (error) {
      console.error("Audio generation error:", error);
      setIsGenerating(false);
      toast.error(
        error instanceof Error ? error.message : "Failed to generate audio"
      );
    }
  };

  // Group voices by language
  const auVoices = voices.filter((v) => v.languageCode === "en-AU");
  const usVoices = voices.filter((v) => v.languageCode === "en-US");

  const selectedVoiceInfo = voices.find((v) => v.id === selectedVoice);

  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={isGenerating || isLoadingVoices}>
            <Volume2 className="h-4 w-4 mr-2" />
            {selectedVoiceInfo?.displayName || "Select Voice"}
            <ChevronDown className="h-4 w-4 ml-2" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Australian English</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={selectedVoice}
            onValueChange={setSelectedVoice}
          >
            {auVoices.map((voice) => (
              <DropdownMenuRadioItem key={voice.id} value={voice.id}>
                <div className="flex flex-col">
                  <span>{voice.displayName}</span>
                  <span className="text-xs text-muted-foreground">
                    {voice.description}
                  </span>
                </div>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>US English</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={selectedVoice}
            onValueChange={setSelectedVoice}
          >
            {usVoices.map((voice) => (
              <DropdownMenuRadioItem key={voice.id} value={voice.id}>
                <div className="flex flex-col">
                  <span>{voice.displayName}</span>
                  <span className="text-xs text-muted-foreground">
                    {voice.description}
                  </span>
                </div>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button onClick={handleGenerate} disabled={isGenerating}>
        {isGenerating ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Mic className="h-4 w-4 mr-2" />
        )}
        {isGenerating ? "Generating Audio..." : "Generate Audio"}
      </Button>
    </div>
  );
}
