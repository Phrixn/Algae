![Algae](docs/media/algae-logo.png)

# Algae

An island, taskbar and live wallpaper for Windows 11, and an island and live wallpaper for Android.

![Algae on Windows 11 and Android](docs/media/algae-hero.png)

**[Watch the demo video](docs/media/algae-demo.mp4)** 


## Windows

![The island opening in glass on Windows 11](docs/media/algae-windows.webp)

![The taskbar and frosted glass on other apps](docs/media/algae-taskbar.webp)

![Windows screenshots: music, quick controls, frosted glass and the taskbar](docs/media/algae-windows-screens.png)

- Island at the top of the screen: media, notifications, file shelf, clipboard, quick controls, phone link and more
- Volume and brightness shown in the island
- Floating taskbar with fixed icon positions, media buttons and battery level
- Glass themes, with optional frosted glass behind other apps
- Accent colour that follows your wallpaper, on Windows and Android
- Your own video or picture as a live wallpaper, game stats and FPS strip, mic mute and OBS status
- Tells you when a new version is out

## Install

1. Open **Releases** on the right of this page and download `algae-Setup.exe`.
2. Run it. Windows SmartScreen may warn you because the file is not code-signed ([why, and how to check it](#why-windows-warns-you)).
   To continue, choose **More info**, then **Run anyway**.

Setup needs administrator rights and downloads the app runtime (about 160 MB) on first install.

## What it changes on your PC

- Starts with Windows after the first run (can be turned off in Settings).
- Can hide the Windows taskbar while its own is on. Algae restores it when you quit; so does uninstalling.
- With frosted glass on, makes other apps' windows see-through and switches on Windows Transparency effects.
- The optional FPS counter adds your account to the Performance Log Users group.
- Asks GitHub for new versions a few times a day (can be turned off in Settings, About).

Uninstall it from Windows Settings, Apps.

## Why Windows warns you

`algae-Setup.exe` is not code-signed. Signing needs a paid certificate tied to a verified identity, and Algae is
a free project that doesn't have one. SmartScreen warns about unsigned files that few people have downloaded.
The warning means Windows doesn't know who published the file. It is not the result of finding malware in it.

**Algae contains no malware, ads or tracking.** You don't have to take our word for that:

- **Read the source.** All of Algae's own code is in this repository.
- **See how it was built.** GitHub builds the release files from that source; the logs are under [Actions](https://github.com/Phrixn/Algae/actions).
- **Check your download** against the SHA-256 below.
- **Scan it** at [VirusTotal](https://www.virustotal.com/gui/home/upload), which checks a file with many antivirus engines.

### SHA-256 for version 2.0.4

| File | SHA-256 |
| --- | --- |
| `algae-Setup.exe` | `b5d25e89a90a3d0e51c6001f78f2c29be6a69b839d9fc422cb9b001c9595db90` |
| `algae.apk` | `353504459c1239b0c3699e49cc2e958bc80662a76932f27a49b813f2c06293c5` |

In PowerShell, from the folder with the download:

```powershell
Get-FileHash .\algae-Setup.exe -Algorithm SHA256
```

The result should match the table (capital letters don't matter). If it doesn't, delete the file and don't run it.
A match shows you have the same file that was published here. For other versions, GitHub shows each file's
SHA-256 on the [Releases](https://github.com/Phrixn/Algae/releases) page.

### What goes over the network

- Setup downloads the app runtime from [Electron's GitHub releases](https://github.com/electron/electron/releases) and checks its SHA-256.
- The app asks GitHub for new versions.
- The web tab loads the pages you open (its home page is DuckDuckGo).
- Lyrics are off by default. When on, the song title and artist are sent to [lrclib.net](https://lrclib.net).
- Twitch chat connects only if you enter a channel.
- Phone sharing runs on your local network, and only after you choose to show the QR code.

The FPS counter uses `PresentMon.exe`, a third-party tool from [GameTechDev](https://github.com/GameTechDev/PresentMon) that ships with Algae.

## Android

<p align="center"><img src="docs/media/algae-android.webp" width="300" alt="The island opening in glass on Android"></p>

![Android screenshots: the pill, music and quick controls in glass](docs/media/algae-android-screens.png)

Android 8 or newer. The island has music controls, notifications and reminders, volume and brightness,
quick controls, screen recording, an app launcher, a timer and copied text, with themes and your own video or
picture as a live wallpaper. There is no taskbar.

1. Open **Releases** and download `algae.apk` on your phone, then open it. Android asks you to allow installing from your browser.
2. Open Algae and go through **Set up**. The island needs **Algae island** turned on under Accessibility.
3. If a switch is greyed out, open App info for Algae, tap the menu at the top and choose **Allow restricted settings**.

Accessibility is used to draw the island above the status bar and to show the volume keys in it.
With a glass theme it also takes a picture
of the area behind the island as it opens, only to blur it; the picture stays in memory and is never saved or sent.
Algae goes online only to check GitHub for new versions and download them.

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
