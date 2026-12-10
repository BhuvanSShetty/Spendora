# Spendora Capture for Android

An Android companion for Spendora. Once the user opts in, it checks every new incoming SMS for `Rs`, `Rs.`, `INR` or `₹` followed by a number. Matching messages, including personal messages, are sent in full together with the sender to the user's Spendora account. Common OTP and failed-payment messages are excluded, but filtering is not perfect. No SMS history is read. The server may place ambiguous messages in Review rather than creating a transaction.

## Install or update

1. Install the APK on an Android 8.0+ phone. This version is signed with the same debug key as the first test APK; installing it over that version should preserve its saved key and queue. Avoid uninstalling if you want to keep that data.
2. If the app shows `Capture key: not connected`, create a key under Spendora → Connections, paste it and tap **Test and save capture key**. After a successful test the field clears because the key was saved securely; the status confirms it.
3. Read the SMS disclosure, tap **Enable SMS access and capture**, and allow the Android SMS permission. Existing users must explicitly enable the broader amount-based filter after updating.
4. If no Android permission popup appears, tap **Open Android app settings** and check Permissions → SMS. Some installers impose additional restrictions on SMS access; an APK cannot bypass these restrictions. Android's app settings may offer an **Allow restricted settings** option on some devices. If the permission is unavailable or greyed out, install through an installer that allowlists the permission or ask the device administrator.
5. Allow notifications to get an alert when an item is sent for review. Tap the notification to open the Review inbox and add a remark. The app does not automatically open a remark dialog in the background.
6. Check **Recent activity** to see SMS receipt, skip reason, queue status, upload result and HTTP errors. The log contains no SMS text, sender, amount or key. If no SMS is logged, check the permission, SIM and Android battery restrictions. Pause new capture in the app if needed.

The capture key and pending messages are encrypted with Android Keystore and excluded from backups. Pending uploads keep their original event ID on retries and are bound to the original key. The app needs network access to send; the Android scheduler, force-stop or battery restrictions may delay it. Disconnecting removes the local key and pending queue but does not revoke the key on the website.

The backend and web addresses are configured in `CaptureClient.java`. HTTPS is required. No credentials are included. Google Play restricts SMS permissions; this directly installed debug APK is not a Play Store release.

## Build and test

Open in Android Studio or run `gradle :app:assembleDebug` with Android SDK platform 36, JDK 17+, Gradle 8.13 and Android Gradle Plugin 8.12.0. The debug APK is at `app/build/outputs/apk/debug/app-debug.apk`.

For a dependency-free debug build with platform 36 and build-tools 36.0.0 installed, set `ANDROID_HOME` and run `./build-apk.sh`. The output and locally generated debug signing key are kept under `build/manual/`; retain the same key to install updates over an existing debug build. A release requires a separately generated and protected release key.

```sh
mkdir -p build/filter-test
javac -d build/filter-test app/src/main/java/in/bhuvans/spendora/capture/MessageFilter.java tests/in/bhuvans/spendora/capture/MessageFilterTest.java
java -cp build/filter-test in.bhuvans.spendora.capture.MessageFilterTest
```
