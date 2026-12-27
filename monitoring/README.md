# Monitoring

| Part | Job |
| --- | --- |
| Prometheus | Collects numbers from every part each 15 seconds, keeps them 15 days, and checks `alerts.yml` |
| Alertmanager | Groups alerts and sends them to Discord |
| Grafana | Draws the KUPC dashboard |
| Blackbox exporter | Asks the API's `/ready` address, which also checks the database |
| Node exporter | Reports the server's memory and disk |

The API and the worker serve their own numbers on port 9464 inside the Docker network. Nothing here is reachable from the internet.

## Turn it on

1. Put a Discord webhook URL in `monitoring/alert-webhook-url` on the server, readable by containers (`chmod 644`).
2. Add to `.env` beside `docker-compose.yml`:

   ```
   GRAFANA_PASSWORD=a-long-password
   COMPOSE_FILE=docker-compose.yml:docker-compose.monitoring.yml
   ```

3. Run `docker compose up -d`. After changing a file in this folder: `docker compose restart prometheus alertmanager grafana`.

Open Grafana through SSH: `ssh -L 3000:127.0.0.1:3000 you@server`, then http://localhost:3000.

## Limits

It runs on the same server as the site. If the whole server dies, so do the alerts. Keep an outside uptime monitor on `https://your-domain/ready`.
