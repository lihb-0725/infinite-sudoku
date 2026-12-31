#!/usr/bin/env bash
# Builds a signed APK without Gradle. Needs (Ubuntu/Debian):
#   sudo apt install aapt apksigner zipalign android-sdk-platform-23 dalvik-exchange openjdk-17-jdk
set -e
cd "$(dirname "$0")"
AJ=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
KS=${KEYSTORE:-sudoku.keystore}; KSPASS=${KEYSTORE_PASS:-sudoku123}
rm -rf gen obj build && mkdir -p gen obj build/assets/web
# The web version is the app's screen. sw.js is only for browsers.
cp -r web/. build/assets/web/ && rm build/assets/web/{sw.js,_headers}
aapt package -f -m -J gen -M AndroidManifest.xml -S res -A build/assets -I "$AJ" -F build/app.unsigned.apk
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -bootclasspath "$AJ" -d obj \
  gen/com/infinite/sudoku/R.java src/com/infinite/sudoku/*.java
dalvik-exchange --dex --output=build/classes.dex obj
(cd build && aapt add app.unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 build/app.unsigned.apk build/app.aligned.apk
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass "$KSPASS" -keypass "$KSPASS" \
  -alias sudoku -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Infinite Sudoku"
apksigner sign --ks "$KS" --ks-pass pass:"$KSPASS" --out build/InfiniteSudoku.apk build/app.aligned.apk
echo "Built build/InfiniteSudoku.apk"
