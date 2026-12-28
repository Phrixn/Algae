#!/bin/sh
# Builds Ontos.apk with the plain Android SDK tools (no Gradle, no libraries).
set -e
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:?set ANDROID_HOME to your Android SDK}
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
for p in 35 34 36; do [ -f "$SDK/platforms/android-$p/android.jar" ] && JAR="$SDK/platforms/android-$p/android.jar" && break; done
V=${VERSION:-2.0.0}
CODE=$(echo "$V" | awk -F. '{ print $1 * 10000 + $2 * 100 + $3 }')

rm -rf out ../dist/Ontos.apk ../dist/Ontos-test.apk
mkdir -p out/assets out/classes out/gen ../dist
cp assets/* out/assets/
cp ../app/ui/common.css ../app/ui/common.js out/assets/

"$BT/aapt2" compile --dir res -o out/res.zip
"$BT/aapt2" link -I "$JAR" --manifest AndroidManifest.xml -A out/assets --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$CODE" --version-name "$V" --java out/gen -o out/unaligned.apk out/res.zip
javac -source 8 -target 8 -nowarn -Xlint:-options -classpath "$JAR:$BT/core-lambda-stubs.jar" -d out/classes $(find src out/gen -name '*.java')
"$BT/d8" --release --min-api 26 --lib "$JAR" --output out $(find out/classes -name '*.class')
(cd out && zip -qj unaligned.apk classes.dex)
"$BT/zipalign" -f 4 out/unaligned.apk out/aligned.apk

# The real signing key lives only in the repository's secrets. Without it the result is a throwaway test build.
if [ -n "$ONTOS_KEYSTORE" ]; then
  echo "$ONTOS_KEYSTORE" | base64 -d > out/key.p12
  "$BT/apksigner" sign --ks out/key.p12 --ks-pass env:ONTOS_KEYSTORE_PASSWORD --out ../dist/Ontos.apk out/aligned.apk
  rm out/key.p12
  "$BT/apksigner" verify ../dist/Ontos.apk
else
  keytool -genkeypair -keystore out/test.p12 -storetype PKCS12 -storepass android -alias test -keyalg RSA -keysize 2048 -validity 30 -dname CN=test
  "$BT/apksigner" sign --ks out/test.p12 --ks-pass pass:android --out ../dist/Ontos-test.apk out/aligned.apk
  "$BT/apksigner" verify ../dist/Ontos-test.apk
fi
ls -l ../dist/*.apk
