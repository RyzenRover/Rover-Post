import type { Kpis } from '../lib/kpis'

interface KpiStripProps {
  kpis: Kpis
}

export function KpiStrip({ kpis }: KpiStripProps) {
  const cards = [
    {
      id: 'tour',
      label: 'Tour Completion',
      value: `${kpis.tourCompletion}%`,
      testId: 'kpi-tour',
      tone: 'text-cyan',
    },
    {
      id: 'open',
      label: 'Open Incidents',
      value: String(kpis.openIncidents),
      testId: 'kpi-open',
      tone: 'text-amber',
    },
    {
      id: 'alerts',
      label: 'High/Critical Alerts',
      value: String(kpis.highCriticalAlerts),
      testId: 'kpi-alerts',
      tone: 'text-crit',
    },
    {
      id: 'siem',
      label: 'SIEM Events Today',
      value: String(kpis.siemEventsToday),
      testId: 'kpi-siem',
      tone: 'text-ok',
    },
  ]

  return (
    <section className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Shift KPIs">
      {cards.map((card) => (
        <article
          key={card.id}
          className="rounded-xl border border-line bg-panel px-3 py-3"
          data-testid={card.testId}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mute">
            {card.label}
          </p>
          <p className={`mt-1 font-mono text-2xl font-semibold ${card.tone}`}>{card.value}</p>
        </article>
      ))}
    </section>
  )
}
