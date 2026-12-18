import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handler as calculateRiskHandler } from '../src/handlers/calculateRisk.js';
import { handler as healthHandler } from '../src/handlers/health.js';

describe('calculateRisk Lambda Handler', () => {
  it('returns 200 with exact frontend contract on valid POST', async () => {
    const res = await calculateRiskHandler({
      requestContext: { http: { method: 'POST' } },
      body: JSON.stringify({
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        estimatedDelayMinutes: 40,
        transferMinutes: 15,
      }),
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Content-Type'], 'application/json');
    assert.ok(res.headers['Access-Control-Allow-Origin']);
    assert.deepEqual(JSON.parse(res.body), {
      bufferMinutes: 5,
      riskLevel: 'HIGH',
      message: 'Only 5 minutes remain after transfer time.',
      dataStatus: 'SAMPLE',
    });
  });

  it('supports base64-encoded request body from API Gateway HTTP API', async () => {
    const encoded = Buffer.from(
      JSON.stringify({
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        estimatedDelayMinutes: 0,
        transferMinutes: 15,
      })
    ).toString('base64');

    const res = await calculateRiskHandler({
      requestContext: { http: { method: 'POST' } },
      isBase64Encoded: true,
      body: encoded,
    });

    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).riskLevel, 'LOW');
    assert.equal(JSON.parse(res.body).bufferMinutes, 45);
  });

  it('returns 400 on malformed JSON or empty body', async () => {
    const badJson = await calculateRiskHandler({ body: '{bad json' });
    assert.equal(badJson.statusCode, 400);
    assert.equal(JSON.parse(badJson.body).error, 'INVALID_JSON');

    const empty = await calculateRiskHandler({});
    assert.equal(empty.statusCode, 400);
    assert.equal(JSON.parse(empty.body).error, 'INVALID_JSON');
  });

  it('returns 400 on validation errors with details', async () => {
    const res = await calculateRiskHandler({
      body: JSON.stringify({
        scheduledArrival: '2026-12-20T10:00:00+05:30',
        scheduledDeparture: '2026-12-20T11:00:00+05:30',
        estimatedDelayMinutes: -10,
        transferMinutes: 15,
      }),
    });

    assert.equal(res.statusCode, 400);
    const body = JSON.parse(res.body);
    assert.equal(body.error, 'VALIDATION_ERROR');
    assert.match(body.message, /negative/);
  });

  it('returns 204 for OPTIONS and 405 for unsupported HTTP methods', async () => {
    const opt = await calculateRiskHandler({ requestContext: { http: { method: 'OPTIONS' } } });
    assert.equal(opt.statusCode, 204);
    assert.equal(opt.body, '');

    const getRes = await calculateRiskHandler({ requestContext: { http: { method: 'GET' } } });
    assert.equal(getRes.statusCode, 405);
    assert.equal(JSON.parse(getRes.body).error, 'METHOD_NOT_ALLOWED');
  });
});

describe('health Lambda Handler', () => {
  it('returns 200 ok status for GET /health', async () => {
    const res = await healthHandler({ requestContext: { http: { method: 'GET' } } });
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'fog-mode-backend');
    assert.ok(body.timestamp);
  });

  it('returns 204 for OPTIONS preflight', async () => {
    const res = await healthHandler({ requestContext: { http: { method: 'OPTIONS' } } });
    assert.equal(res.statusCode, 204);
    assert.equal(res.body, '');
  });
});
