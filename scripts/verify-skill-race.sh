#!/usr/bin/env bash
# Linux Docker only. No TCP, host database, credentials or application mounts.
set -euo pipefail
root=$(mktemp -d /tmp/tact-skills.XXXXXXXX)
mkdir "$root/socket"
image=postgres@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325
container=$(docker run --rm -d --network none --memory 512m --cpus 1 \
  --tmpfs /var/lib/postgresql/data:rw,size=256m \
  --mount "type=bind,src=$root/socket,dst=/var/run/postgresql" \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=tact_cas_test "$image" -c listen_addresses='')
cleanup() {
  docker stop "$container" >/dev/null
  rmdir "$root/socket" "$root"
}
trap cleanup EXIT
for attempt in {1..45}; do
  if docker exec "$container" pg_isready -U postgres -d tact_cas_test >/dev/null &&
     docker exec "$container" sh -c 'test "$(cat /proc/1/comm)" = postgres'; then
    TACT_SKILL_TEST_SOCKET="$root/socket" node_modules/.bin/vitest run tests/postgres-skill-race.test.ts
    exit 0
  fi
  sleep 1
done
echo "Disposable PostgreSQL did not start" >&2
exit 1
