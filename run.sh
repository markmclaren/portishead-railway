#!/bin/bash
exec node "$(dirname "$0")/tools/serve.mjs" "$@"
