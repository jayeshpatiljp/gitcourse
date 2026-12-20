# AWS staging foundation

This CDK app defines a deliberately small staging foundation in `ap-south-1`:

- Two-AZ VPC with public and isolated database subnets, and **zero NAT gateways**.
- Private, encrypted PostgreSQL 16 RDS instance (`db.t4g.micro`, 20 GiB gp3, Single-AZ, 1-day backup).
- Generated database password stored in Secrets Manager and encrypted with a customer-managed KMS key.
- Cognito player user pool and short-lived web tokens.
- Encrypted SQS work queue and dead-letter queue.
- Private, versioned S3 media bucket with Block Public Access and TLS enforcement.
- AWS Cost Budget at USD 200/month with actual-spend notifications at USD 100, 150, 180, and 200 when an alert email is supplied.

## Important safety boundaries

This is staging, not a high-availability production deployment. No AWS resources have been created by committing this code. RDS, KMS, S3, Cognito, and SQS can incur charges. The budget is an alert, **not a hard spending stop**; AWS Budgets notifications can arrive after usage is incurred. Review the synthesized template and regional estimate before deploying.

No NAT gateway is provisioned. The database is isolated and not publicly accessible. The API security group is reserved for future ECS tasks; it has no inbound rules. Add only an ALB-to-task ingress rule when the API service is implemented. Do not put the database in public subnets.

## Deploy prerequisites

1. Confirm the AWS account and region. The current default is Mumbai (`ap-south-1`).
2. Provide an alert email address to the CDK context; this address is only used for AWS Budget notifications:
   `npx cdk deploy -c alertEmail=YOUR_ALERT_EMAIL`
3. Bootstrap CDK once in the target account/region using an approved administrator role.
4. Configure GitHub Actions OIDC federation for repository `jayeshpatiljp/gitcourse`, restricted to the intended protected branch and GitHub Environment. Store only the IAM role ARN as a GitHub Actions variable; do not create IAM access keys.
5. Require an environment reviewer for AWS staging deployments and review the CloudFormation diff before approval.

## Cost controls

The USD 200 monthly budget is a ceiling alert, not an enforced cap. Keep staging idle or tear it down when not in use. RDS and KMS can continue to incur charges. The stack intentionally omits NAT, ALB, Redis, ECS, Multi-AZ RDS, and production data. Add these only after the API is implemented and a fresh cost estimate is reviewed.

## Commands

```bash
npm ci
npm run build
npm run synth
npm run diff
npm run deploy:staging -- -c alertEmail=YOUR_ALERT_EMAIL
```

Never run deploy from an unreviewed branch or with long-lived IAM user credentials.
