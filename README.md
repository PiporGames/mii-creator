# EditMii · Wii

A stripped down version of Kat21's Mii Creator web app, with a brand new Wii theme, Wii export compatibility added, and no required login.

Based on [AnonymousUser98's Mii Creator fork](https://github.com/AnonymousUser98/mii-creator).

## Run locally

```sh
npm ci
npm run dev
```

Open [localhost:8000](http://127.0.0.1:8000/) in a browser with WebGL 2 support.

For optional menu music, place your own `mii_plaza_theme.mp3` in `public/assets/audio/`. Local music, NAND data and generated bundles are ignored by Git.

Drop a Wii Mii (`.RCD`, `.MII` or `.RSD`) or an `RFL_DB.dat` onto the editor. The web version edits a copy in memory: download the updated database before closing it. The library manages the 100 official Channel slots and preserves Wii Parade data.

## Credits

- Mii Creator by Kat21, forked by AnonymousUser98.
- 3D rendering by [FFL.js](https://github.com/ariankordi/FFL.js) and Three.js.
- Wii format documented by [WiiBrew](https://wiibrew.org/wiki/Mii_data); test sample from [MiiDataFiles](https://github.com/HEYimHeroic/MiiDataFiles).
