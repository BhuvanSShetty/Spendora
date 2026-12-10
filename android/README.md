# Spendora Capture for Android

An Android companion for Spendora. Sign in or register with the same email and password as the website. After authentication, the API creates a capture-only connection named **Android device** for that account; the app stores it encrypted with Android Keystore. Passwords and account access tokens are not stored. The Android device connection has no scheduled expiry and remains active until the user signs out or revokes it from **Connections**. Web account sessions and iPhone capture keys keep their existing expiration and behavior.

## Install and use

1. Install the APK on an Android 8.0+ phone. The provided debug APK uses the same signing key as earlier test versions, so installing over an existing version preserves its data. Do not uninstall if you need to keep queued messages.
2. Sign in or register. Existing manually configured capture continues until sign-in finishes. Any pending messages must be sent or explicitly removed before connecting a different key, so they cannot be sent to the wrong account. An earlier manually created key is not revoked automatically; revoke it in the website if no longer needed.
3. Read the disclosure, tap **Enable SMS access and capture**, and allow Android's SMS permission. If no popup appears, open **Android app settings → Permissions → SMS**. Some installers restrict SMS access for downloaded APKs; this app cannot bypass such restrictions.
4. Allow notifications if you want review prompts. The review button opens the website, which has its own session and may ask you to sign in again.
5. **Recent activity** shows status and HTTP errors without SMS text, sender, amount or keys. If an SMS is not captured, check SMS access, Android battery restrictions, and whether the app was force-stopped.
6. To sign out, connect to the internet and tap **Sign out**. The app revokes only this Android device connection; iPhone keys and the account remain active. If unsent messages exist, the confirmation explains that they will be removed from this phone.

After opting in, the app checks every new incoming SMS for `Rs`, `Rs.`, `INR` or `₹` followed by a number. Matching messages, including personal messages, are sent in full together with their sender to the user's account. Common OTP and failed-payment messages are excluded, but filtering is not perfect. No SMS history is read. Pending captures are encrypted, bound to the original capture key, and retried using the same event ID.

The backend and web addresses are configured in `CaptureClient.java`. HTTPS is required. Google Play restricts SMS permissions; this directly installed debug APK is not a Play Store release.

## Build and test

Open in Android Studio with SDK platform 36, JDK 17+, Gradle 8.13 and Android Gradle Plugin 8.12.0, then run `gradle :app:assembleDebug`.

For a dependency-free debug build with platform 36 and build-tools 36.0.0 installed, set `ANDROID_HOME` and run `./build-apk.sh`. The output and locally generated debug signing key are kept under `build/manual/`; retain the same key to install updates over an existing debug build. A release requires a separately generated and protected release key.

```sh
mkdir -p build/filter-test
javac -d build/filter-test app/src/main/java/in/bhuvans/spendora/capture/MessageFilter.java tests/in/bhuvans/spendora/capture/MessageFilterTest.java
java -cp build/filter-test in.bhuvans.spendora.capture.MessageFilterTest
```
