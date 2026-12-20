# Global Knowledge Arena — AWS platform architecture

## Goals

Build a real global knowledge competition platform with auditable scoring, country rankings, live matches, and a governed question bank. The current Next.js experience remains the web client; practice mode remains available while server-backed features are introduced.

## Proposed production topology

- **Web:** Next.js on Vercel. Public pages and static assets stay at the edge. All privileged operations call the backend; the browser never connects directly to PostgreSQL or AWS credentials.
- **Identity:** Amazon Cognito User Pools for player sign-up/sign-in and JWT issuance. The API validates issuer, audience, signature, expiry, and scopes/roles. Admin roles are assigned only through a controlled operator workflow.
- **API:** TypeScript service on ECS Fargate behind an Application Load Balancer. Use a separate service/task definition from the web deployment. API owns all question delivery, answer validation, scoring, leaderboard writes, matchmaking, and admin authorization.
- **Database:** Amazon RDS for PostgreSQL in private subnets, encrypted with a customer-managed KMS key, automated backups, point-in-time recovery, deletion protection, and TLS-required connections. Start with Multi-AZ for production; use a smaller isolated non-production database for previews.
- **Realtime:** ECS Fargate WebSocket gateway behind an ALB. Redis/ElastiCache is the shared ephemeral coordination layer for matchmaking queues, presence, room fan-out, and distributed locks. PostgreSQL remains the durable source of truth.
- **Async jobs:** SQS queues plus ECS worker service for leaderboard aggregation, notifications, cleanup, and question import/validation. Use a dead-letter queue and idempotent consumers.
- **Object storage:** S3 for question media/import files, with Block Public Access, versioning, encryption, lifecycle rules, and CloudFront for public approved media only.
- **Secrets and keys:** Secrets Manager for database credentials and service secrets; KMS for encryption. Prefer ECS task roles and Vercel OIDC federation for CI/CD. Never store AWS access keys in GitHub, source code, or chat.
- **Observability:** CloudWatch structured logs, metrics, alarms, traces, ALB access logs, RDS Performance Insights, and audit events for privileged actions.

## Request and trust boundaries

1. The browser authenticates with Cognito and receives short-lived tokens.
2. The browser sends tokens to the API over HTTPS/WSS.
3. The API validates tokens and enforces per-user, per-match, and admin authorization.
4. Only the API and worker task roles can access RDS/Redis/SQS/S3.
5. The API selects questions and keeps answer keys server-side. It returns only public question text and choices.
6. Answers are scored server-side in a database transaction. Clients cannot submit points, country totals, or correctness.
7. Each accepted answer creates an immutable scoring event with a unique idempotency key. Aggregates are derived from those events.
8. Admin question edits are versioned and audited; published question versions are immutable.

## Scoring and leaderboard invariants

- A match has a server-generated question order, start/end times, and authoritative deadline.
- Each question can be answered once per player per match. A unique constraint rejects duplicate submissions.
- The API computes correctness and points from the published question version, server receipt time, and match rules.
- Score events are append-only and idempotent. Corrections are compensating events, never silent edits.
- Country is snapshotted when a competition starts so a later profile change cannot rewrite historical results.
- Country leaderboard totals are aggregated from verified events; ties use a deterministic policy documented in the API.
- Rankings are never fabricated or seeded with fake users. Empty or early leaderboards display honest zero/insufficient-data states.

## Matchmaking lifecycle

The match lifecycle is: queued -> matched -> ready -> in_progress -> completed, cancelled, or expired.

Queue entries carry region, mode, skill band, country preference, enqueue time, and an expiry. Redis coordinates low-latency matching; the durable match and player membership are committed to PostgreSQL before players are notified. A worker/lease reaper handles abandoned queues. Reconnects restore match state from the API, not from client memory.

## Question-bank governance

- Draft -> review -> approved -> published -> retired.
- Each edit creates a new immutable version with provenance, source URL, license/usage note, reviewer, and timestamps.
- Required fields: category, difficulty, locale, prompt, options, correct option, explanation, source/provenance, and status.
- Validation checks duplicate prompts, ambiguous choices, answer count, correct-option membership, and required citations.
- Only approved/published versions are eligible for live scoring.
- Bulk imports land in a quarantine state until validated and reviewed.

## Deployment environments

- development: local or isolated sandbox resources, synthetic test data only.
- preview: separate database/schema and Cognito app client; no production data.
- production: private subnets, Multi-AZ database, deletion protection, alarms, backups, rate limits, WAF, and change-reviewed migrations.

## Rollout plan

1. Stabilize the web build and add secure configuration boundaries.
2. Provision identity, network, database, and API infrastructure using reviewed IaC.
3. Apply schema migrations and seed only reviewed, attributed questions.
4. Implement player profiles, question delivery, answer submission, and append-only scoring.
5. Build verified individual and country leaderboards.
6. Add Redis-backed matchmaking and WebSocket match rooms.
7. Add the admin question workflow, audit log, import/validation tools, and operational dashboards.
8. Load-test, threat-model, run backup/restore and failover exercises, then enable production traffic gradually.

## Cost and deployment guardrails

Do not provision production infrastructure until AWS account, region, budget ceiling, and environment strategy are confirmed. RDS Multi-AZ, ElastiCache, NAT gateways, ALB, Fargate, and data transfer create ongoing charges. Start with a non-production environment and explicit budget alarms; production sizing should follow measured concurrency and load tests.
