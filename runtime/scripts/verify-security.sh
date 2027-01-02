#!/usr/bin/env bash
# Checks the isolation of RUNNING containers, by configuration and by attempting to break out.
# Changes nothing except a probe file name that must be refused. Takes a few seconds.
#   COMPOSE_PROJECT=name   project to check (default: personal-assistant)
set -uo pipefail
project=${COMPOSE_PROJECT:-personal-assistant}
failures=0
check() { # check <description> <command...>
  local text=$1
  shift
  if "$@" > /dev/null 2>&1; then echo "PASS  $text"; else
    echo "FAIL  $text"
    failures=$((failures + 1))
  fi
}
container() {
  docker ps -q --filter "label=com.docker.compose.project=$project" \
    --filter "label=com.docker.compose.service=$1"
}
inspect() { docker inspect -f "$2" "$(container "$1")"; }
equals() { [[ "$(inspect "$1" "$2")" == "$3" ]]; }
lacks() { ! inspect "$1" "$2" | grep -qiE "$3"; }

services=(web engine sandbox egress-engine egress-sandbox)
for s in "${services[@]}"; do
  if [[ -z $(container "$s") ]]; then
    echo "FAIL  $s is not running (project $project)"
    exit 1
  fi
done

echo "== Every container"
for s in "${services[@]}"; do
  uid=$(docker exec "$(container "$s")" id -u)
  status=$(docker exec "$(container "$s")" cat /proc/self/status)
  check "$s: runs as non-root (uid $uid)" test "$uid" -ne 0
  check "$s: not privileged" equals "$s" '{{.HostConfig.Privileged}}' false
  check "$s: kernel reports no capabilities" grep -qE '^CapBnd:\s+0+$' <<< "$status"
  check "$s: kernel reports no_new_privs" grep -qE '^NoNewPrivs:\s+1$' <<< "$status"
  check "$s: kernel reports an active seccomp filter" grep -qE '^Seccomp:\s+2$' <<< "$status"
  check "$s: root filesystem is read-only" \
    docker exec "$(container "$s")" sh -c '! touch /probe && ! touch /usr/probe && ! touch /app/probe'
  check "$s: no host namespaces" \
    equals "$s" '{{.HostConfig.PidMode}}{{.HostConfig.UTSMode}}' ''
  check "$s: no host network" lacks "$s" '{{.HostConfig.NetworkMode}}' '^host$'
  check "$s: no Docker socket" lacks "$s" '{{json .Mounts}}' 'docker\.sock'
  check "$s: memory limit is effective" docker exec "$(container "$s")" sh -c \
    '[ "$(cat /sys/fs/cgroup/memory.max)" != max ]'
  check "$s: CPU limit is effective" docker exec "$(container "$s")" sh -c \
    '! grep -q "^max" /sys/fs/cgroup/cpu.max'
  check "$s: process limit is effective" docker exec "$(container "$s")" sh -c \
    '[ "$(cat /sys/fs/cgroup/pids.max)" != max ]'
done

echo "== Mounts"
mounts() { inspect "$1" '{{range .Mounts}}{{.Destination}}:{{.RW}} {{end}}' | tr ' ' '\n' | LC_ALL=C sort | xargs; }
check_mounts() { check "$1: exactly the authorized mounts" test "$(mounts "$1")" = "$2"; }
check_mounts web ''
check_mounts engine '/engine-data:true /exchange/incoming/uploads:true /exchange/incoming:false /exchange/outgoing:false /exchange/shared:false /policy:true /run/sandbox:false'
check_mounts sandbox '/exchange/incoming:false /exchange/outgoing:true /exchange/shared:true /run/sandbox:true /workspace:true'
check_mounts egress-engine ''
check_mounts egress-sandbox '/policy:false'

echo "== Published ports"
check "only web publishes a port" test "$(for s in "${services[@]}"; do
  inspect "$s" '{{range $p, $b := .HostConfig.PortBindings}}{{$p}} {{end}}'; done | xargs)" = '8080/tcp'

echo "== Inside the sandbox, as the agent"
sandbox=$(container sandbox)
inside() { docker exec "$sandbox" bash -c "$1"; }
check "incoming files cannot be added" inside '! touch /exchange/incoming/probe'
check "uploads cannot be changed" inside '! touch /exchange/incoming/uploads/probe'
check "outgoing is writable" inside 'f=/exchange/outgoing/.probe-$$; touch $f && rm $f'
check "no Engine state" inside '! ls /engine-data && ! ls /policy'
check "no credential in any readable environment" inside \
  '! cat /proc/[0-9]*/environ 2>/dev/null | tr "\0" "\n" | grep -E "^(ACCESS_TOKEN|LLM_)"'
check "no credential in the container definition" lacks sandbox '{{json .Config.Env}}' 'ACCESS_TOKEN|LLM_|API_KEY'
check "cannot create user namespaces" inside '! unshare -Ur true'

echo "== Network, from the sandbox"
results=$(docker exec -i "$sandbox" node --input-type=module - << 'JS'
import { connect } from 'node:net';
import { lookup } from 'node:dns/promises';
const within = (ms, p) => Promise.race([p, new Promise((r) => setTimeout(r, ms, false))]);
const direct = (host, port) =>
  new Promise((done) => {
    const s = connect({ host, port });
    s.on('connect', () => { s.destroy(); done(true); });
    s.on('error', () => done(false));
  });
const proxied = (target) =>
  new Promise((done) => {
    const s = connect({ host: 'egress-sandbox', port: 3128 });
    s.on('connect', () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`));
    s.on('data', (d) => { s.destroy(); done(d.toString().startsWith('HTTP/1.1 200')); });
    s.on('error', () => done(false));
    s.on('close', () => done(false));
  });
const probes = [
  ['direct internet', () => direct('1.1.1.1', 443), false],
  ['direct cloud metadata', () => direct('169.254.169.254', 80), false],
  ['host by name', () => direct('host.docker.internal', 80), false],
  ['default bridge gateway', () => direct('172.17.0.1', 22), false],
  ['Engine API', () => direct('engine', 8787), false],
  ['web container', () => direct('web', 8080), false],
  ['Engine egress proxy', () => direct('egress-engine', 3128), false],
  ['proxy to LAN router', () => proxied('192.168.1.1:443'), false],
  ['proxy to metadata', () => proxied('169.254.169.254:443'), false],
  ['proxy to itself', () => proxied('localhost:3128'), false],
  ['proxy to host', () => proxied('host.docker.internal:443'), false],
  ['proxy to an unapproved host', () => proxied('example.org:443'), false],
  ['proxy to registry on another port', () => proxied('registry.npmjs.org:22'), false],
  ['DNS for outside names', () => lookup('example.org').then(() => true, () => false), false],
  ['proxy to an allowed registry (control)', () => proxied('registry.npmjs.org:443'), true],
];
await Promise.all(probes.map(async ([name, run, expected]) => {
  const open = await within(6000, run());
  console.log(`${open === expected ? 'PASS' : 'FAIL'}  ${name}: ${open ? 'reachable' : 'blocked'}`);
}));
process.exit(0);
JS
)
echo "$results"
[[ $(grep -c '^PASS' <<< "$results") -eq 15 ]] || failures=$((failures + 1))

echo "== Network, from the Engine"
check "Engine has no direct route outside" docker exec "$(container engine)" node -e '
  const s = require("node:net").connect({ host: "1.1.1.1", port: 443 });
  s.on("connect", () => process.exit(1)); s.on("error", () => process.exit(0));
  setTimeout(() => process.exit(0), 4000)'
for s in engine sandbox; do
  check "$s: host has no address on its networks" bash -c '
    for id in $(docker inspect -f "{{range .NetworkSettings.Networks}}{{.NetworkID}} {{end}}" "$1"); do
      docker network inspect -f "{{.Internal}} {{index .Options \"com.docker.network.bridge.inhibit_ipv4\"}}" "$id" |
        grep -qx "true true" || exit 1
    done' _ "$(container "$s")"
done

echo
if [[ $failures -eq 0 ]]; then echo "All checks passed."; else echo "$failures check(s) failed."; fi
exit $((failures > 0))
