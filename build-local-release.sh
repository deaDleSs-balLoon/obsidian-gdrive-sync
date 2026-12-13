#!/bin/sh
set -eu

repo_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
output_dir="$repo_dir/dist/local-release"
engine=${CONTAINER_ENGINE:-}
if [ -z "$engine" ]; then
	if command -v podman >/dev/null 2>&1; then engine=podman
	elif command -v docker >/dev/null 2>&1; then engine=docker
	else echo "Podman or Docker is required" >&2; exit 1
	fi
fi
image=obsidian-gdrive-sync-build:node20.20.2
mkdir -p "$output_dir"
if [ "$engine" = podman ]; then
	set -- --userns=keep-id --http-proxy=false
	"$engine" build --http-proxy=false -f "$repo_dir/Containerfile" -t "$image" "$repo_dir"
else
	set --
	"$engine" build -f "$repo_dir/Containerfile" -t "$image" "$repo_dir"
fi
"$engine" run --rm "$@" --user "$(id -u):$(id -g)" \
	-v "$repo_dir:/src:ro,Z" \
	-v "$output_dir:/out:rw,Z" \
	-w /tmp "$image" sh -eu -c '
	mkdir -p /tmp/plugin
	tar -C /src --exclude=.git --exclude=node_modules --exclude=dist -cf - . | tar -C /tmp/plugin -xf -
	cd /tmp/plugin
	npm ci --cache /tmp/npm-cache --no-audit --no-fund --fetch-retries=0
	test -x node_modules/.bin/tsc
	test -x node_modules/.bin/esbuild
	npm run test:diagnostics
	npm run build
	cp main.js manifest.json styles.css README.md /out/
	'
echo "Local release ready: $output_dir"
