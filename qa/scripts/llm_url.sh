#!/usr/bin/env bash
# Print the fake model's base URL so a suite can register it as a provider. The app's container runs
# the fake model on its own loopback (compose.fleet.yaml), which needs no container DNS; the
# `fake-llm` service stays as an alternative via FAKE_LLM_URL. Its journal is
# not reachable from the runner, so suites assert through what the conversation shows.
set -euo pipefail
jq -n --arg url "${FAKE_LLM_URL:-http://127.0.0.1:8080}" '{url: $url}'
