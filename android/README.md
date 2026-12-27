# MotionFlow for Android

[Download the test APK](https://github.com/shio-end/MotionFlow/raw/refs/heads/main/dist/MotionFlow.apk)

Version 1.2.1-test runs on Android 8.0 or later with an up-to-date Android System WebView. The app packages the editor, icons, preview images and QR decoder locally. External libraries, links, AI models and some codecs depend on network or device support. The app uses the Android document picker for imports and exports. Keep the app open until the save completes.

Projects are stored in this app's WebView. They are separate from your browser projects. Export a project bundle before uninstalling or changing builds. Uninstalling deletes app-local data.

## AI editing and MCP

[คู่มือภาษาไทย พร้อมคำสั่งตัวอย่าง](AI.md)

Tap **✦ AI** in the editor. On-device commands include `Split in half`, `Cut 1-3`, `Trim 0-4`, `Remove silence`, `Join clips`, `Volume 50%`, `Fade 0.4`, `Zoom 120%` and `Caption Welcome`. Smart Cut clusters the audio envelope locally. Free-form planning requires an OpenAI or Gemini API key and compatible model. The Android bridge sends instructions and timing metadata, keeping media and filenames local. Review cloud and MCP proposals on the device. Each accepted batch is one undo step.

The 1.2.1 APK in this repository uses the same package and signing certificate as the 1.1 and 1.2.0 APKs published here. Export a backup first. Builds generated on another machine may have a different key.

## Moving projects from 1.0

The preview uses a separate application ID (`io.github.shioend.motionflow.preview`) and test signing certificate. Look for **MotionFlow** with a blue filmstrip around a play button. Tap the logo on Home to confirm the version is 1.2.1-test. Keep the original installed while transferring projects.

1. Open each project in MotionFlow 1.0, select **Export** and choose **Project Bundle**.
2. Save the `.omproj` file with the Android document picker.
3. Open **MotionFlow** with the filmstrip icon, tap **Import** on Home and select that file. Check your layers and media before removing the original app.

## Build from source

On Linux, install a JDK (17 or 21), zip, and Android SDK platform 35 with Build Tools 35.0.0. Set ANDROID_HOME to the SDK directory and run this from the repository root.

```sh
bash android/build.sh
```

The script packages the current web app, compiles the Java activity, signs the APK, verifies the signature and alignment, and prints the SHA-256 checksum for dist/MotionFlow.apk. The build also supports an optional ECJ_JAR pointing to an Eclipse Java compiler.

The test key is created in ~/.android/motionflow-test.keystore on the build machine. Keep it private. A fresh build environment generates a different test key. Android requires matching signing keys for in-place updates. For distribution, use a persistent private release key and increase the version code with each release.

The test APK uses the upstream project's GPL-3.0-only license. See [LICENSE](../LICENSE) and [third-party notices](../THIRD_PARTY_NOTICES.txt).

## Regression checks

Run `python tests/touch_smoke.py` and `python tests/assistant_smoke.py` from the repository root after building. These tests need Python, Playwright with Chromium, FFmpeg and a JDK. The assistant check uses a synthetic clip, Chromium with the APK's assets, a simulated Android message channel and provider response, and the Java HTTP listener on loopback port 39712. It does not require a cloud key or test Android hardware.
