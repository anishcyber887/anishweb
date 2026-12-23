#!/usr/bin/env bash
set -euo pipefail
umask 077
export JAVA_HOME="${JAVA_HOME_17_X64:-$JAVA_HOME}"
export PATH="$JAVA_HOME/bin:$PATH"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
platform="$sdk/platforms/android-35/android.jar"
tools=$(find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d -name '[0-9]*' | sort -V | tail -1)
test -f "$platform"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
mkdir -p "$temp/res/drawable-nodpi" "$temp/classes" "$temp/dex"
cp anish-icon.png "$temp/res/drawable-nodpi/mark.png"
"$tools/aapt2" compile --dir "$temp/res" -o "$temp/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml --version-code "${GITHUB_RUN_NUMBER:-1}" -o "$temp/base.apk" "$temp/resources.zip"
javac -source 8 -target 8 -encoding UTF-8 -bootclasspath "$platform" -d "$temp/classes" MainActivity.java LocalLink.java TvWire.java
"$tools/d8" --min-api 26 --lib "$platform" --output "$temp/dex" "$temp"/classes/dev/pages/anishcyberlab/control/*.class
(cd "$temp/dex" && zip -q -0 "$temp/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$temp/base.apk" "$temp/aligned.apk"
node companion-release.mjs "$tools" "$temp"
