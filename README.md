# TAYOG

Technological Aid for Your Optimal Good Posture. A presentation website and posture monitor for the DLSU Integrated School research prototype by George Aleksandr T. Chua, Karl Ashton P. Jamilarin, and Samantha Elysse F. Mercado.

## Website

The site runs as static HTML, CSS, and JavaScript. It works at a GitHub Pages repository path without a build step or dependencies.

- Actual prototype photos and the team's research poster.
- USB monitoring of the existing PostureBraceV6 and TAYOG_Posture_Website (V7) normal serial output at 115200 baud.
- Current V7 layout (the default): overall in Field 1, optional upper/lower in Fields 2–3, trigger counts in Fields 4–6. Enable TS_UPLOAD_EXTRA_FIELDS in the firmware to supply zone scores and counts over Wi-Fi. Overall-only uploads are supported without inventing zone readings.
- ThingSpeak V6 layout: upper score in Field 1, lower score in Field 2, overall in Field 3, upper/lower trigger counts in Fields 4–5, total trigger count in Field 6. Overall is displayed as the weaker zone; both zones must be valid.
- Optional legacy one-field layout for the earlier upload example.
- Clearly labeled simulated presentation demo, separate from real readings.
- Timestamped chart and paginated history, range filters, and CSV export.
- Up to 3,000 saved samples per connection in the current browser. USB saves at most once per 5 seconds unless a score changes. Cloud initially requests up to 8,000 channel records and retains the most recent 3,000, then polls the most recent 100 every 20 seconds.
- Read keys remain in page memory only. No write keys, Wi-Fi credentials, or recorded wearer data are included in the repository.

## Preview and checks

Requires Node.js. No package installation is necessary.

```sh
node --test core.test.mjs
node dev-server.mjs
```

Open http://127.0.0.1:4173. See [SETUP.md](SETUP.md) for connection instructions.

## GitHub Pages

Push this directory to a public repository. In **Settings → Pages**, choose **Deploy from a branch**, selecting **main / (root)** and save. GitHub builds and publishes the site. All site paths are relative. There are no private files or firmware in this repository.

## Research context

The supplied poster describes a three-sensor concept; the actual V6 firmware uses two zones. The site states that distinction. Scores are indicators relative to calibration, not medical measurements or proof of health benefits. No measured research outcomes are invented. Prototype photos and poster were provided by the research team for publication.

## Connection references

- [Chrome Web Serial documentation](https://developer.chrome.com/docs/capabilities/serial/)
- [MathWorks ThingSpeak read API](https://www.mathworks.com/help/thingspeak/readdata.html)
