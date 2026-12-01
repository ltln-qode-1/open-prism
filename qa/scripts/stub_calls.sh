#!/usr/bin/env bash
# Count the calls a stub journaled and fail unless the count matches.
#   stub_calls.sh <stub> <method> <path> <count> [contains]
set -euo pipefail
name="${1:?usage: stub_calls.sh <stub> <method> <path> <count> [contains]}"
method="${2:?method}"; path="${3:?path}"; want="${4:?count}"; contains="${5:-}"
var="QA_STUB_$(echo "$name" | tr '[:lower:]-' '[:upper:]_')_URL"
base="${!var:?$var not set}"
out="$(curl -fsS -G "${base%/}/__stub/requests" \
  --data-urlencode "method=$method" --data-urlencode "path=$path" \
  --data-urlencode "contains=$contains")"
got="$(echo "$out" | jq '.count')"
[ "$got" = "$want" ] || { echo "expected $want call(s) to $method $path, saw $got" >&2; exit 1; }
echo "$out"
