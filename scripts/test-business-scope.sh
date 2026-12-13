#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
javac -d "$dir" app/src/main/java/hn/dvolada/app/BusinessScope.java scripts/BusinessScopeTest.java
java -cp "$dir" hn.dvolada.app.BusinessScopeTest "$dir/data"
node scripts/test-business-ui.cjs
