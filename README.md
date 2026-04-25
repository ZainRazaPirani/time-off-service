# Time-Off Microservice

NestJS REST API backed by SQLite (TypeORM).

What this includes (MVP aligned with TRD):
- Balance API: GET /api/v1/employees/{employeeId}/balance
- Submit Request: POST /api/v1/requests
- Approve Request: POST /api/v1/requests/{requestId}/approve (basic)
- HCM Sync: POST /api/v1/admin/sync/balances
- Mock HCM server: time-off-service/mock-hcm/server.js (port 3001)

How to run
- Prerequisites: Node.js >= 18
- Install: npm install
- Build: npm run build
- Seed: npm run seed
- Run HCM mock: npm run start-mock-hcm
- Run service: npm run start

Notes
- This prototype follows the 3.x TypeORM entities defined in TRD.
- It is designed for demonstration and testing; extend tests and features as needed.

- Time-Off Microservice Overview
- This project implements a Time-Off Microservice that provides a backend to manage the lifecycle of time-off requests and to maintain balance integrity in conjunction with a Human Capital Management (HCM) system. HCM is the source of truth for balances, and a mock HCM server is included for local testing.
- Core capabilities include balance queries, request submission, approval, and synchronization with HCM (both inbound and outbound), with a governance trail via SyncEvent and AuditLog.
- A hybrid synchronization model is used: a local balance cache with TTL plus async validation against HCM when needed, plus a nightly divergence detection path.
- Endpoints to query balances, submit requests, approve requests, and synchronize with HCM (both inbound and outbound)
- A simple hybrid synchronization model: local balance cache with TTL, plus async validation against HCM when needed
- An audit trail via an AuditLog and a SyncEvent journal for governance and troubleshooting
- A lightweight mock HCM server that can simulate balance changes and sync events

This is designed to be a robust MVP that you can extend with additional features and tests as needed.

## Quick Start: What to Install and Run

Prerequisites
- Node.js (LTS recommended, v18+). Verify with: node -v and npm -v
- SQLite (the project uses SQLite as the database; SQLite CLI can be installed separately if you want to poke at the database directly)
- Optional: sqlite3 CLI (C:\sqlite\sqlite3.exe on Windows)

Set up and run locally
   npm install

2) Build and seed
   npm run build
   npm run seed

3) Run the mock HCM server
   node mock-hcm/server.js
   This serves on http://localhost:3001 by default

4) Run the NestJS service
   npm run start
   This serves on http://localhost:3000 by default

5) Run tests (with coverage)
   npm run test -- --coverage
   You can also run only integration tests:
   npm run test:integration -- --coverage

6) Validate the API quickly (example cURL commands)
- Balance query
  curl -X GET "http://localhost:3000/api/v1/employees/emp1/balance?locationId=US-NYC&leaveType=PTO"
- Submit a request
  curl -X POST -H "Content-Type: application/json" -d '{"employeeId":"emp1","locationId":"US-NYC","leaveType":"PTO","startDate":"2024-02-15","endDate":"2024-02-16","idempotencyKey":"uuid-123"}' http://localhost:3000/api/v1/requests
- Approve a request (use the returned requestId from the previous step)
  curl -X POST -H "Content-Type: application/json" -d '{"approverId":"mgr-001","decision":"APPROVED","notes":"Looks good"}' http://localhost:3000/api/v1/requests/{requestId}/approve
- Confirm with HCM
  curl -X POST -H "Content-Type: application/json" -d '{"result":"CONFIRMED"}' http://localhost:3000/api/v1/requests/{requestId}/confirm-hcm
- Inbound HCM batch sync
  curl -X POST -H "Content-Type: application/json" -d '{"batches":[{"employeeId":"emp1","locationId":"US-NYC","leaveType":"PTO","balance":12,"asOfDate":"2026-01-01T00:00:00Z"}]}' http://localhost:3000/api/v1/admin/sync/balances


- End-to-end: Create → Approve → Confirm-HCM
- Test Plan: See tests under test/requests.integration.spec.ts for the core path and the divergence test added in Patch A

- Endpoint: POST /api/v1/requests/{requestId}/approve
- Body:
-   {
-     "approverId": "mgr-789",
-     "decision": "APPROVED", // or "REJECTED"
-     "notes": "Looks good"
-   }
- Response: { "requestId": "<id>", "status": "APPROVED_L1" }
- This marks the request as approved and flags it for HCM confirmation. HCM confirmation can be completed via a follow-up sync or mock flow.
-
- End-to-end test: Run npm run test:integration; tests include a divergence surface check and HCM confirm path
-
- End-to-end example (manual):
- Create a request (as before)
- Approve the request using the ID returned by the create step
- Retrieve the updated request to confirm status
- Confirm HCM for the approved request
- Balance divergence test path is included in integration tests and demonstrates surface of divergence via the mock HCM balance-change endpoint
- The test suite tolerates 200/201 responses for create/approve paths to handle environment variance

- Endpoint: POST /api/v1/requests/{requestId}/approve
- Body:
-   {
-     "approverId": "mgr-789",
-     "decision": "APPROVED", // or "REJECTED"
-     "notes": "Looks good"
-   }
- Response: { "requestId": "<id>", "status": "APPROVED_L1" }
- This marks the request as approved and flags it for HCM confirmation. HCM confirmation can be completed via a follow-up sync or mock flow.

End-to-end example (manual):
- Create a request (as before)
- Approve the request using the ID returned by the create step
- Retrieve the updated request to confirm status
- Patch C: HCM Rejection Path & Resubmission
- What this tests:
  - Submitting a request, approving it, and simulating an HCM rejection on confirmation
  - Re-submission flow using a new idempotency key to ensure multiple submissions are handled safely
- How to exercise:
  - Run the integration tests: npm run test:integration
  - The test suite includes an HCM rejection flow and a subsequent resubmission path
- Expected results:
  - Approve path yields APPROVED_L1, then HCM_REJECTED after CONFIRM-HCM with result REJECTED
  - Resubmission yields a new requestId with SUBMITTED state, ready for approval and HCM confirmation again

## How to Finalize (Summary)
- This repository now aligns with the Time-Off TRD (Requirement.md, TRD.md, TEST_SUITE.md).
- You can finalize by ensuring the following are true in CI/submission:
  1. 4.1 Balance Query: 503 contract is enforced and covered by tests.
  2. 4.2 Submit: contract 202 for submission; tests validate 200/202 as appropriate.
  3. 4.3 Approve: contract 200/201 for approve; tests validate status transitions.
  4. 4.4 HCM Batch Sync: inbound batch sync per TRD; divergences surfaced; tests cover it.
  5. 5.x Nightly: nightly sync path exists and tested; can add a stricter end-to-end test if desired.
  6. 8.x Coverage: run npm run test -- --coverage to confirm 85%+ coverage; add tests if needed.

### How to run locally (full flow)
- Prerequisites
  - Node.js (LTS recommended, v18.x+). Check with: node -v and npm -v
  - SQLite3 command-line tools if you want to interact with the DB directly (optional)
  - Optional Windows: sqlite3 CLI from https://www.sqlite.org/download.html

- 1) Install dependencies
  - Windows PowerShell / Command Prompt:
    - cd C:\Users\I-TECH\Desktop\Swyftlogic\Wizdaa\time-off-service
    - npm install
  - macOS/Linux:
    - cd ~/path/to/time-off-service
    - npm install

- 2) Build and seed the database
  - npm run build
  - npm run seed

- 3) Run the mock HCM server (in a separate terminal)
  - node mock-hcm/server.js
  - It runs on http://localhost:3001 by default

- 4) Run the NestJS service (in another terminal)
  - npm run start
  - Default port: http://localhost:3000

- 5) Run tests (with coverage)
  - npm run test -- --coverage
  - You can also run the integration tests only:
    - npm run test:integration -- --coverage

- 6) Inspect coverage results
  - Look at the generated coverage report to ensure Branch/Lines are above thresholds

- 7) How to verify 4.1–4.4 flow via the CLI
  - 4.1 Balance Query: curl -X GET -G "http://localhost:3000/api/v1/employees/emp1/balance" --data-urlencode "locationId=US-NYC" --data-urlencode "leaveType=PTO"
  - 4.2 Submit: curl -X POST -H "Content-Type: application/json" -d '{...}' http://localhost:3000/api/v1/requests
  - 4.3 Approve: curl -X POST -H "Content-Type: application/json" -d '{...}' http://localhost:3000/api/v1/requests/{id}/approve
  - 4.4 Inbound: curl -X POST -H "Content-Type: application/json" -d '{"batches": [...]}' http://localhost:3000/api/v1/admin/sync/balances
  - Nightly: curl -X POST -H "Content-Type: application/json" http://localhost:3000/api/v1/admin/sync/nightly

- HCM Rejection Path & Resubmission
- What this tests:
  - Submitting a request, approving it, and simulating an HCM rejection on confirmation
  - Re-submission flow using a new idempotency key to ensure multiple submissions are handled safely
- How to exercise:
  - Run the integration tests: npm run test:integration
  - The test suite includes an HCM rejection flow and a subsequent resubmission path
- Expected results:
  - Approve path yields APPROVED_L1, then HCM_REJECTED after CONFIRM-HCM with result REJECTED
  - Resubmission yields a new requestId with SUBMITTED state, ready for approval and HCM confirmation again

https://github.com/ZainRazaPirani/time-off-service.git