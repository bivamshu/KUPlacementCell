import type { AddressInfo } from 'net';
import express from 'express';
import { register } from 'prom-client';
import request from 'supertest';
import { httpMetrics, startMetricsServer } from '../observability/metrics';

function testApp() {
  const jobs = express.Router();
  jobs.get('/:id', (_req, res) => void res.json({}));
  const app = express();
  app.use(httpMetrics);
  app.get('/health', (_req, res) => void res.json({}));
  app.use('/api/v1/jobs', jobs);
  return app;
}

describe('metrics', () => {
  beforeEach(() => register.resetMetrics());

  it('groups requests by route pattern, not by id', async () => {
    const app = testApp();
    await request(app).get('/api/v1/jobs/first-id?x=1');
    await request(app).get('/api/v1/jobs/second-id');
    const text = await register.metrics();
    expect(text).toContain('kupc_http_request_duration_seconds_count{method="GET",route="/jobs/:id",status="200"} 2');
    expect(text).not.toContain('first-id');
  });

  it('puts unknown URLs in one group and ignores health checks', async () => {
    const app = testApp();
    await request(app).get('/api/v1/random-scan/1');
    await request(app).get('/api/v1/random-scan-2');
    await request(app).get('/health');
    const text = await register.metrics();
    expect(text).toContain('count{method="GET",route="unmatched",status="404"} 2');
    expect(text).not.toContain('random-scan');
    expect(text).not.toContain('route="/health"');
  });

  it('serves metrics and reports an unhealthy process', async () => {
    const server = startMetricsServer(0, async () => false);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      expect(await (await fetch(`${url}/metrics`)).text()).toContain('process_cpu_seconds_total');
      expect((await fetch(`${url}/health`)).status).toBe(503);
    } finally {
      server.close();
    }
  });
});
