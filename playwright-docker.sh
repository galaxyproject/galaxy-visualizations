#!/bin/sh
set -eu

repo_dir=$(cd "$(dirname "$0")" && pwd)
package=$(basename "$(pwd)")
image="mcr.microsoft.com/playwright:v1.65.2-noble@sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5"
platform="linux/amd64"
network="none"
if [ -n "${PLAYWRIGHT_ALLOW_NETWORK:-}" ]; then
    network="bridge"
fi

if [ -n "${CI:-}" ]; then
    docker run --rm --ipc=host --platform "$platform" --network "$network" \
        -v "$repo_dir":/work \
        -w "/work/packages/$package" \
        -e CI=1 \
        -e PLAYWRIGHT_DOCKER=1 \
        "$image" npx playwright test "$@"
else
    npx playwright test "$@"
fi
