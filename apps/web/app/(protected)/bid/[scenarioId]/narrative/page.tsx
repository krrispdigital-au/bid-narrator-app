import { Suspense } from "react";
import {
  getScenarioById,
  getNarrativeByScenarioId,
} from "@/app/actions/bid";
import { NarrativePreview } from "@/components/bid/NarrativePreview";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ChevronLeft,
  FileText,
  AlertCircle,
  Volume2,
  CheckCircle2,
} from "lucide-react";
import { RegenerateButton } from "./RegenerateButton";
import { ExportPDFButton } from "./ExportPDFButton";
import { AudioSectionServer } from "./AudioSectionServer";
import { AudioSectionSkeleton } from "./AudioSectionSkeleton";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ scenarioId: string }>;
  searchParams: Promise<{ generated?: string }>;
}

export default async function NarrativeViewPage({ params, searchParams }: PageProps) {
  const { scenarioId } = await params;
  const { generated } = await searchParams;
  const showReadyBanner = generated === "1";

  const [scenarioResult, narrativeResult] = await Promise.all([
    getScenarioById(scenarioId),
    getNarrativeByScenarioId(scenarioId),
  ]);

  if (!scenarioResult.success || !scenarioResult.data) {
    notFound();
  }

  const scenario = scenarioResult.data;

  // If no narrative exists, redirect to scenario page
  if (!narrativeResult.success || !narrativeResult.data) {
    redirect(`/bid/${scenarioId}`);
  }

  const narrative = narrativeResult.data;

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Navigation */}
      <div className="mb-6">
        <Link href={`/bid/${scenarioId}`}>
          <Button variant="ghost">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to Scenario
          </Button>
        </Link>
      </div>

      {/* PDF Ready Banner - shown after redirect from generation */}
      {showReadyBanner && (
        <Card className="mb-6 border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/50">
          <CardContent className="py-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 text-green-600 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold text-green-800 dark:text-green-200">
                  Narrative generated successfully
                </p>
                <p className="text-sm text-green-700 dark:text-green-300">
                  Your BID narrative is ready. Click &quot;Export PDF&quot; above to
                  download.
                </p>
              </div>
              <ExportPDFButton narrativeId={narrative.id} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <FileText className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">BID Narrative</h1>
          </div>
          <p className="text-muted-foreground">
            Client Reference: {scenario.client_reference}
          </p>
        </div>

        <div className="flex gap-2">
          <RegenerateButton scenarioId={scenarioId} />
          <ExportPDFButton narrativeId={narrative.id} />
        </div>
      </div>

      {/* Narrative Content */}
      <NarrativePreview narrative={narrative} showMetadata={true} />

      {/* Audio Narration Section - Suspense for independent loading */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Volume2 className="h-5 w-5" />
            Audio Narration
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<AudioSectionSkeleton />}>
            <AudioSectionServer narrativeId={narrative.id} />
          </Suspense>
        </CardContent>
      </Card>

      {/* Footer Info */}
      <Card className="mt-6">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-muted-foreground mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-medium">Compliance Notice</p>
              <p className="text-sm text-muted-foreground">
                This narrative is generated using AI and should be reviewed by a
                qualified mortgage broker before being used for compliance purposes.
                The lender data and policy information reflects the state at the time
                of generation.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
