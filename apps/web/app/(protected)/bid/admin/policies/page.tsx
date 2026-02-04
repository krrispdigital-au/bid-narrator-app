import { getAllPoliciesAdmin } from "@/app/actions/bid";
import { getCdrPoliciesAction } from "@/app/actions/cdr";
import { db } from "@/lib/drizzle/db";
import { documents } from "@/lib/drizzle/schema";
import { eq } from "drizzle-orm";
import { getCurrentUserId } from "@/lib/auth";
import { PoliciesClient } from "./PoliciesClient";

async function getDocumentsForAdmin() {
  // Get all documents (admin has access to all)
  const docs = await db.select().from(documents).where(eq(documents.status, "completed"));
  return docs;
}

export default async function PoliciesAdminPage() {
  const [policiesResult, docs, cdrPoliciesResult] = await Promise.all([
    getAllPoliciesAdmin(),
    getDocumentsForAdmin(),
    getCdrPoliciesAction(),
  ]);

  return (
    <PoliciesClient
      initialPolicies={policiesResult.success ? policiesResult.data : []}
      documents={docs}
      cdrPolicies={cdrPoliciesResult.success ? cdrPoliciesResult.data : []}
      error={policiesResult.success ? undefined : policiesResult.error}
    />
  );
}
