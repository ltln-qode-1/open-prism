#!/usr/bin/env bash
# Print the stubbed LLM upstream's base URL so a suite can register it as a provider.
set -euo pipefail
jq -n --arg url "${QA_STUB_LLM_URL:?QA_STUB_LLM_URL not set}" '{url: $url}'
