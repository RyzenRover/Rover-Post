import type { DetectionAlert, Incident } from '../types'

export type WebhookTarget = 'teams' | 'slack' | 'ticket'

export interface WebhookPreview {
  target: WebhookTarget
  title: string
  note: string
  payload: string
}

function incidentFacts(incident: Incident): Record<string, string> {
  return {
    id: incident.id,
    category: incident.category,
    severity: incident.severity,
    zone: incident.zone,
    status: incident.status,
    narrative: incident.narrative,
    officer_id: incident.officerId,
    created_at: incident.createdAt,
  }
}

function alertFacts(alert: DetectionAlert): Record<string, string> {
  return {
    id: alert.id,
    rule_id: alert.ruleId,
    rule_name: alert.ruleName,
    severity: alert.severity,
    zone: alert.zone,
    title: alert.title,
    detail: alert.detail,
    timestamp: alert.timestamp,
  }
}

export function previewIncidentWebhook(target: WebhookTarget, incident: Incident): WebhookPreview {
  const facts = incidentFacts(incident)
  if (target === 'teams') {
    return {
      target,
      title: 'Microsoft Teams',
      note: 'Example incoming-webhook payload. This demo does not post to Teams.',
      payload: JSON.stringify(
        {
          type: 'message',
          attachments: [
            {
              contentType: 'application/vnd.microsoft.card.adaptive',
              content: {
                $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
                type: 'AdaptiveCard',
                version: '1.5',
                body: [
                  { type: 'TextBlock', size: 'Medium', weight: 'Bolder', text: `Rover Post incident ${incident.id}` },
                  { type: 'FactSet', facts: Object.entries(facts).map(([title, value]) => ({ title, value })) },
                ],
              },
            },
          ],
        },
        null,
        2,
      ),
    }
  }
  if (target === 'slack') {
    return {
      target,
      title: 'Slack',
      note: 'Example incoming-webhook payload. This demo does not post to Slack.',
      payload: JSON.stringify(
        {
          text: `Rover Post incident ${incident.id} (${incident.severity}) at ${incident.zone}`,
          blocks: [
            {
              type: 'header',
              text: { type: 'plain_text', text: `Incident ${incident.id}` },
            },
            {
              type: 'section',
              fields: [
                { type: 'mrkdwn', text: `*Severity:*\n${incident.severity}` },
                { type: 'mrkdwn', text: `*Zone:*\n${incident.zone}` },
                { type: 'mrkdwn', text: `*Category:*\n${incident.category}` },
                { type: 'mrkdwn', text: `*Status:*\n${incident.status}` },
              ],
            },
            { type: 'section', text: { type: 'mrkdwn', text: incident.narrative } },
          ],
        },
        null,
        2,
      ),
    }
  }
  return {
    target,
    title: 'Generic ticketing webhook',
    note: 'Example ticket-create payload for a generic webhook receiver. This demo does not open a ticket.',
    payload: JSON.stringify(
      {
        source: 'rover_post',
        kind: 'incident',
        ticket: {
          title: `${incident.severity} ${incident.category} at ${incident.zone}`,
          priority: incident.severity,
          description: incident.narrative,
          external_id: incident.id,
          site: 'Northline Campus',
          zone: incident.zone,
          officer_id: incident.officerId,
          opened_at: incident.createdAt,
        },
      },
      null,
      2,
    ),
  }
}

export function previewAlertWebhook(target: WebhookTarget, alert: DetectionAlert): WebhookPreview {
  const facts = alertFacts(alert)
  if (target === 'teams') {
    return {
      target,
      title: 'Microsoft Teams',
      note: 'Example incoming-webhook payload. This demo does not post to Teams.',
      payload: JSON.stringify(
        {
          type: 'message',
          attachments: [
            {
              contentType: 'application/vnd.microsoft.card.adaptive',
              content: {
                $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
                type: 'AdaptiveCard',
                version: '1.5',
                body: [
                  { type: 'TextBlock', size: 'Medium', weight: 'Bolder', text: alert.title },
                  { type: 'FactSet', facts: Object.entries(facts).map(([title, value]) => ({ title, value })) },
                ],
              },
            },
          ],
        },
        null,
        2,
      ),
    }
  }
  if (target === 'slack') {
    return {
      target,
      title: 'Slack',
      note: 'Example incoming-webhook payload. This demo does not post to Slack.',
      payload: JSON.stringify(
        {
          text: `${alert.severity.toUpperCase()} Rover Post alert: ${alert.title}`,
          blocks: [
            { type: 'header', text: { type: 'plain_text', text: alert.title } },
            { type: 'section', text: { type: 'mrkdwn', text: alert.detail } },
            {
              type: 'section',
              fields: [
                { type: 'mrkdwn', text: `*Rule:*\n${alert.ruleId}` },
                { type: 'mrkdwn', text: `*Severity:*\n${alert.severity}` },
                { type: 'mrkdwn', text: `*Zone:*\n${alert.zone}` },
              ],
            },
          ],
        },
        null,
        2,
      ),
    }
  }
  return {
    target,
    title: 'Generic ticketing webhook',
    note: 'Example ticket-create payload for a generic webhook receiver. This demo does not open a ticket.',
    payload: JSON.stringify(
      {
        source: 'rover_post',
        kind: 'detection_alert',
        ticket: {
          title: alert.title,
          priority: alert.severity,
          description: alert.detail,
          external_id: alert.id,
          rule_id: alert.ruleId,
          site: 'Northline Campus',
          zone: alert.zone,
          opened_at: alert.timestamp,
        },
      },
      null,
      2,
    ),
  }
}
