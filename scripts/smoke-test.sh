#!/bin/sh
set -eu
image=${1:-sam-musikkapelle-ui:test}
container=$(docker run -d --rm -p 127.0.0.1::8080 "$image" caddy file-server --root /srv --listen :8080)
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
port=$(docker port "$container" 8080/tcp | sed 's/.*://')
curl --fail --silent --show-error --retry 10 --retry-delay 1 --retry-connrefused "http://127.0.0.1:$port/" | grep -q '<app-root'
for language in de en; do
  curl --fail --silent --show-error "http://127.0.0.1:$port/i18n/$language.json" | python3 -c '
import json,sys
levels=json.load(sys.stdin)["sheets"]["difficultyLevels"]
keys=["VERY_EASY","EASY","MEDIUM","ADVANCED","DIFFICULT","VERY_DIFFICULT"]
assert [levels[k] for k in keys] == ["A","A","B","C","D","E"], levels
'
done
docker exec "$container" sh -c 'test -s /usr/share/sam/source.tar.gz && test -s /usr/share/sam/LICENSE'
echo 'Container serves the production app and A–E translations; source and license present.'
