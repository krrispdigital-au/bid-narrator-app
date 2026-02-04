import { getActiveLenders } from "@/app/actions/bid";
import { ScenarioWizard } from "@/components/bid/ScenarioWizard";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ChevronLeft, AlertCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function NewScenarioPage() {
  const lendersResult = await getActiveLenders();
  const lenders = lendersResult.success ? lendersResult.data : [];

  if (lenders.length < 3) {
    return (
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        <Link href="/bid">
          <Button variant="ghost" className="mb-6">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to BID
          </Button>
        </Link>

        <Card className="border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950">
          <CardContent className="py-8 text-center">
            <AlertCircle className="h-12 w-12 mx-auto text-orange-600 mb-4" />
            <h2 className="text-xl font-semibold mb-2">Setup Required</h2>
            <p className="text-muted-foreground mb-4 max-w-md mx-auto">
              At least 3 active lenders are required to create a BID scenario.
              Currently {lenders.length} lender{lenders.length !== 1 ? "s" : ""}{" "}
              available.
            </p>
            <Link href="/bid/admin/lenders">
              <Button>Configure Lenders</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-3xl">
      <div className="mb-6">
        <Link href="/bid">
          <Button variant="ghost">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to BID
          </Button>
        </Link>
      </div>

      <div className="mb-8">
        <h1 className="text-2xl font-bold mb-2">New Client Scenario</h1>
        <p className="text-muted-foreground">
          Enter your client&apos;s details to generate an RG 273 compliant Best
          Interests Duty narrative.
        </p>
      </div>

      <ScenarioWizard lenders={lenders} />
    </div>
  );
}
