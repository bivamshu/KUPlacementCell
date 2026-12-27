#!/usr/bin/env bash
# Run one release on this server: deploy/deploy.sh <git commit>
# If it does not become healthy, the previous release is started again.
set -euo pipefail
cd "$(dirname "$0")/.."

new=${1:?usage: deploy/deploy.sh <image tag>}
setting() { sed -n "s/^$1=//p" .env | tail -1; }
old=$(setting IMAGE_TAG)
site=$(setting SITE_ADDRESS)

start() {
  IMAGE_TAG=$1 docker compose up -d --no-build --wait --wait-timeout "${WAIT_SECONDS:-120}" &&
    # Through the front door: HTTPS, Caddy, the API and the database.
    curl -fsS ${CURL_OPTIONS:-} --max-time 5 --retry 5 --retry-delay 2 --retry-all-errors -o /dev/null "${READY_URL:-https://$site/ready}"
}

# Download first: if this fails, the running site has not been touched.
[ -n "${SKIP_PULL:-}" ] || IMAGE_TAG=$new docker compose pull --quiet web api worker

if start "$new"; then
  sed -i '/^IMAGE_TAG=/d' .env
  echo "IMAGE_TAG=$new" >> .env
  echo "Running $new"
  exit 0
fi

echo "$new is not healthy" >&2
IMAGE_TAG=$new docker compose logs --tail 30 api worker >&2 || true
[ -n "$old" ] || { echo 'No previous release to return to' >&2; exit 1; }
start "$old" && echo "Rolled back to $old" >&2
exit 1
