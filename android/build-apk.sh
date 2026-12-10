#!/bin/sh
set -eu
SDK="${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK}"
BT="$SDK/build-tools/36.0.0"
PLATFORM="$SDK/platforms/android-36/android.jar"
OUT=build/manual
mkdir -p "$OUT/compiled" "$OUT/gen" "$OUT/classes" "$OUT/dex"
sed 's/<manifest /<manifest package="in.bhuvans.spendora.capture" /' app/src/main/AndroidManifest.xml > "$OUT/AndroidManifest.xml"
"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/compiled"
"$BT/aapt2" link --auto-add-overlay -I "$PLATFORM" --manifest "$OUT/AndroidManifest.xml" --java "$OUT/gen" --min-sdk-version 26 --target-sdk-version 35 --version-code 3 --version-name 0.3.0 -o "$OUT/resources.apk" "$OUT/compiled"/*.flat
find app/src/main/java "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -source 17 -target 17 -classpath "$PLATFORM" -d "$OUT/classes" @"$OUT/sources.txt"
jar cf "$OUT/classes.jar" -C "$OUT/classes" .
"$BT/d8" --min-api 26 --lib "$PLATFORM" --output "$OUT/dex" "$OUT/classes.jar"
cp "$OUT/resources.apk" "$OUT/unaligned.apk"
(cd "$OUT/dex" && "$BT/aapt" add ../unaligned.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"
if [ ! -f "$OUT/debug.keystore" ]; then keytool -genkeypair -keystore "$OUT/debug.keystore" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US' >/dev/null 2>&1; fi
"$BT/apksigner" sign --ks "$OUT/debug.keystore" --ks-pass pass:android --key-pass pass:android --out "$OUT/spendora-capture-debug.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify "$OUT/spendora-capture-debug.apk"
