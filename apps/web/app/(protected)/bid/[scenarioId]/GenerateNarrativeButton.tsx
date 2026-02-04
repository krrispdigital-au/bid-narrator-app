"use client";

import { useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Sparkles, Loader2, Clock } from "lucide-react";
import { toast } from "sonner";
import { generateNarrative } from "@/app/actions/bid";

interface GenerateNarrativeButtonProps {
  scenarioId: string;
}

// Generation stages for better UX feedback
const GENERATION_STAGES = [
  { key: "preparing", label: "Preparing context...", duration: 2000 },
  { key: "analyzing", label: "Analyzing lender data...", duration: 3000 },
  { key: "generating", label: "Generating narrative...", duration: 15000 },
  { key: "finalizing", label: "Finalizing document...", duration: 2000 },
] as const;

export function GenerateNarrativeButton({
  scenarioId,
}: GenerateNarrativeButtonProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStage, setCurrentStage] = useState(0);
  const generationIdRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleGenerate = useCallback(async () => {
    // Prevent double-submit
    if (isGenerating) {
      toast.info("Generation already in progress");
      return;
    }

    // Generate unique ID for this generation attempt
    const generationId = `${scenarioId}-${Date.now()}`;

    // Check if there's already a pending generation for this scenario
    if (generationIdRef.current) {
      toast.info("A generation is already in progress for this scenario");
      return;
    }

    generationIdRef.current = generationId;
    setIsGenerating(true);
    setCurrentStage(0);

    // Create abort controller for cleanup
    abortControllerRef.current = new AbortController();

    // Start stage progression timer
    const stageTimers: NodeJS.Timeout[] = [];
    let cumulativeTime = 0;

    GENERATION_STAGES.forEach((_, index) => {
      if (index > 0) {
        cumulativeTime += GENERATION_STAGES[index - 1].duration;
        const timer = setTimeout(() => {
          if (generationIdRef.current === generationId) {
            setCurrentStage(index);
          }
        }, cumulativeTime);
        stageTimers.push(timer);
      }
    });

    try {
      const startTime = Date.now();
      const result = await generateNarrative(scenarioId);
      const duration = Date.now() - startTime;

      // Clear stage timers
      stageTimers.forEach(clearTimeout);

      if (result.success) {
        toast.success(`Narrative generated in ${(duration / 1000).toFixed(1)}s`);
        // Use hard navigation to ensure fresh data load and proper redirect to narrative page
        window.location.href = `/bid/${scenarioId}/narrative?generated=1`;
      } else {
        toast.error(result.error || "Failed to generate narrative");
      }
    } catch (error) {
      // Clear stage timers
      stageTimers.forEach(clearTimeout);

      if (error instanceof Error && error.name === "AbortError") {
        toast.info("Generation cancelled");
      } else {
        console.error("Generation error:", error);
        toast.error("Failed to generate narrative. Please try again.");
      }
    } finally {
      // Only reset if this is still the current generation
      if (generationIdRef.current === generationId) {
        setIsGenerating(false);
        setCurrentStage(0);
        generationIdRef.current = null;
        abortControllerRef.current = null;
      }
    }
  }, [scenarioId, isGenerating]);

  const currentStageInfo = GENERATION_STAGES[currentStage];

  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        onClick={handleGenerate}
        disabled={isGenerating}
        className="min-w-[200px]"
      >
        {isGenerating ? (
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4 mr-2" />
        )}
        {isGenerating ? currentStageInfo.label : "Generate Narrative"}
      </Button>

      {isGenerating && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          <span>Usually takes 15-30 seconds</span>
        </div>
      )}
    </div>
  );
}
