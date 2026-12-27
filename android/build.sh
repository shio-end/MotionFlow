#!/usr/bin/env bash
# Run from any directory on Linux with JDK 17+ and Android SDK 35 installed.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
TOOLS="${BUILD_TOOLS:-$SDK/build-tools/35.0.0}"
JAR="${ANDROID_JAR:-$SDK/platforms/android-35/android.jar}"
[[ -f "$JAR" && -x "$TOOLS/aapt2" ]] || { echo "Install Android platform 35 and build-tools 35.0.0" >&2; exit 1; }
OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT
mkdir -p "$OUT"/{assets,classes,dex,res/mipmap-xxxhdpi,res/drawable-nodpi} dist
cp -R android/res/. "$OUT/res/"
cp icons/motionflow-maskable-512.png "$OUT/res/mipmap-xxxhdpi/ic_launcher.png"
cp icons/motionflow-512.png "$OUT/res/drawable-nodpi/motionflow.png"
cp -R assets icons manifest.webmanifest android/downloads.js LICENSE THIRD_PARTY_NOTICES.txt "$OUT/assets/"
# Android serves its own assets. Do not install a PWA cache over the APK.
sed -e '/<head>/a <script src="./downloads.js"></script>' \
    -e "s/if('serviceWorker' in navigator/if(false \&\& 'serviceWorker' in navigator/" \
    index.html > "$OUT/assets/index.html"
grep -q 'src="./downloads.js"' "$OUT/assets/index.html"
grep -q "if(false && 'serviceWorker'" "$OUT/assets/index.html"
"$TOOLS/aapt2" compile --dir "$OUT/res" -o "$OUT/resources.zip"
"$TOOLS/aapt2" link -I "$JAR" --manifest android/AndroidManifest.xml \
    -A "$OUT/assets" -o "$OUT/base.apk" "$OUT/resources.zip"
compiler=(javac)
if [[ -n "${ECJ_JAR:-}" ]]; then compiler=(java -jar "$ECJ_JAR" -proc:none); fi
"${compiler[@]}" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$JAR:$TOOLS/core-lambda-stubs.jar" \
    -d "$OUT/classes" android/src/*.java
"$TOOLS/d8" --min-api 26 --lib "$JAR" --output "$OUT/dex" "$OUT"/classes/io/github/shioend/motionflow/*.class
(cd "$OUT/dex" && zip -q "$OUT/base.apk" classes.dex)
"$TOOLS/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
# Test signing only. Never add the private key to the repository.
KEY="$HOME/.android/motionflow-test.keystore"
if [[ ! -f "$KEY" ]]; then
    mkdir -p "$HOME/.android"
    (umask 077; keytool -genkeypair -keystore "$KEY" -storepass android -keypass android \
        -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=MotionFlow Test")
fi
APK="$ROOT/dist/MotionFlow.apk"
"$TOOLS/apksigner" sign --ks "$KEY" --ks-key-alias androiddebugkey \
    --ks-pass pass:android --key-pass pass:android --v4-signing-enabled false \
    --out "$APK" "$OUT/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$APK"
"$TOOLS/zipalign" -c 4 "$APK"
sha256sum dist/MotionFlow.apk
