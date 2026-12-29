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
