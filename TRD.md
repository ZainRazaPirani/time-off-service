# Time-Off Microservice: Technical Requirements Document

**Version:** 1.0  
**Date:** April 2026  
**Status:** Final - Ready for Implementation

---

## 1. Problem Statement

ReadyOn (employee-facing UI) and HCM (source of truth) must stay synchronized on leave balances. The challenge: both systems can independently modify balances.

**Scenarios that break naive solutions:**
- HCM grants work anniversary bonus (+5 days) while ReadyOn is processing a request
- Year-end reset happens in HCM; ReadyOn still has stale balance
- ReadyOn accepts request based on cache; HCM later rejects due to concurrent approval
- Network fails mid-sync; unclear if request was recorded in HCM

---

## 2. System Requirements

### 2.1 Functional Requirements
- **Balance queries**: Get employee balance (per employee × location × leave type)
- **Request submission**: Create time-off request with balance validation
- **Request approval**: Manager approves/rejects with audit trail
- **HCM sync**: Synchronize state with HCM (both directions)
- **Divergence detection**: Identify when ReadyOn ≠ HCM
- **Idempotency**: Duplicate requests don't create duplicate entries

### 2.2 Non-Functional Requirements
- **Latency**: Balance check <100ms (p95), request submission <300ms (p95)
- **Availability**: 99%+ uptime (tolerate HCM downtime gracefully)
- **Consistency**: HCM is source of truth; ReadyOn must align within 15 minutes
- **Scalability**: 10K-100K requests/month initially
- **Auditability**: 100% of balance changes logged

---

## 3. Data Model

### 3.1 Core Tables

```sql
-- Employee leave balances (cache)
CREATE TABLE employee_balances (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  leave_type TEXT NOT NULL, -- PTO, SICK, etc.
  current_balance DECIMAL(10,2) NOT NULL,
  balance_as_of_date TIMESTAMP NOT NULL,
  cache_ttl_expires TIMESTAMP,
  last_sync_attempt TIMESTAMP,
  sync_status TEXT, -- IN_SYNC, PENDING, DIVERGED
  hcm_metadata JSON,
  
  UNIQUE(employee_id, location_id, leave_type),
  INDEX(sync_status)
);

-- Time-off requests
CREATE TABLE time_off_requests (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  start_date TIMESTAMP NOT NULL,
  end_date TIMESTAMP NOT NULL,
  duration_days DECIMAL(10,2) NOT NULL,
  
  status TEXT NOT NULL, -- SUBMITTED, APPROVED_L1, APPROVED_L2, REJECTED, HCM_CONFIRMED, HCM_REJECTED
  submitted_at TIMESTAMP,
  submitted_balance DECIMAL(10,2), -- Balance at time of submission (for audit)
  
  -- Approval chain
  approver_id TEXT,
  approved_at TIMESTAMP,
  approval_notes TEXT,
  
  -- HCM sync
  hcm_request_id TEXT,
  hcm_status TEXT,
  pending_hcm_confirmation BOOLEAN DEFAULT FALSE,
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  INDEX(employee_id),
  INDEX(status),
  INDEX(hcm_status)
);

-- Sync event log (for audit and debugging)
CREATE TABLE sync_events (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMP NOT NULL,
  direction TEXT, -- TO_HCM, FROM_HCM
  action TEXT, -- GET_BALANCE, SUBMIT_REQUEST, APPROVE, etc.
  entity_id TEXT, -- which request/balance
  http_status INT,
  error_code TEXT,
  error_message TEXT,
  retry_count INT DEFAULT 0,
  idempotency_key TEXT UNIQUE,
  resolved_at TIMESTAMP,
  
  INDEX(entity_id),
  INDEX(status)
);

-- Audit trail
CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TIMESTAMP NOT NULL,
  actor TEXT, -- who made the change (employee ID or SYSTEM)
  action TEXT, -- BALANCE_UPDATED, REQUEST_CREATED, etc.
  resource_type TEXT,
  resource_id TEXT,
  before_state JSON,
  after_state JSON,
  reason TEXT
);
```

### 3.2 Design Rationale
- **cache_ttl_expires**: Enables efficient cache invalidation queries
- **submitted_balance**: Forensic debugging ("did we show wrong balance?")
- **sync_status**: Track "IN_SYNC" vs "DIVERGED" efficiently
- **hcm_metadata**: Store HCM-specific fields without schema changes
- **idempotency_key**: Prevent duplicate HCM submissions

---

## 4. API Specification

### 4.1 Balance Query
```
GET /api/v1/employees/{employeeId}/balance
Query params:
  - locationId (required)
  - leaveType (required)
  - forceRefresh (optional, default false)

Response 200:
{
  "employeeId": "emp-123",
  "balance": 10.5,
  "balanceAsOfDate": "2024-01-15T14:32:00Z",
  "source": "HCM", // or "CACHE"
  "confidence": "HIGH", // or "LOW" if stale
  "syncStatus": "IN_SYNC" // or "DIVERGED"
}

Response 503 (graceful degradation):
{
  "balance": 10.5,
  "source": "CACHE",
  "confidence": "LOW",
  "warning": "HCM unavailable; balance may be stale (4+ hours old)"
}
```

### 4.2 Submit Request
```
POST /api/v1/requests

{
  "employeeId": "emp-123",
  "locationId": "US-NYC",
  "leaveType": "PTO",
  "startDate": "2024-02-15",
  "endDate": "2024-02-16",
  "notes": "Vacation",
  "idempotencyKey": "uuid" // Client-provided
}

Response 202 Accepted:
{
  "requestId": "req-456",
  "status": "SUBMITTED",
  "submittedBalance": 10.5,
  "balanceAfterRequest": 8.5
}

Response 409 Conflict:
{
  "error": "INSUFFICIENT_BALANCE",
  "currentBalance": 1.5,
  "requested": 2.0,
  "deficit": 0.5
}
```

### 4.3 Approve Request
```
POST /api/v1/requests/{requestId}/approve

{
  "approverId": "mgr-789",
  "decision": "APPROVED", // or "REJECTED"
  "notes": "Looks good"
}

Response 200:
{
  "requestId": "req-456",
  "status": "APPROVED_L1"
}
```

### 4.4 HCM Batch Sync (Inbound)
```
POST /api/v1/admin/sync/balances

{
  "batches": [
    {
      "employeeId": "emp-123",
      "locationId": "US-NYC",
      "leaveType": "PTO",
      "balance": 10.5,
      "asOfDate": "2024-01-15T12:00Z"
    }
  ]
}

Response 200:
{
  "synced": 150,
  "divergences": 3, // balances that were different
  "alerts": [...]
}
```

---

## 5. Synchronization Strategy

### 5.1 The Challenge
Balance can change in HCM independently:
- Work anniversary bonus: HCM grants +5 days
- Year-end reset: HCM grants fresh allotment
- Payroll correction: Manager adjusts balance manually

ReadyOn cache may be stale. We need:
1. **Fast UX** (no 2-second HCM calls on every request)
2. **Accurate validation** (don't approve invalid requests)
3. **Graceful degradation** (work even if HCM is slow)

### 5.2 Hybrid Sync Model

**Default: Use 5-minute cache**
```
GET /balance
  └─ Check local cache
  └─ If cache is fresh (< 5 min): Return it
  └─ Otherwise: Query HCM, update cache
```

**On request submission: Force fresh if stale**
```
POST /request
  └─ If cache is stale (> 2 min): Query HCM first
  └─ Validate request against fresh balance
  └─ Accept request (status: SUBMITTED)
  └─ Queue async HCM confirmation
```

**Async: Validate with HCM**
```
Background job (every 5 minutes):
  └─ For each SUBMITTED request: Call HCM to confirm
  └─ If confirmed: Update status to HCM_CONFIRMED
  └─ If rejected: Update status to HCM_REJECTED
  └─ Retry failed confirmations (exponential backoff)
```

**Nightly: Detect divergence**
```
Nightly batch job:
  └─ Fetch all balances from HCM
  └─ Compare to local cache
  └─ If divergence > 0.5 days: Alert ops
  └─ Update cache (HCM wins)
```

### 5.3 Failure Handling

| Scenario | Handling |
|----------|----------|
| HCM slow during request | Accept request, validate async within 5 min |
| HCM returns insufficient balance | Clear error: "balance changed, try again" |
| HCM unreachable entirely | Return cached balance, mark low confidence, retry async |
| Request approved, HCM later rejects | Status HCM_REJECTED, notify employee, allow resubmit |
| Duplicate request submission | Idempotency key detects, returns same requestId |

---

## 6. Alternative Designs Considered

### Alternative A: Synchronous Validation (Rejected)
**Design**: Every request waits for HCM confirmation
```
POST /request
  ├─ Call HCM: Is balance sufficient? (500ms-2s latency)
  ├─ If yes: Accept request
  └─ If no: Reject immediately
```

**Pros**: Guaranteed correctness, no divergence possible  
**Cons**: Every request takes 500ms-2s, HCM downtime blocks service  
**Verdict**: Unacceptable UX for interactive system

---

### Alternative B: Fully Async (Rejected)
**Design**: Accept all requests, validate later
```
POST /request
  ├─ Accept immediately (optimistic)
  ├─ Queue for HCM sync
  └─ Validate hours later

If HCM rejects: Notify employee retroactively
```

**Pros**: Extremely fast (50ms), decoupled from HCM  
**Cons**: Employee approved for vacation, gets rejected hours later  
**Verdict**: Unacceptable business impact

---

### Alternative C: Hybrid (Selected)
**Design**: Optimistic acceptance + async validation
```
POST /request
  ├─ Use cached balance (5-min TTL)
  ├─ Force fresh query if cache stale
  ├─ Accept request immediately
  └─ Validate with HCM async (5-15 min)

If HCM rejects:
  └─ Update status to HCM_REJECTED
  └─ Clear, actionable error message
```

**Why this wins:**
- Fast UX (50ms response, not 2s)
- Accurate (HCM validates before final confirmation)
- Resilient (works even if HCM is slow)
- Clear semantics (explicit status field)

---

## 7. Key Design Decisions

### Decision 1: Cache TTL = 5 minutes
- Balances don't change constantly
- 5-min window is acceptable for most orgs
- Configurable per-environment

### Decision 2: Optimistic Request Acceptance
- Users need instant feedback
- HCM validation happens async
- Status field is explicit (PENDING_HCM, HCM_CONFIRMED, etc.)

### Decision 3: HCM Always Wins on Divergence
- HCM is source of truth (legal/compliance)
- On divergence: Invalidate cache, re-fetch
- All changes are audited

### Decision 4: Idempotency Keys Required
- Clients provide idempotencyKey on submission
- Service returns same requestId if called twice
- Prevents duplicate entries in HCM

---

## 8. Testing Strategy

### 8.1 Test Categories

**Unit Tests (balance calculation, validation)**
- Balance math (positive, negative, fractional days)
- Request validation (date ranges, dimensions)
- State transitions (SUBMITTED → APPROVED_L1 → HCM_CONFIRMED)
- Dimension matching (employee × location × type)

**Integration Tests (service ↔ mock HCM)**
- Mock HCM server with configurable failures
- Cache TTL expiration
- Retry logic (exponential backoff)
- Idempotency key detection
- Sync event logging

**Scenario Tests (end-to-end workflows)**
1. **Happy path**: Submit → approve → confirm (< 2 sec)
2. **Stale balance**: Submit with concurrent HCM update
3. **HCM unavailable**: Accept with PENDING_HCM, retry, confirm
4. **Concurrent requests**: Overlapping submissions, one rejected
5. **Divergence**: Cache ≠ HCM, auto-recovery
6. **Duplicate submission**: Idempotency key prevents double entry
7. **Request rejection**: HCM rejects, clear error messaging
8. **Balance exhaustion**: Request for more days than available

### 8.2 Coverage Goals
- **Unit tests**: 80%+ line coverage (critical paths 100%)
- **Integration tests**: All HCM interactions covered
- **Scenario tests**: All 8 scenarios above
- **Overall target**: 85%+ code coverage

### 8.3 Mock HCM Server
Real mock endpoints with:
- Configurable delays (simulate latency)
- Configurable failures (timeouts, validation errors)
- Balance change simulation (work anniversary, year-end)
- Request tracking (idempotency)

---

## 9. Success Criteria

### Functional
- ✅ 99.9% of requests validated against current HCM balance
- ✅ 99%+ of valid requests accepted
- ✅ Divergence detected and recovered within 5 minutes
- ✅ Duplicate submissions return same requestId

### Performance
- ✅ Balance check: <100ms (p95)
- ✅ Request submission: <300ms (p95)
- ✅ Cache hit rate: >70%
- ✅ HCM sync confirmation: <1000ms (p95)

### Operational
- ✅ MTTR for HCM failure: <5 minutes
- ✅ Uptime: 99%+ (2.4 hours/month max)
- ✅ Audit completeness: 100% of changes logged

---

## 10. Constraints & Assumptions

**HCM Assumptions**
- REST API available (not batch-only)
- Latency: 200ms-2s typical (5s timeout)
- Uptime: 99.5% reliable
- No webhooks (polling required)

**Organization Assumptions**
- Single approver (manager) initially
- Leave types: PTO, SICK, BEREAVEMENT, PARENTAL, UNPAID
- Approval SLA: 24 hours typical
- No retroactive requests (V2 feature)

**Technical Constraints**
- NestJS framework, SQLite database
- Single database instance (no distributed)
- Balances per employee × location × type

---

## 11. Out of Scope

- Email/SMS notifications
- Calendar integration
- Payroll processing
- Reporting dashboard
- Custom approval workflows (V2+)
- Multi-currency balances
- Partial approval (request 5, approve 3)

---

## 12. Implementation Roadmap

**MVP**
- [ ] Data model + SQLite schema
- [ ] Balance check API
- [ ] Request submission API
- [ ] Single approver workflow
- [ ] Mock HCM server
- [ ] Unit + integration tests (80%+ coverage)

---

**Status: READY FOR IMPLEMENTATION**

All requirements specified. All alternatives analyzed. Ready to build with NestJS + SQLite.

