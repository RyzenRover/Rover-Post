import type { DemoRole } from '../types'
import { DEMO_ROLES } from '../types'
import { roleBlurb } from '../lib/roles'

interface RoleSwitcherProps {
  role: DemoRole
  onRoleChange: (role: DemoRole) => void
}

export function RoleSwitcher({ role, onRoleChange }: RoleSwitcherProps) {
  return (
    <div className="rounded-xl border border-amber/40 bg-amber/10 p-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber">
            Demo role switcher
          </p>
          <p className="text-sm text-paper">Local view only. There is no real sign-in.</p>
        </div>
        <p className="text-xs text-mute" data-testid="role-label">
          Viewing as {DEMO_ROLES.find((item) => item.id === role)?.label}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label="Demo role">
        {DEMO_ROLES.map((item) => {
          const selected = role === item.id
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`role-${item.id}`}
              onClick={() => onRoleChange(item.id)}
              className={`min-h-12 rounded-xl border px-3 text-sm font-semibold ${
                selected ? 'border-amber bg-amber/15 text-amber' : 'border-line bg-panel text-mute'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-mute">{roleBlurb(role)}</p>
    </div>
  )
}
