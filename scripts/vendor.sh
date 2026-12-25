#!/bin/sh
# Downloads agentgateway and checks it against fixed checksums.
set -eu
cd "$(dirname "$0")/.."
V=v1.8.0
get() { # folder, release name, sha256
  mkdir -p "vendor/$1"
  curl -fsSL "https://github.com/agentgateway/agentgateway/releases/download/$V/agentgateway-$2" -o "vendor/$1/agentgateway"
  echo "$3  vendor/$1/agentgateway" | shasum -a 256 -c -
  chmod +x "vendor/$1/agentgateway"
}
get darwin-arm64 darwin-arm64 06e7baa793d07482e97e17baa225595b2f2880374ad28275d0955b2f84ece17b
get linux-x64 linux-amd64 9f10f53a1b376a67bdcd9cd7b0457d26efc6f0abd8cc108b8082baa696dd640e
