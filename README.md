# Ontos

An island, taskbar and live wallpaper for Windows 11, and an island and live wallpaper for Android.

![Ontos on Windows 11 and Android](docs/media/ontos-hero.png)

**[Watch the demo video](docs/media/ontos-demo.mp4)** 

The pictures and video show the app's own interface on a simulated desktop and phone, with made-up songs and apps.

## Windows

![Ontos on Windows 11](docs/media/ontos-windows.gif)

![Windows screenshots: music, quick controls and themes](docs/media/ontos-windows-screens.png)

- Island at the top of the screen: media, notifications, file shelf, clipboard, quick controls, phone link and more
- Volume and brightness shown in the island
- Floating taskbar with fixed icon positions, media buttons and battery level
- Glass themes, with optional frosted glass behind other apps
- Accent colour that follows your wallpaper, on Windows and Android
- Your own video or picture as a live wallpaper, game stats and FPS strip, mic mute and OBS status
- Tells you when a new version is out

## Install

1. Open **Releases** on the right of this page and download `Ontos-Setup.exe`.
2. Run it. It is not code-signed, so Windows SmartScreen may warn you: choose **More info**, then **Run anyway**.

Setup needs administrator rights and downloads the app runtime (about 160 MB) on first install.

## What it changes on your PC

- Can hide the Windows taskbar while its own is on. `Ontos` restores it when you quit; so does uninstalling.
- With frosted glass on, makes other apps' windows see-through and switches on Windows Transparency effects.
- The optional FPS counter adds your account to the Performance Log Users group.
- Asks GitHub for new versions a few times a day (can be turned off in Settings, About).

Uninstall it from Windows Settings, Apps.

## Android

<p align="center"><img src="docs/media/ontos-android.gif" width="300" alt="Ontos on Android"></p>

![Android screenshots: music, quick controls, candy glass, recording and settings](docs/media/ontos-android-screens.png)

Android 8 or newer. The island has music controls, notifications and reminders, volume and brightness,
quick controls, screen recording, an app launcher, a timer and copied text, with themes and your own video or
picture as a live wallpaper. There is no taskbar.

1. Open **Releases** and download `Ontos.apk` on your phone, then open it. Android asks you to allow installing from your browser.
2. Open Ontos and go through **Set up**. The island needs **Ontos island** turned on under Accessibility.
3. If a switch is greyed out, open App info for Ontos, tap the menu at the top and choose **Allow restricted settings**.

Accessibility is used to draw the island above the status bar and to show the volume keys in it.
With a glass theme it also takes a picture
of the area behind the island as it opens, only to blur it; the picture stays in memory and is never saved or sent.
Ontos goes online only to check GitHub for new versions and download them.

## Releasing a new version

Push a tag such as `v2.1.0` (or run `release.bat`). GitHub Actions builds the installer and the APK and publishes the release,
and installed copies offer the update.

The APK is signed with a key kept in the repository secrets `ONTOS_KEYSTORE` and `ONTOS_KEYSTORE_PASSWORD`.
Android only installs an update signed with the same key, so keep a private backup of it.

To build yourself on Linux: install `mono-mcs mono-devel mono-utils nsis nodejs npm`, then `sh build.sh`.

## Contributors

Made by [ezio](https://github.com/Phrixn) together with [Claude](https://claude.ai) (Anthropic).

## Licence

MIT. FPS readings use [PresentMon](https://github.com/GameTechDev/PresentMon) (MIT, licence in `vendor/`).
