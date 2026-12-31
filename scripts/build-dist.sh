#!/usr/bin/env bash
# Builds the plugin as version $1 into folder $2, without touching an installed copy.
set -euo pipefail
version=$1
out=$2
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

mkdir -p "$work/src" "$work/home"
cp -R package.json tsconfig.json assets src "$work/src/"
ln -s "$PWD/node_modules" "$work/src/node_modules"
(
  cd "$work/src"
  npm pkg set version="$version"
  # `enconvo plugin build` installs into $HOME; the closed port keeps it from a running Enconvo.
  export HOME="$work/home" ENCONVO_LOCAL_API_BASE=http://127.0.0.1:9
  node_modules/.bin/enconvo plugin build
  node_modules/.bin/enconvo plugin validate
)
rm -rf "$out"
mkdir -p "$out"
cp -R "$work/home/.config/enconvo/extension/vieneu_tts/." "$out/"
cp LICENSE "$out/"
for file in package.json say.js voices.js assets/icon.png; do test -s "$out/$file"; done
