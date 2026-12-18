# Lava lamp

The companion app for a home-made, touch-controlled LED lava lamp
(Raspberry Pi 5, 16 × 32 LED cylinder).

**The app: https://www.christianrasmussen.dk/lavalamp/**

* `index.html` – the app. Here it talks to the lamp over Bluetooth (Chrome /
  Edge); the lamp also serves the same app itself at http://lavalamp.local/.
  "Try the demo" runs it without a lamp.
* `guide.html` – a printable one-page quick-start card with a QR code.
* `app.html` – the old address; forwards to the app.
* `lamp.js` – the lamp drawing in the browser, and the live picture.
* `manifest.webmanifest`, `icons/` – the app icon for installing it on a phone.

Weather data: [Open-Meteo](https://open-meteo.com/).

*This repository is published automatically from a private source
repository – changes made directly here are overwritten by the next publish.*
