# Connect TAYOG

## USB: easiest on a presentation PC

1. Open the published site in desktop Google Chrome or Microsoft Edge. USB access requires HTTPS, or localhost during local preview.
2. Use a USB data cable to connect the Arduino Uno R4 WiFi running PostureBraceV6 or TAYOG_Posture_Website (V7).
3. Close Arduino IDE's Serial Monitor and Serial Plotter so they do not hold the port.
4. Select **Connect device → USB → Choose Arduino USB device**, select the board, and click Connect.
5. The site reads the existing normal serial output at 115200 baud. No firmware replacement, Internet connection, ThingSpeak channel, or API key is needed for USB.
6. If the board restarts, follow its calibration steps. Hold a comfortable upright pose, then lean forward about 30 degrees when prompted. Return upright after calibration. The site shows the firmware's prompts as they arrive. Use **Recalibrate** to send the existing `c` command.

If you see no measurements, verify that normal serial output is enabled. Plotter mode (`p`) and raw dump mode (`d`) use different formats. Turn those modes off in Serial Monitor, close it, and reconnect. A charging-only cable will not work. Missing or uncalibrated sensors are shown as missing readings, never as a healthy score.

USB classification uses the firmware's state: non-good states are Poor. A good state is Great when both angles are within ±7°, otherwise Good. This is an instantaneous score, unlike the cloud upload-window score. Browser history timestamps reflect when the PC received each line. Trigger counts are unavailable over the normal V6 status line and display a dash.

## Wireless: ThingSpeak

1. Configure the board's Wi-Fi and ThingSpeak Write API Key privately in your existing firmware. Do not commit passwords or keys to a public repository.
2. Connect the board to a 2.4 GHz Wi-Fi network with Internet access. On an iPhone hotspot, enable Maximize Compatibility if needed.
3. Select the matching firmware layout. Current V7 uses Field 1 for overall, with optional upper/lower scores in Fields 2–3 and trigger counts in Fields 4–6. Enable TS_UPLOAD_EXTRA_FIELDS in the firmware and the corresponding channel fields to include these extras. V6 uses Fields 1–3 for upper, lower, overall, with trigger counts in Fields 4–6. The original one-field example remains available separately.
4. In the site, choose **Wi-Fi · ThingSpeak** and paste the channel link or numeric Channel ID. Private channels also need a Read API Key. The site does not need or accept your Write API Key for uploading.
5. Press **Connect & load history**. The Channel ID and layout are remembered locally. A private Read API Key must be reentered for each page session.

The firmware normally uploads every 20 seconds. The site checks every 20 seconds and marks readings older than 90 seconds as old. If the channel is reachable but empty, it says so. An old cloud reading is not a current live measurement. Good/Great percentages count saved samples, not duration.

The original one-field sample is supported under **Firmware and field mapping → Original example**. Its missing upper/lower values stay blank.

## History and presentation demo

Real history is stored on this browser for the selected connection, up to 3,000 samples. USB histories are grouped by board vendor/product type, not a personal identity or individual physical board. Cloud histories are grouped by Channel ID and layout. Other computers do not share this browser history. Cloud connection loads the latest available channel records.

Export CSV before clearing browser data or switching PCs. Clear saved history removes only the selected local record; it does not erase the ThingSpeak channel. An active cloud connection can reload its channel history at the next check.

The presentation demo is explicitly simulated. It never mixes with real data or uploads to a channel. CSV exports of demo data include the Demo (simulated) source.

## Hardware testing

The website's parsers and simulated interface can be checked without the board. Physical sensor accuracy, motor behavior, USB port access, and live ThingSpeak updates require the real powered prototype and a successful connection.
