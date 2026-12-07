import type { Metadata } from "next";

import { WorkflowClient } from "@/features/workflow/WorkflowClient";

export const metadata: Metadata = { title: "Workflow" };

/**
 * Multi-step workflow demo. The page itself is a Server Component (so it can
 * export metadata); the interactive form lives in `WorkflowClient`.
 */
export default function WorkflowPage() {
  return <WorkflowClient />;
}
