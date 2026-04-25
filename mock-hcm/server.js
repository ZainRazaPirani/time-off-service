// Lightweight Express mock of an HCM service for testing
const express = require('express');
const bodyParser = require('body-parser');
const app = express();
const port = 3001;

app.use(bodyParser.json());

let balances = {
  // example structure: 'emp1|US-NYC|PTO': { balance: 10, asOfDate: new Date().toISOString() }
};
let requests = [];
let failureMode = { mode: 'none', duration: 0 };
let delayMs = 0;
let pendingConfirmations = {};

function key(emp, loc, lt) {
  return `${emp}|${loc}|${lt}`;
}

app.get('/employee/:employeeId/balance', (req, res) => {
  const { employeeId } = req.params;
  const { locationId, leaveType } = req.query;
  const k = key(employeeId, locationId, leaveType);
  const b = balances[k] || { balance: 10, asOfDate: new Date().toISOString() };
  const payload = {
    balance: b.balance,
    asOfDate: b.asOfDate,
    dimensions: { employeeId, locationId, leaveType },
  };
  setTimeout(() => res.json(payload), delayMs);
});

app.post('/leave-request', (req, res) => {
  const { employeeId, locationId, leaveType, startDate, endDate, idempotencyKey } = req.body;
  // simplistic: always succeed if enough balance, else conflict
  const keyStr = key(employeeId, locationId, leaveType);
  const bal = balances[keyStr] ? balances[keyStr].balance : 10;
  const duration = (new Date(endDate) - new Date(startDate)) / (1000 * 60 * 60 * 24);
  if (bal < duration) {
    return res.status(409).json({ error: 'INSUFFICIENT_BALANCE', currentBalance: bal, requested: duration });
  }
  const reqId = `HCM-${Date.now()}`;
  requests.push({ reqId, employeeId, locationId, leaveType, startDate, endDate, idempotencyKey, status: 'PENDING' });
  res.json({ requestId: reqId, status: 'PENDING' });
});

app.post('/admin/test-harness/balance-change', (req, res) => {
  const { employeeId, locationId, leaveType, balanceChange, reason } = req.body;
  const k = key(employeeId, locationId, leaveType);
  const current = balances[k]?.balance ?? 0;
  balances[k] = { balance: current + (balanceChange || 0), asOfDate: new Date().toISOString() };
  res.json({ ok: true, balance: balances[k].balance });
});

app.post('/admin/test-harness/set-delay', (req, res) => {
  delayMs = req.body.delayMs ?? 0;
  res.json({ delayMs });
});

app.post('/admin/test-harness/set-failure', (req, res) => {
  failureMode = req.body; // keep simple
  res.json({ mode: failureMode.mode, duration: failureMode.duration });
});

// Simple HCM confirmation endpoint (simulate CONFIRMED/REJECTED for a request)
app.post('/admin/confirm-hcm', (req, res) => {
  const { requestId, result } = req.body;
  pendingConfirmations[requestId] = result;
  res.json({ ok: true, requestId, result });
});

app.get('/admin/test-harness/requests', (req, res) => {
  res.json({ requests });
});

app.listen(port, () => {
  console.log(`Mock HCM listening on port ${port}`);
});
