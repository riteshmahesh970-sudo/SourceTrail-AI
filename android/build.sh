#!/usr/bin/env bash
# Requires a prebuilt web bundle, JDK and Android SDK (platform 35 and build-tools 35).
set -euo pipefail
cd "$(dirname "$0")"/..
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK directory}"
bt="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
platform="${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"
[ -f dist/android.html ] || { echo "Run npm ci and npm run build first."; exit 1; }
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/assets" "$out/classes"
cp dist/android.html "$out/assets/index.html"
"$bt/aapt2" compile --dir android/res -o "$out/res.zip"
"$bt/aapt2" link -I "$platform" -A "$out/assets" --manifest android/AndroidManifest.xml -o "$out/app.apk" "$out/res.zip"
mapfile -t sources < <(find android/src -name '*.java' | sort)
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -encoding UTF-8 -proc:none -source 1.8 -target 1.8 -bootclasspath "$platform:$bt/core-lambda-stubs.jar" -d "$out/classes" "${sources[@]}"
else
  javac -encoding UTF-8 --release 11 -classpath "$platform" -d "$out/classes" "${sources[@]}"
fi
mapfile -t classes < <(find "$out/classes" -name '*.class' | sort)
"$bt/d8" --release --min-api 28 --lib "$platform" --output "$out" "${classes[@]}"
(cd "$out" && zip -q app.apk classes.dex)
"$bt/zipalign" -f 4 "$out/app.apk" "$out/aligned.apk"
# Use a supplied keystore for upgrades. Without one, this is a one-off test install.
if [[ -z "${ST_KEYSTORE:-}" ]]; then
 export ST_KEYSTORE="$out/preview.p12"
 ST_SIGN_PASSWORD=$(python3 -c 'import secrets; print(secrets.token_hex(24))')
 export ST_SIGN_PASSWORD
 keytool -genkeypair -storetype PKCS12 -keystore "$ST_KEYSTORE" -storepass:env ST_SIGN_PASSWORD -alias preview -keyalg RSA -keysize 3072 -validity 825 -dname "CN=SourceTrail V9 Local Preview" >/dev/null
fi
"$bt/apksigner" sign --ks "$ST_KEYSTORE" --ks-pass env:ST_SIGN_PASSWORD --out dist/SourceTrail-V9.apk "$out/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs dist/SourceTrail-V9.apk
"$bt/zipalign" -c 4 dist/SourceTrail-V9.apk
unzip -p dist/SourceTrail-V9.apk assets/index.html | cmp - dist/android.html
