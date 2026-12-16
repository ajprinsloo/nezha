# Nezha Builds

A kid-friendly picture book for the 76 builds of the
[Elecfreaks Nezha Inventor's Kit](https://wiki.elecfreaks.com/en/microbit/building-blocks/nezha-inventors-kit/),
made to run on an iPad as a home-screen app (PWA).

- **Pick a build** from a grid of photos, filtered by Easy, Vehicles, Creatures, Lights, Music or Home.
- **One step per screen**: big ◀ ▶ buttons, swipe left or right, a progress bar, and a 🔍 zoom.
- Starts with the **parts you need**, ends with the **wiring**, the **code** (with a MakeCode button)
  and a **"You built it!"** screen.
- **Remembers** where each child stopped, and marks finished builds with 🏆.
- **Works offline**: every build you open is saved on the iPad.

## Put it on the iPad

1. Open the site in **Safari** on the iPad.
2. Tap **Share → Add to Home Screen**.
3. Open it once from the home screen while online. Each build you open is then kept for offline use
   (the badge at the top right shows ✓ Offline).

## Run it on a computer

Any static web server works, for example:

```bash
ruby -run -e httpd . -p 8000
```

Then open http://localhost:8000.

## Update the builds

`data/builds.json` and the pictures in `images/` come from the wiki's source files. To refresh them:

```bash
ruby tools/scrape.rb
```

On a Mac the script uses `sips` to shrink large pictures. After changing any app file, bump `VERSION`
in `sw.js` so installed iPads pick up the change.

## Credits

All build instructions and pictures are by [Elecfreaks](https://www.elecfreaks.com/) and come from their wiki.
This is an unofficial, non-commercial viewer for use with the kit.
