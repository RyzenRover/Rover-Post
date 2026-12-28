# Rover Post

A modern guard-tour and incident reporting app, built as an alternative to rigid commercial security tools. Rover Post logs patrol check-ins, incidents, and shift status, and turns each one into a structured JSON event that a security monitoring system can ingest. All sample data is fictional.

## Live demo

[Open Rover Post](https://ryzenrover.github.io/Rover-Post/)

## What it does

- Track shift status as Active, Break, or Off Duty, and log clock-in and clock-out
- Check in at patrol checkpoints with one tap, a timestamp, a status tag, and a short note
- File and filter incidents by category and severity
- Turn every shift change, checkpoint check-in, and incident into a structured JSON event
- View the event stream on the Security Information and Event Management (SIEM) tab, filter it, and export it as a JSON file or a newline-delimited JSON file

## Sample data

The officer, badge, post, site, patrols, and incidents are fictional. Rover Post runs entirely in the browser and stores its data locally. It needs no account, database, or API keys.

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
