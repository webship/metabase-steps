#!/usr/bin/env bash
# The demo of this pack's own suite: the business-intelligence app's open-source image (AGPL-3.0, metabase/metabase, not
# the enterprise one) by digest, with PostgreSQL 17 by digest beside it as its application database and a small made-up
# sample database of its own (demo/allotment.sql), on a network of their own, both capped, its JVM heap set so the cap
# holds. No anonymous tracking, no update check, no bundled sample content: nothing fetched from elsewhere. The admin is
# made through the app's setup API by demo/metabase-demo.py instead of its setup wizard, its password from a file only
# you can read (never on a command line).
#   METABASE_DEMO_PASSWORD_FILE=… METABASE_DEMO_SECRET_FILE=… bash .github/scripts/build-demo.sh <line>   (0.65.8, 0.64.10)
set -uo pipefail
LINE="${1:-0.65.8}"
case "${LINE}" in
  0.65.8) IMAGE='docker.io/metabase/metabase@sha256:6ae46d8f7719fd38098cdd79183ded16efe364a74b877dbccad4557396cb32a4' ; PORT=8794 ;;
  0.64.10) IMAGE='docker.io/metabase/metabase@sha256:7ec36e06187071aae517c76cdb64598d907c655772aa5fd5bf39aa204b1abd54' ; PORT=8795 ;;
  *) echo "No line ${LINE}: the demo has 0.65.8 and 0.64.10." ; exit 1 ;;
esac
PG='docker.io/library/postgres@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9'   # 17
MEMORY="${METABASE_DEMO_MEMORY:-1536m}" ; HEAP="${METABASE_DEMO_HEAP:-768m}"
for f in "${METABASE_DEMO_PASSWORD_FILE:-}" "${METABASE_DEMO_SECRET_FILE:-}" ; do
  [ -n "${f}" ] && [ -s "${f}" ] || { echo "Set METABASE_DEMO_PASSWORD_FILE and METABASE_DEMO_SECRET_FILE to files only you can read (the admin's password, 12 characters or more; the app's encryption secret, 32 or more)." ; exit 1 ; }
done
[ "$(wc -c < "${METABASE_DEMO_SECRET_FILE}")" -ge 32 ] || { echo "The app's encryption secret must be 32 characters or more." ; exit 1 ; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TAG="${LINE//./-}" ; NAME="metabase-steps-${TAG}" ; NET="${NAME}-net" ; DIR="${ROOT}/demo-app/${TAG}"
docker rm -f "${NAME}" "${NAME}-db" > /dev/null 2>&1 ; docker network rm "${NET}" > /dev/null 2>&1
rm -rf "${DIR}" ; mkdir -p "${DIR}" ; chmod 700 "${DIR}"
( umask 077
  dbpw="$(openssl rand -hex 24)" ; readerpw="$(openssl rand -hex 24)"
  printf 'POSTGRES_USER=metabase\nPOSTGRES_DB=metabase\nPOSTGRES_PASSWORD=%s\n' "${dbpw}" > "${DIR}/db.env"
  printf '%s\n' "${readerpw}" > "${DIR}/reader-password"
  { echo 'MB_DB_TYPE=postgres' ; echo 'MB_DB_HOST=db' ; echo 'MB_DB_PORT=5432' ; echo 'MB_DB_DBNAME=metabase'
    echo 'MB_DB_USER=metabase' ; echo "MB_DB_PASS=${dbpw}"
    echo "MB_ENCRYPTION_SECRET_KEY=$(tr -d '\n' < "${METABASE_DEMO_SECRET_FILE}")"
    # Its sessions signed with a key of their own: without one, anyone who can read the database could forge a session.
    echo "MB_SESSION_SECRET_KEY=$(openssl rand -hex 32)"
    echo "MB_SITE_URL=http://127.0.0.1:${PORT}"
    # Its heap within the container's cap (the JVM sizes itself otherwise from the host's memory).
    echo "JAVA_OPTS=-Xmx${HEAP} -XX:MaxMetaspaceSize=512m -XX:ReservedCodeCacheSize=128m -XX:MaxDirectMemorySize=64m -Xss512k -XX:+UseSerialGC"
    # Fewer server threads than its default (each one a stack outside the heap): a demo of one person at a time.
    echo 'MB_JETTY_MAXTHREADS=50' ; echo 'MB_ASYNC_QUERY_THREAD_POOL_SIZE=10'
    # No request elsewhere: no anonymous tracking, no update check, no bundled sample content.
    echo 'MB_ANON_TRACKING_ENABLED=false' ; echo 'MB_CHECK_FOR_UPDATES=false' ; echo 'MB_LOAD_SAMPLE_CONTENT=false'
    echo 'MB_SNOWPLOW_AVAILABLE=false' ; echo 'MB_ENABLE_EMBEDDING=false' ; } > "${DIR}/metabase.env" )
docker network create "${NET}" > /dev/null || exit 1
docker run -d --name "${NAME}-db" --network "${NET}" --network-alias db --memory 384m --memory-swap 384m \
  --env-file "${DIR}/db.env" "${PG}" > /dev/null || exit 1
for i in $(seq 1 60) ; do docker exec "${NAME}-db" pg_isready -U metabase -q && break ; sleep 1 ; done ; sleep 2
# The sample database and its reader, who may only read it; the reader's password from its file, on psql's input.
docker exec -i "${NAME}-db" psql -q -U metabase -d metabase -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE allotment" > /dev/null || exit 1
docker exec -i "${NAME}-db" psql -q -U metabase -d allotment -v ON_ERROR_STOP=1 < "${ROOT}/demo/allotment.sql" > /dev/null || exit 1
{ printf "\\set pw '%s'\n" "$(cat "${DIR}/reader-password")" ; printf '%s\n' "CREATE ROLE allotment_reader LOGIN PASSWORD :'pw';" \
  "GRANT CONNECT ON DATABASE allotment TO allotment_reader;" "GRANT USAGE ON SCHEMA public TO allotment_reader;" \
  "GRANT SELECT ON ALL TABLES IN SCHEMA public TO allotment_reader;" ; } \
  | docker exec -i "${NAME}-db" psql -q -U metabase -d allotment -v ON_ERROR_STOP=1 > /dev/null || exit 1
docker run -d --name "${NAME}" --network "${NET}" --memory "${MEMORY}" --memory-swap "${MEMORY}" -p "127.0.0.1:${PORT}:3000" \
  --env-file "${DIR}/metabase.env" "${IMAGE}" > /dev/null || exit 1
for i in $(seq 1 150) ; do
  [ "$(curl -s "http://127.0.0.1:${PORT}/api/health" | tr -d ' ')" = '{"status":"ok"}' ] && break ; sleep 2
done
{ cat "${METABASE_DEMO_PASSWORD_FILE}" ; echo ; cat "${DIR}/reader-password" ; } | grep -v '^$' \
  | python3 -I "${ROOT}/demo/metabase-demo.py" "http://127.0.0.1:${PORT}" 2>&1 | grep -E '^The demo:|Error|error|could not|must be' | sed -E 's/[0-9a-f]{32,}/…/g'
if [ "$(curl -s "http://127.0.0.1:${PORT}/api/health" | tr -d ' ')" = '{"status":"ok"}' ] ; then
  echo "The demo of the business-intelligence app ${LINE} is up at http://127.0.0.1:${PORT} (the user admin@example.com)." ; exit 0
fi
echo "The demo of the business-intelligence app ${LINE} did not come up." ; docker logs --tail 40 "${NAME}" 2>&1 | sed -E 's/[0-9a-f]{32,}/…/g' ; exit 1
