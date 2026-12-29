import type { SiemConnectorId, SiemEvent, SiemSeverity } from '../types'

export interface ConnectorPreview {
  id: SiemConnectorId
  title: string
  transport: string
  note: string
  request: string
  filename: string
  mime: string
}

const PLACEHOLDER_HOST = {
  splunk: 'https://splunk.example.invalid:8088/services/collector/event',
  sentinel:
    'https://dce-northline.example.invalid/dataCollectionRules/dcr-roverpost/streams/Custom-RoverPost_CL?api-version=2023-01-01',
  elastic: 'https://elastic.example.invalid:9200/_bulk',
  syslog: 'udp://syslog.example.invalid:514',
}

function epochSeconds(iso: string): number {
  const value = Date.parse(iso)
  return Number.isNaN(value) ? 0 : value / 1000
}

function cefSeverity(severity: SiemSeverity): number {
  if (severity === 'critical') return 10
  if (severity === 'high') return 8
  if (severity === 'medium') return 5
  if (severity === 'low') return 3
  return 1
}

function escapeCef(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll('=', '\\=')
}

export function eventToCef(event: SiemEvent): string {
  const name = event.event_type.replaceAll('_', ' ')
  const extension = [
    `rt=${Date.parse(event.timestamp) || 0}`,
    `externalId=${escapeCef(event.event_id)}`,
    `suser=${escapeCef(event.officer_id)}`,
    `cs1Label=site`,
    `cs1=${escapeCef(event.site)}`,
    `cs2Label=zone`,
    `cs2=${escapeCef(event.zone)}`,
    `cs3Label=status`,
    `cs3=${escapeCef(event.status)}`,
    `msg=${escapeCef(JSON.stringify(event.details))}`,
  ].join(' ')
  return `CEF:0|Rover Post|Guard Tour|1.0|${event.event_type}|${name}|${cefSeverity(event.severity)}|${extension}`
}

export function eventToSyslogCef(event: SiemEvent): string {
  const priority = event.severity === 'critical' || event.severity === 'high' ? 131 : 134
  return `<${priority}>1 ${event.timestamp} rover-post rover_post - ${event.event_id} - ${eventToCef(event)}`
}

function splunkPayload(events: SiemEvent[]): string {
  return events
    .map((event) =>
      JSON.stringify({
        time: epochSeconds(event.timestamp),
        host: 'rover-post',
        source: 'rover_post',
        sourcetype: 'rover:guardtour',
        event,
      }),
    )
    .join('\n')
}

function sentinelPayload(events: SiemEvent[]): string {
  return JSON.stringify(
    events.map((event) => ({
      TimeGenerated: event.timestamp,
      EventId: event.event_id,
      SourceSystem: event.source_system,
      EventType: event.event_type,
      Severity: event.severity,
      OfficerId: event.officer_id,
      Site: event.site,
      Zone: event.zone,
      Status: event.status,
      Details: event.details,
    })),
    null,
    2,
  )
}

function elasticBulk(events: SiemEvent[]): string {
  return events
    .flatMap((event) => [
      JSON.stringify({ index: { _index: 'rover-post-events', _id: event.event_id } }),
      JSON.stringify({
        '@timestamp': event.timestamp,
        event: {
          id: event.event_id,
          kind: 'event',
          category: event.event_type.startsWith('incident') ? 'intrusion_detection' : 'iam',
          type: event.event_type,
          severity: event.severity,
        },
        observer: { product: 'Rover Post', vendor: 'Rover Post', type: 'physical_security' },
        user: { id: event.officer_id },
        labels: { site: event.site, zone: event.zone, status: event.status },
        rover_post: event,
      }),
    ])
    .join('\n')
}

export function previewConnector(
  connector: SiemConnectorId,
  events: SiemEvent[],
): ConnectorPreview {
  if (connector === 'splunk') {
    const body = splunkPayload(events)
    return {
      id: connector,
      title: 'Splunk HTTP Event Collector',
      transport: `POST ${PLACEHOLDER_HOST.splunk}`,
      note: 'A browser cannot reliably post to a collector. This is the exact HTTP Event Collector request Rover Post would send. Replace the placeholder host and token in your own collector; this demo never stores a token.',
      request: [
        `POST ${PLACEHOLDER_HOST.splunk}`,
        'Authorization: Splunk <paste-collector-token>',
        'Content-Type: application/json',
        '',
        body,
      ].join('\n'),
      filename: 'rover-post-splunk-hec.txt',
      mime: 'text/plain',
    }
  }

  if (connector === 'sentinel') {
    const body = sentinelPayload(events)
    return {
      id: connector,
      title: 'Microsoft Sentinel (Log Analytics)',
      transport: `POST ${PLACEHOLDER_HOST.sentinel}`,
      note: 'A browser cannot reliably post to a Log Analytics workspace. This is the Logs Ingestion Application Programming Interface (API) request that would be sent. Workspace identifiers here are placeholders, not secrets.',
      request: [
        `POST ${PLACEHOLDER_HOST.sentinel}`,
        'Authorization: Bearer <paste-ingestion-token>',
        'Content-Type: application/json',
        '',
        body,
      ].join('\n'),
      filename: 'rover-post-sentinel.json',
      mime: 'application/json',
    }
  }

  if (connector === 'elastic') {
    const body = `${elasticBulk(events)}\n`
    return {
      id: connector,
      title: 'Elastic',
      transport: `POST ${PLACEHOLDER_HOST.elastic}`,
      note: 'A browser cannot reliably post to an Elastic cluster. This is the bulk index request in Elastic Common Schema (ECS) fields plus the original Rover Post event.',
      request: [
        `POST ${PLACEHOLDER_HOST.elastic}`,
        'Authorization: ApiKey <paste-elastic-api-key>',
        'Content-Type: application/x-ndjson',
        '',
        body,
      ].join('\n'),
      filename: 'rover-post-elastic.ndjson',
      mime: 'application/x-ndjson',
    }
  }

  const body = events.map(eventToSyslogCef).join('\n') + (events.length ? '\n' : '')
  return {
    id: connector,
    title: 'Syslog in Common Event Format',
    transport: `SYSLOG ${PLACEHOLDER_HOST.syslog}`,
    note: 'A browser cannot reliably emit syslog. This is the RFC 5424 syslog line with a Common Event Format (CEF) payload that a collector would receive.',
    request: body || 'No events match the current filters.',
    filename: 'rover-post-cef.log',
    mime: 'text/plain',
  }
}

export function connectorExportBody(connector: SiemConnectorId, events: SiemEvent[]): string {
  if (connector === 'splunk') return `${splunkPayload(events)}\n`
  if (connector === 'sentinel') return `${sentinelPayload(events)}\n`
  if (connector === 'elastic') return `${elasticBulk(events)}\n`
  return events.map(eventToSyslogCef).join('\n') + (events.length ? '\n' : '')
}
