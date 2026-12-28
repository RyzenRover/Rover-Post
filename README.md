# Rover Post
A modern guard-tour and incident reporting app, built as an alternative to rigid commercial security tools. Rover Post logs patrol check-ins, incidents, and shift status, and turns each one into a structured JSON event that a security monitoring system can ingest. All sample data is fictional.

Rover Post runs entirely in the browser. Patrol check-ins, incidents, shift status, and telemetry persist in `localStorage`. Sample data is synthetic: officer Ryzen Rover, badge `RP-4417`, post `POST-NLC-02`, site Northline Campus.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

## Production build

```bash
npm run build
npm run preview
```

## What it records

Every shift toggle, checkpoint check-in, and incident becomes a SIEM event with:

`timestamp`, `event_id`, `source_system` (`rover_post`), `event_type`, `severity`, `officer_id`, `site`, `zone`, `status`, `details`.

Export the current filtered stream as `.json` or `.ndjson` from the SIEM tab.
