import { readGoalWorkflow, writeGoalWorkflow } from "@/lib/goalWorkflowRoute";

export const GET = (request: Request) => readGoalWorkflow("qualitative", request);
export const POST = (request: Request) => writeGoalWorkflow("qualitative", request);
