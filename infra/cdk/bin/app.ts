#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { GlobalKnowledgeArenaStack } from "../lib/platform-stack";

const app = new cdk.App();
const account = process.env.CDK_DEFAULT_ACCOUNT;
const region = process.env.CDK_DEFAULT_REGION ?? "ap-south-1";
const alertEmail = app.node.tryGetContext("alertEmail") as string | undefined;

if (!account) {
  throw new Error("CDK_DEFAULT_ACCOUNT is required. Use an authenticated AWS role; do not provide static access keys.");
}

new GlobalKnowledgeArenaStack(app, "GlobalKnowledgeArenaStaging", {
  env: { account, region },
  alertEmail,
  environmentName: "staging",
});
