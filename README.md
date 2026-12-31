# EditMii

A stripped down version of Kat21's Mii Creator web app, with a brand new Wii theme, Wii export compatibility added, and no required login.

Based on [AnonymousUser98's Mii Creator fork](https://github.com/AnonymousUser98/mii-creator).

> [!TIP]
> Try the [web app](https://piporgames.github.io/mii-creator/) or [download the latest Windows desktop release](https://github.com/PiporGames/mii-creator/releases/latest/download/EditMii.exe).

## Run locally

```sh
npm ci
npm run dev
```

Open [localhost:8000](http://127.0.0.1:8000/) in a browser with WebGL 2 support.

For optional menu music, place your own `mii_plaza_theme.mp3` in `public/assets/audio/`. Local music, NAND data and generated bundles are ignored by Git.

Drop a Wii Mii (`.RCD`, `.MII` or `.RSD`) or an `RFL_DB.dat` onto the editor. Opening a database shows the Mii library: select a card to edit, delete, or export that Mii. The web version edits a copy in memory: download the updated database before closing it. The library manages the 100 official Channel slots and preserves Wii Parade data.

## Windows desktop

On Windows x64, with Node.js and the .NET 9 SDK, run `npm ci` and `powershell -ExecutionPolicy Bypass -File desktop/build.ps1`. Distribute `out/desktop/EditMii.exe` by itself. Microsoft Edge WebView2 Runtime must be installed on the target PC; the app works offline.

Put the EXE beside `UserData` to open `UserData\NAND\shared2\menu\FaceLib\RFL_DB.dat` automatically, or drop a database onto the window. Close Retro Rewind or Dolphin before editing. The desktop app saves to the opened database and keeps the previous version as `RFL_DB.dat.editmii.bak`. **Download database** saves a separate copy.

## Credits

- Mii Creator by Kat21, forked by AnonymousUser98.
- 3D rendering by [FFL.js](https://github.com/ariankordi/FFL.js) and Three.js.
- Wii format documented by [WiiBrew](https://wiibrew.org/wiki/Mii_data); test sample from [MiiDataFiles](https://github.com/HEYimHeroic/MiiDataFiles).

#### Responsible Use of AI

> This project is a stripped down version of someone else's work, which has been rebuilt entirely using artificial intelligence, while being supervised and controlled by real humans.
