# Rover Post

A modern guard-tour and incident reporting app, built as an alternative to rigid commercial security tools. Rover Post logs patrol check-ins, incidents, and shift status, and turns each one into a structured event that a security monitoring system can ingest. The demo also maps those events into cybersecurity formats, correlates synthetic badge activity, and keeps a tamper-evident log. All sample data is fictional.

## Live demo

[Rover Post demo](https://ryzenrover.github.io/Rover-Post/)

## What it does

- Track shift status as Active, Break, or Off Duty, and log clock-in and clock-out
- Check in at patrol checkpoints with one tap, a timestamp, a status tag, and a short note
- File and filter incidents by category and severity
- Turn every shift change, checkpoint check-in, and incident into a structured JSON event
- View the event stream on the Security Information and Event Management (SIEM) tab, filter it, and export it as a JSON file or a newline-delimited JSON file
- Choose a SIEM connector for Splunk HTTP Event Collector, Microsoft Sentinel (Log Analytics), Elastic, or syslog in Common Event Format, then preview, copy, or download the exact request that would be sent
- Map each event to the Open Cybersecurity Schema Framework (OCSF) and inspect the mapped record
- Run local detection rules for missed or late checkpoints, unrealistic scan speed, and a door or forced-entry event soon after a badge-reader fault
- Import synthetic badge events from a built-in sample, comma-separated values (CSV) file, or JSON file, and review them on a timeline next to patrols and incidents
- Chain every event with a Secure Hash Algorithm 256-bit (SHA-256) digest using Web Crypto, then use Verify integrity to catch an edited stored record
- Preview Microsoft Teams, Slack, and generic ticketing webhook payloads when an incident or alert fires
- Switch a clearly labeled demo role among Officer, Supervisor, and Security Operations Center analyst; there is no real sign-in
- Run a signal sweep at a checkpoint across Bluetooth Low Energy (BLE), Wi-Fi, cellular, and radio frequency (RF), compare results with a fictional known-signal baseline, and flag unknown or persistent transmitters with a suspicion score
- Import a generic comma-separated values (CSV) or JSON file of readings from a handheld RF detector or a companion phone app, using the built-in fictional sample
- Feed suspicious sweep findings into the event stream, Open Cybersecurity Schema Framework mapping, Security Information and Event Management previews, hash chain, and detection rule RP-DET-004, then file an incident from a flagged finding

## Signal sweep limits

The public demo runs a clearly labeled simulated sweep with synthetic findings for each category. Browsers cannot scan Wi-Fi, cellular, or raw RF. A real Bluetooth scan is offered only when the browser exposes experimental passive Web Bluetooth scanning. `requestDevice` needs a user gesture and a device chooser, passive `requestLEScan` is experimental and behind a flag in Chrome, and iOS Safari has no Web Bluetooth. The app never claims a scan happened when it did not, and each finding shows which mode produced it.

This sweep is a patrol aid, not a replacement for professional technical surveillance countermeasures (TSCM). Some devices record without transmitting at all. Many listening devices use Wi-Fi, cellular, RF, or no radio, and phones randomize Bluetooth addresses, so a clean sweep does not prove a room is clean. Real identifiers are only shortened or hashed and stay in the browser.

## Signal file format

CSV files need this header:

```text
checkpoint_id,category,name,identifier,strength,band,advertised,manufacturer
```

`category` is `ble`, `wifi`, `cellular`, or `rf`. `strength` is a number such as an RSSI or detector reading. JSON files are an array of objects with the same fields, or an object with a `readings` array. The demo hashes `identifier` before storing it.

## Sample data

The officer, badge, post, site, patrols, incidents, and access-control events are fictional. Rover Post runs entirely in the browser and stores its data locally. It needs no account, database, or API keys.

## Run locally

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:5173 on that same computer. That address only works while the local development server is running.

## Production build

```bash
npm run build
npm run preview
```

## License

This project is licensed under the MIT License. See LICENSE.
