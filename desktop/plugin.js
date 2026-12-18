// Olympus for Hermes Desktop: findings, fixes, spend and backlog as a native page.
//
// Loaded uncompiled by Hermes Desktop, so it uses jsx()/jsxs() instead of JSX
// and imports only @hermes/plugin-sdk, react and react/jsx-runtime. All data
// comes from Olympus' own backend through ctx.rest (the same
// plugin_api.py the web dashboard tab uses).
import { Badge, Button, ROUTES_AREA, SIDEBAR_NAV_AREA, host } from '@hermes/plugin-sdk'
import { useEffect, useRef, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const ROUTE = '/olympus'
const POLL_MS = 30000

// Desktop pages a finding can hand off to. Only allow-listed app actions are
// used; findings owned by other pages keep their text without a button.
const VIEW_ACTIONS = {
  '/cron': ['nav.cron', 'Open Routines'],
  '/profiles': ['nav.profiles', 'Open Profiles'],
  '/skills': ['nav.capabilities', 'Open Capabilities'],
  '/config': ['nav.settings', 'Open Settings']
}

const SEVERITY_BADGE = { critical: 'destructive', warning: 'warn', info: 'muted', ok: 'success' }
const VERDICT_BADGE = { cleared: 'success', improved: 'success', unchanged: 'warn', worse: 'destructive', 'still present': 'warn' }

const text = {
  primary: { color: 'var(--ui-text-primary)' },
  secondary: { color: 'var(--ui-text-secondary)' },
  tertiary: { color: 'var(--ui-text-tertiary)' }
}
const row = { borderTop: '1px solid var(--ui-stroke-secondary)', padding: '12px 0' }
const display = { ...text.primary, fontFamily: 'var(--portal-font-display, inherit)', fontWeight: 300, lineHeight: 1.2, margin: 0 }

// The SDK loads one module. Keep the path data in sync with the dashboard crest.
function Crest() {
  const branch = 'M50 93C21 85 4 61 12 30C6 62 26 84 54 91L50 93ZM12 34C10 22 17 12 27 8C24 20 19 27 12 34ZM10 48C1 42 1 31 4 23C10 30 11 39 10 48ZM13 61C4 59 1 50 1 43C10 48 12 54 13 61ZM22 75C12 76 5 68 4 61C13 64 18 68 22 75ZM36 86C25 90 16 84 12 77C24 77 31 81 36 86ZM48 92C40 99 29 97 23 92C32 89 40 89 48 92ZM12 50C11 40 17 32 24 29C23 37 19 45 12 50ZM17 65C12 56 16 49 21 43C22 52 21 57 17 65ZM28 79C20 75 18 66 22 59C27 65 29 72 28 79ZM44 89C35 87 29 79 31 71C38 75 43 81 44 89Z'
  return jsxs('svg', {
    viewBox: '0 0 100 100', width: 60, height: 60, fill: 'currentColor', 'aria-hidden': true,
    style: { color: 'oklch(from var(--ui-text-primary) clamp(0.51, l, 0.8) 0.103 80)' },
    children: [
      jsx('path', { d: branch }),
      jsx('path', { d: branch, transform: 'translate(100 0) scale(-1 1)' }),
      jsx('path', { d: 'M23 57L48 18L57 33L63 27L78 56L63 39L57 45L48 28L36 50L48 40L43 51L25 61ZM39 61L51 43L63 61L51 55ZM32 66Q50 63 68 66Q50 74 32 66Z' }),
      jsx('circle', { cx: 49, cy: 9, r: 4 })
    ]
  })
}

function money(value) {
  const n = Number(value || 0)
  return n > 0 ? '$' + n.toFixed(2) : 'unpriced'
}

function Fact({ label, value }) {
  return jsxs('div', {
    style: { ...row, minWidth: 0 },
    children: [
      jsx('div', { style: { ...text.secondary, fontSize: 12 }, children: label }),
      jsx('div', { style: { ...text.primary, fontSize: 14, fontWeight: 600, marginTop: 2 }, children: value })
    ]
  })
}

function SessionButton({ ctx, target }) {
  const [state, setState] = useState('idle')
  const open = () => {
    setState('opening')
    ctx.rest('/open/session?ref=' + encodeURIComponent(target.ref))
      .then(result => {
        if (result && result.session_id) {
          setState('idle')
          return host.openSession(result.session_id, { profile: result.profile })
        }
        setState('missing')
      })
      .catch(() => setState('missing'))
  }
  return jsx(Button, {
    variant: 'outline',
    size: 'xs',
    disabled: state !== 'idle',
    onClick: open,
    children: state === 'missing' ? 'Session no longer available' : state === 'opening' ? 'Opening…' : 'Open ' + (target.label || 'session') + ' session'
  })
}

function FixButton({ ctx, item, tracked, onFixes }) {
  const [state, setState] = useState('idle')
  if (!item.key || item.severity === 'ok') return null
  if (tracked) return jsx('span', { style: { ...text.secondary, fontSize: 12 }, children: 'Tracking your fix' })
  const track = () => {
    setState('saving')
    ctx.rest('/fixes?key=' + encodeURIComponent(item.key), { method: 'POST' })
      .then(result => {
        if (result && result.tracked) {
          setState('idle')
          onFixes(result.fixes)
          return
        }
        setState('gone')
      })
      .catch(() => setState('failed'))
  }
  return jsx(Button, {
    variant: 'secondary',
    size: 'xs',
    disabled: state !== 'idle',
    onClick: track,
    children: state === 'saving' ? 'Saving…' : state === 'gone' ? 'Already cleared' : state === 'failed' ? 'Could not save' : 'I fixed this'
  })
}

function Finding({ ctx, item, tracked, onFixes }) {
  const action = VIEW_ACTIONS[item.link || item.recommended_view]
  const sessions = (item.targets || []).filter(target => target.kind === 'session' && target.ref)
  if (item.failure_label && item.link === '/cron') {
    return jsxs('article', {
      style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, padding: '14px 0 24px', borderBottom: row.borderTop },
      children: [
        jsxs('div', {
          style: { flex: '1 1 23rem', minWidth: 0, display: 'grid', gap: 4 },
          children: [
            jsx('span', { style: { color: 'var(--portal-status-error-ink, var(--ui-text-primary))', fontWeight: 600 }, children: item.failure_label }),
            jsx('h3', { style: { ...text.primary, fontSize: '1.1875rem', fontWeight: 600, margin: 0 }, children: [item.agent?.label, item.job_label].filter(Boolean).join(' · ') }),
            jsx('p', { style: { ...text.secondary, margin: 0 }, children: item.detail })
          ]
        }),
        jsx(Button, {
          size: 'sm', onClick: () => ctx.runAction(action[0]),
          className: 'olympus-handoff',
          children: [action[1], jsx('span', { 'aria-hidden': true, children: '→' }, 'arrow')]
        })
      ]
    })
  }
  return jsxs('article', {
    style: { ...row, display: 'grid', gap: 6 },
    children: [
      jsxs('div', {
        style: { display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' },
        children: [
          jsx('div', { style: { ...text.primary, fontWeight: 600 }, children: (item.agent ? item.agent.label + ' · ' : '') + item.title }),
          jsx(Badge, { variant: SEVERITY_BADGE[item.severity] || 'muted', children: item.severity })
        ]
      }),
      jsx('div', { style: { ...text.secondary }, children: item.detail }),
      item.evidence ? jsx('div', { style: { ...text.tertiary, fontSize: 12 }, children: item.evidence }) : null,
      jsxs('div', {
        style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 },
        children: [
          ...sessions.map(target => jsx(SessionButton, { ctx, target }, target.ref)),
          action ? jsx(Button, { variant: item.link ? 'outline' : 'textStrong', size: 'sm', onClick: () => ctx.runAction(action[0]), children: action[1] }, 'view') : null,
          onFixes ? jsx(FixButton, { ctx, item, tracked, onFixes }, 'fix') : null
        ]
      })
    ]
  })
}

function Section({ title, subtitle, count, children }) {
  return jsxs('section', {
    style: { display: 'grid', gap: 8 },
    children: [
      jsxs('div', {
        children: [
          jsxs('h2', {
            style: { ...display, fontSize: 'var(--portal-type-display-lg-size, 1.875rem)' },
            children: [title, count ? jsx('span', {
              style: { ...text.secondary, fontFamily: 'var(--portal-font-body, sans-serif)', fontSize: 14, fontWeight: 500, marginLeft: 12 },
              children: String(count).padStart(2, '0')
            }) : null]
          }),
          subtitle ? jsx('div', { style: { ...text.tertiary, fontSize: 12 }, children: subtitle }) : null
        ]
      }),
      children
    ]
  })
}

function OlympusPage({ ctx }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showAdvice, setShowAdvice] = useState(false)
  const inFlight = useRef(false)
  const previous = useRef([])

  const load = () => {
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    ctx.rest('/overview')
      .then(next => {
        const watching = (next.needs_you || []).filter(item => item.kind === 'cron_failed')
        const recovered = []
        for (const item of previous.current) {
          const pending = next.cron_pending?.[item.key]
          if (pending) watching.push({ key: item.key, pending_run_at: pending })
          const run = next.cron_successes?.[item.key]
          if (!run) continue
          const newer = Date.parse(run.at) > Date.parse(item.pending_run_at || item.silent_run_at || item.since)
          if (newer || run.at === item.pending_run_at) recovered.push({ key: item.key, label: run.label })
        }
        previous.current = watching
        setData({ ...next, recovered })
        setError(null)
      })
      .catch(err => setError(String((err && err.message) || err)))
      .finally(() => {
        inFlight.current = false
        setLoading(false)
      })
  }

  useEffect(() => {
    if (!data?.recovered.length) return
    return ctx.setTimeout(() => setData(current => ({ ...current, recovered: [] })), 4500)
  }, [data?.recovered])

  useEffect(() => {
    let stopped = false
    let cancelTimer = () => {}
    const tick = () => {
      if (stopped) return
      load()
      cancelTimer = ctx.setTimeout(tick, POLL_MS)
    }
    tick()
    return () => {
      stopped = true
      cancelTimer()
    }
  }, [])

  if (!data) {
    return jsx('div', {
      style: { padding: 16, ...text.secondary },
      children: error
        ? jsxs('div', { role: 'alert', children: [
          jsx('p', { children: 'Olympus could not reach its backend. Enable it with `hermes plugins enable olympus` and restart the gateway.' }),
          jsx(Button, { variant: 'outline', disabled: loading, onClick: load, children: 'Retry' })
        ] })
        : 'Reading local Hermes state…'
    })
  }

  const tuning = data.tuning || {}
  const hq = tuning.agent_hq || {}
  const metrics = hq.metrics || {}
  const findings = hq.recommendations || []
  const adviceKeys = new Set(findings.filter(item => item.severity !== 'critical').map(item => item.key))
  const queue = (data.needs_you || []).filter(item => item.kind !== 'finding' || !adviceKeys.has(item.key))
  const health = data.health || {}
  const summary = health.failed_cron_count && health.cron_count
    ? health.cron_count + (health.cron_count === 1 ? ' routine' : ' routines') + ' · ' + health.failed_cron_count + (health.failed_cron_count === 1 ? ' needs attention' : ' need attention')
    : health.summary
  const queued = new Set(queue.map(item => item.key))
  const advice = []
  for (const item of findings) {
    if (queued.has(item.key) || item.severity === 'ok') continue
    // Entity findings such as failed worker runs can lack a matching task in the queue.
    if (item.severity === 'critical') queue.push({ ...item, kind: 'finding' })
    else advice.push(item)
  }
  const fixes = data.fixes || []
  const fixKeys = new Set(fixes.map(fix => fix.key))
  const setFixes = next => setData(prev => ({ ...prev, fixes: next }))
  const cron = (data.cost_attribution && data.cost_attribution.cron) || {}
  const background = (data.cost_attribution && data.cost_attribution.background) || {}
  const backlog = (data.backlog && data.backlog.groups) || []

  return jsxs('div', {
    style: {
      height: '100%', boxSizing: 'border-box', overflowY: 'auto', padding: '52px clamp(16px, 3vw, 36px) 32px',
      display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, alignContent: 'start', maxWidth: 1080, margin: '0 auto',
      fontFamily: 'var(--portal-font-body, inherit)', fontSize: 'var(--portal-type-body-size, 0.875rem)',
      lineHeight: 1.45, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere'
    },
    children: [
      jsx('style', { children: `
        button.olympus-handoff {
          background: var(--ui-text-primary);
          color: var(--ui-bg-editor);
          min-height: 40px;
          padding: 0 16px;
          gap: 14px;
          font-size: 13px;
          border-radius: 5px;
        }
        button.olympus-handoff:hover { opacity: .88 }
        .olympus-advice-toggle {
          display: flex;
          align-items: center;
          width: 100%;
          color: inherit;
          font: inherit;
          padding: 0;
          gap: 14px;
          background: transparent;
          border: none;
          cursor: pointer;
        }
        .olympus-advice-toggle::after {
          content: '';
          flex: none;
          width: 8px;
          height: 8px;
          margin-right: 4px;
          border: solid currentColor;
          border-width: 0 1.5px 1.5px 0;
          transform: rotate(45deg);
        }
        .olympus-advice-toggle[aria-expanded=true]::after { transform: rotate(225deg) }
        .olympus-advice-toggle:focus-visible { outline: 2px solid currentColor; outline-offset: 4px }
        .olympus-advice-toggle:hover small { color: var(--ui-text-primary) }
        @media (prefers-reduced-motion: no-preference) {
          .olympus-recovery { animation: olympus-confirm 180ms ease-out }
          @keyframes olympus-confirm { from { opacity: .5 } }
        }
      ` }),
      jsxs('header', {
        style: { display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', borderBottom: row.borderTop, paddingBottom: 24 },
        children: [
          jsxs('div', {
            style: { display: 'flex', alignItems: 'center', gap: 16, marginRight: 'auto' },
            children: [
              jsx(Crest, {}),
              jsx('h1', { style: { ...display, fontSize: 'clamp(2.2rem, 4vw, 3rem)', letterSpacing: '-0.02em' }, children: 'Olympus' })
            ]
          }),
          jsx('div', { style: { ...text.secondary, fontSize: 13 }, children: summary }),
          jsx(Button, { variant: 'outline', size: 'sm', disabled: loading, onClick: load, children: loading ? 'Refreshing…' : error ? 'Retry' : 'Refresh' })
        ]
      }),
      error ? jsx('div', {
        role: 'alert', style: text.primary,
        children: 'Refresh failed. Showing the last available results' + (data.generated_at ? ' from ' + new Date(data.generated_at).toLocaleTimeString() : '') + '.'
      }) : null,
      data.recovered.length ? jsx('div', {
        className: 'olympus-recovery', role: 'status', style: text.primary,
        children: data.recovered.map(item => jsx('div', {
          children: item.label + ' · New run succeeded'
        }, item.key))
      }) : null,
      jsx(Section, {
        title: queue.length ? 'Needs you' : data.needs_you ? 'Nothing urgent' : 'Queue unavailable',
        count: queue.length,
        children: jsx('div', {
          children: queue.map(item => jsx(Finding, {
            ctx, item, tracked: fixKeys.has(item.key), onFixes: item.kind === 'finding' && !error ? setFixes : null
          }, item.key))
        })
      }),
      advice.length ? jsxs('section', {
        children: [
          jsx('h2', {
            style: { ...display, fontSize: 'var(--portal-type-display-lg-size, 1.875rem)' },
            children: jsxs('button', {
              type: 'button', className: 'olympus-advice-toggle', 'aria-expanded': showAdvice,
              onClick: () => setShowAdvice(!showAdvice),
              children: [
                'Advice',
                jsx('small', {
                  style: { marginLeft: 'auto', fontFamily: 'var(--portal-font-body, sans-serif)', fontWeight: 500, fontSize: 13, textAlign: 'right' },
                  children: advice.length === 1 ? advice[0].title : advice.length + ' recommendations'
                })
              ]
            })
          }),
          showAdvice ? jsx('div', {
            style: { marginTop: 16 },
            children: advice.map(item => jsx(Finding, { ctx, item, tracked: fixKeys.has(item.key), onFixes: error ? null : setFixes }, item.key || item.title))
          }) : null
        ]
      }) : null,
      jsxs('div', {
        style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 16 },
        children: [
          jsx(Fact, { label: 'Spend, last 24h', value: metrics.sessions_24h ? money(metrics.spend_24h_usd) + ' across ' + metrics.sessions_24h + ' sessions' : 'No sessions' }),
          jsx(Fact, { label: 'Session window', value: (metrics.window && metrics.window.label) || 'No sessions yet' })
        ]
      }),
      fixes.length ? jsx(Section, {
        title: 'Did your fixes work?',
        children: jsx('div', {
          style: { display: 'grid', gap: 6 },
          children: fixes.map(fix => jsxs('div', {
            style: { ...row, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
            children: [
              jsxs('div', {
                children: [
                  jsx('div', { style: { ...text.primary, fontSize: 13, fontWeight: 600 }, children: fix.title }),
                  jsx('div', { style: { ...text.tertiary, fontSize: 12 }, children: (fix.baseline == null ? '' : fix.baseline + ' → ' + fix.current + ' · ') + 'tracked ' + fix.days_tracked + ' days' })
                ]
              }),
              jsx(Badge, { variant: VERDICT_BADGE[fix.verdict] || 'muted', children: fix.verdict })
            ]
          }, fix.key))
        })
      }) : null,
      cron.jobs && cron.jobs.length ? jsx(Section, {
        title: 'Where spend goes',
        subtitle: 'Last ' + (data.cost_attribution.window_days || 7) + ' days: cron ' + money(cron.total_cost_usd) + ', background tasks ' + money(background.total_cost_usd) + '.',
        children: jsx('div', {
          style: { display: 'grid', gap: 4 },
          children: cron.jobs.slice(0, 5).map(job => jsxs('div', {
            style: { display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13, ...text.secondary },
            children: [
              jsx('span', { children: job.label + (job.schedule ? ' · ' + job.schedule : '') }),
              jsx('span', { children: job.fires + ' runs · ≈ ' + money(job.est_cost_usd) })
            ]
          }, job.job_ref))
        })
      }) : null,
      backlog.length ? jsx(Section, {
        title: 'Backlog triage',
        subtitle: 'Stuck Kanban tasks, grouped by who has to act.',
        children: jsx('div', {
          style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 },
          children: backlog.map(group => jsxs('div', {
            style: { ...row, display: 'grid', gap: 4 },
            children: [
              jsx('div', { style: { ...text.primary, fontWeight: 600, fontSize: 13 }, children: group.count + ' · ' + group.label }),
              jsx('div', { style: { ...text.tertiary, fontSize: 12 }, children: group.action })
            ]
          }, group.kind))
        })
      }) : null
    ]
  })
}

export default {
  id: 'olympus',
  name: 'Olympus',
  register(ctx) {
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path: ROUTE }, render: () => jsx(OlympusPage, { ctx }) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path: ROUTE, label: 'Olympus', codicon: 'pulse' } }
    ])
  }
}
