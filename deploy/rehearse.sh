#!/usr/bin/env bash
# Runs a release the way the server would, then breaks it on purpose.
# Needs the images tagged <tag>, and stack:local running with GATEWAY_HOST and STACK_ENV_FILE set.
set -euo pipefail
cd "$(dirname "$0")/.."

tag=${1:?usage: deploy/rehearse.sh <image tag>}
export CURL_OPTIONS=-k SKIP_PULL=1 READY_URL=https://localhost:8443/ready
say() { printf '\n== %s\n' "$*"; }
fail() { echo "FAILED: $*" >&2; docker compose ps; docker compose logs --tail 40; exit 1; }
# until_true <seconds> <command…>
until_true() { local end=$((SECONDS + $1)); shift; until "$@"; do [ $SECONDS -lt $end ] || return 1; sleep 2; done; }
query() { curl -fsS --get http://127.0.0.1:9090/api/v1/query --data-urlencode "query=$1"; }
is() { query "$1" | grep -q "\"$2\"\]"; }

cat > .env <<ENV
SITE_ADDRESS=localhost
GRAFANA_PASSWORD=rehearsal
COMPOSE_FILE=docker-compose.yml:docker-compose.monitoring.yml:deploy/docker-compose.rehearsal.yml
ENV

say 'Alerts go to a small stand-in for Discord'
echo 'http://host.docker.internal:9999/' > monitoring/alert-webhook-url
rm -f alerts.log
node -e "require('http').createServer((q,s)=>{q.pipe(require('fs').createWriteStream('alerts.log',{flags:'a'}));q.on('end',()=>s.writeHead(204).end())}).listen(9999,'0.0.0.0')" &
trap 'kill %1' EXIT

say 'Ports already in use on this machine'
sudo ss -tlnp || true

say "Deploy $tag"
deploy/deploy.sh "$tag"
curl -fsSk https://localhost:8443/ | grep -q '<div id="root"' || fail 'the site is not served'
! curl -sk https://localhost:8443/metrics | grep -q kupc_ || fail 'metrics are public'

say 'A broken release must be refused, and the site must come back'
docker build -q -t ghcr.io/bivamshu/kupc-backend:broken - <<DOCKER
FROM ghcr.io/bivamshu/kupc-backend:$tag
CMD ["node", "-e", "throw new Error('broken on purpose')"]
DOCKER
docker tag "ghcr.io/bivamshu/kupc-web:$tag" ghcr.io/bivamshu/kupc-web:broken
! WAIT_SECONDS=30 deploy/deploy.sh broken || fail 'the broken release was accepted'
curl -fsSk https://localhost:8443/ready > /dev/null || fail 'the site did not come back'
grep -qx "IMAGE_TAG=$tag" .env || fail 'the wrong release is recorded'

say 'Monitoring sees every part'
until_true 60 is 'sum(up)' 4 || fail 'a target is down'
until_true 60 is 'probe_success' 1 || fail 'the readiness probe fails'

say 'A job travels from the API to the worker and is counted'
docker compose exec -T api node -e "
  const id = require('crypto').randomUUID();
  require('./dist/queues/resumeAnalysis.queue').enqueueResumeAnalysis({ resumeId: id, analysisId: id, studentId: id }).then(() => process.exit(0));"
until_true 60 is 'sum(kupc_resume_jobs_total)' 1 || fail 'the job was not counted'

say 'Stop the worker: an alert must arrive'
docker compose stop worker
stopped=$SECONDS
until_true 150 grep -qs WorkerDown alerts.log || fail 'no alert arrived'
echo "Alert received after $((SECONDS - stopped)) seconds"
docker compose start worker

say 'Rehearsal passed'
