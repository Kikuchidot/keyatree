import { readGoalWorkflow, writeGoalWorkflow } from "@/lib/goalWorkflowRoute";

export const GET = (request: Request) => readGoalWorkflow("quantitative", request);
export const POST = (request: Request) => writeGoalWorkflow("quantitative", request);
