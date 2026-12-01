#!/usr/bin/env bash
# Print the fake model's base URL so a suite can register it as a provider. The fake model is the
# `fake-llm` service in compose.fleet.yaml, reachable from the app by service name. Its journal is
# not reachable from the runner, so suites assert through what the conversation shows.
set -euo pipefail
jq -n --arg url "${FAKE_LLM_URL:-http://fake-llm:8080}" '{url: $url}'
