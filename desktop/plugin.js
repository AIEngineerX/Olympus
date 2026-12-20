// Olympus for Hermes Desktop: findings, fixes, spend and backlog as a native page.
//
// Loaded uncompiled by Hermes Desktop, so it uses jsx()/jsxs() instead of JSX
// and imports only @hermes/plugin-sdk, react and react/jsx-runtime. All data
// comes from Olympus' own backend through ctx.rest (the same
// plugin_api.py the web dashboard tab uses).
import * as sdk from '@hermes/plugin-sdk'
import { Badge, Button, ROUTES_AREA, SIDEBAR_NAV_AREA, host } from '@hermes/plugin-sdk'
import React, { useEffect, useRef, useState } from 'react'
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

// Hermes, owl, Corinthian helmet, trident, lyre, horse, amphora, thunderbolt.
// Both hosts load a single module. Use only the public ID, never a private role.
const EMBLEMS = [
  "M12 30Q20 9 38 13Q52 16 53 30L62 34L33 34L24 42L23 34L5 34ZM20 28L40 28L33 25L23 25ZM9 27L4 22L13 22L10 27ZM6 19L1 12L20 15L16 19ZM9 10L5 2L31 9L25 12ZM18 38L20 49L34 38L49 38L47 42L54 49L49 50L47 58L37 57L33 53L23 62L9 55L14 47L13 38ZM37 41L43 45L45 41Z",
  "M6 4L23 11L32 10L41 11L58 4L53 20Q59 34 46 44L43 53L32 61L21 53L18 44Q5 34 11 20ZM12 15L22 23L30 25L28 20ZM52 15L42 23L34 25L36 20ZM13 23C12 42 30 43 30 28Q20 28 13 23ZM51 23C52 42 34 43 34 28Q44 28 51 23ZM21 29A3 3 0 1 0 22 29ZM43 29A3 3 0 1 0 44 29ZM28 38L32 47L36 38L32 35ZM23 44L26 51L32 55L38 51L41 44L32 51Z",
  "M3 32C3 8 25 -2 46 6L58 16L45 22Q26 8 12 31L8 46L2 52L6 35ZM13 40Q13 22 28 20Q44 18 50 34L50 47L44 43L43 37Q34 32 27 35L32 40L40 41L43 61L25 51L22 38L20 49L11 54ZM33 24Q20 24 19 34L23 31Z",
  "M32 2L41 17L35 15L35 34Q46 34 47 23L42 25L52 8L61 23L55 21Q55 39 35 42L35 49L42 52L32 62L22 52L29 49L29 42Q9 39 9 21L3 23L12 8L22 25L17 23Q18 34 29 34L29 15L23 17Z",
  "M7 4Q23 8 20 20L44 20Q41 8 57 4L54 13Q49 17 53 27Q62 45 41 53L43 60L21 60L23 53Q2 45 11 27Q15 17 10 13ZM19 25Q11 40 23 43L23 25ZM27 25L27 44L30 44L30 25ZM34 25L34 44L37 44L37 25ZM41 25L41 43Q53 40 45 25ZM22 48L32 52L42 48Z",
  "M4 49L16 35L6 39L20 24L10 27Q17 13 34 12L43 3L44 14L53 13L49 20L60 36L56 43L49 43L43 36L32 34L39 30L30 29Q26 36 37 44L46 53L41 60L11 60L23 43ZM21 56Q25 52 26 43L31 50L38 56ZM40 22L44 26L47 21Z",
  "M21 4L43 4L40 10L24 10ZM23 13L41 13L42 19C54 8 65 27 48 39Q45 47 36 53L43 60L21 60L28 53Q19 47 16 39C-1 27 10 8 22 19ZM19 23Q8 17 15 31ZM45 23Q56 17 49 31ZM19 28L20 34L25 34L25 31L29 31L29 37L34 37L34 31L38 31L38 34L44 34L45 28L32 28L32 33L31 33L31 28ZM24 41L32 49L40 41Z",
  "M35 2L20 33L30 31L24 61L48 25L36 27L46 2ZM3 11L24 18L21 25Q8 22 3 11ZM7 24L19 29L16 36Q10 33 7 24ZM13 38L25 37L23 45ZM49 17L62 9L58 20L47 22ZM52 26L60 22Q57 33 44 37ZM42 41L53 37Q48 46 35 51Z"
];

function emblemPath(id, slot) {
  if (Number.isInteger(slot)) return EMBLEMS[slot % EMBLEMS.length];
  if (id === "profile:default") return EMBLEMS[0];
  const numbered = /^profile:profile_(\d+)$/.exec(id);
  let hash = 2166136261;
  for (const ch of String(id)) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  const index = numbered ? Number(numbered[1]) - 1 : hash >>> 6;
  return EMBLEMS[1 + index % (EMBLEMS.length - 1)];
}

const Appearance = React.createContext(null)
const orbColors = ['blue', 'violet', 'pink', 'red', 'orange', 'yellow', 'green', 'cyan']

function Emblem({ agent, size = 36 }) {
  const { visible, portraits } = React.useContext(Appearance)
  if (visible && portraits && MYTHS.includes(agent.portrait_choice)) {
    return jsx(Cameo, { name: agent.portrait_choice, art: portraits, size })
  }
  return jsx(NativeAvatar, { id: agent.id, slot: agent.emblem, size })
}

function NativeAvatar({ id, slot, size }) {
  const appearance = React.useContext(Appearance)
  if ('AgentOrb' in sdk) {
    const index = slot ?? 0
    // All four overrides matter. A hidden label must never resolve a stored photo.
    const identity = appearance.visible && id.startsWith('profile:')
      ? { profile: id.slice(8) }
      : { index, color: orbColors[index % orbColors.length], image: null, inverted: false }
    return jsx(sdk.AgentOrb, { size, connectionId: appearance.connectionId, ...identity })
  }
  // Classic SDKs have no AgentOrb.
  return jsx('svg', {
    viewBox: '0 0 64 64', width: size, height: size, fill: 'currentColor', 'aria-hidden': true,
    style: { flexShrink: 0, ...text.primary },
    children: jsx('path', { d: emblemPath(id, slot), fillRule: 'evenodd' })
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

function KanbanButton({ ctx }) {
  if (typeof host.navigate !== 'function') return jsx('span', { style: text.secondary, children: 'Open Kanban from the sidebar.' })
  function openBoard() {
    const connection = host.state.connectionId.get()
    host.navigate('/kanban')
    // Desktop redirects unregistered routes to Chat. The SDK exposes no plugin enablement query.
    ctx.setTimeout(() => {
      if (window.location.hash !== '#/' || connection !== host.state.connectionId.get()) return
      host.notify({
        kind: 'warning', message: 'Kanban did not open. Check that the Desktop plugin is enabled.',
        action: { label: 'Check plugin', onClick: () => host.navigate('/capabilities?tab=plugins&plugin=kanban') }
      })
    }, 350)
  }
  return jsx(Button, { variant: 'outline', size: 'sm', onClick: openBoard, children: 'Open Kanban' })
}

function elapsed(since) {
  const minutes = Math.floor((Date.now() - Date.parse(since)) / 60000)
  if (!(minutes >= 0)) return null
  if (minutes < 60) return minutes ? minutes + 'm' : '<1m'
  return minutes < 1440 ? Math.floor(minutes / 60) + 'h' : Math.floor(minutes / 1440) + 'd'
}

function currentWork(agent) {
  const age = elapsed(agent.current?.since)
  return agent.current?.label ? agent.current.label + (age ? ' · ' + age : '') : agent.status_reason || agent.role
}

function Finding({ ctx, item, tracked, onFixes }) {
  const className = Date.now() - item.arrived < 500 ? 'olympus-new' : ''
  const age = elapsed(item.since)
  const context = [item.board && 'Board · ' + item.board, age && age + ' ago'].filter(Boolean).join(' · ')
  const action = VIEW_ACTIONS[item.link || item.recommended_view]
  const sessions = (item.targets || []).filter(target => target.kind === 'session' && target.ref)
  if (item.failure_label && item.link === '/cron') {
    return jsxs('article', {
      className,
      style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 16, padding: '14px 0 24px', borderBottom: row.borderTop },
      children: [
        jsxs('div', {
          style: { flex: '1 1 23rem', minWidth: 0, display: 'grid', gap: 4 },
          children: [
            jsx('span', { style: { color: 'var(--portal-status-error-ink, var(--ui-text-primary))', fontWeight: 600 }, children: [item.failure_label, context].filter(Boolean).join(' · ') }),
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
    className,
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
      context ? jsx('div', { style: { ...text.secondary, fontSize: 13 }, children: context }) : null,
      item.evidence ? jsx('div', { style: { ...text.tertiary, fontSize: 12 }, children: item.evidence }) : null,
      jsxs('div', {
        style: { display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 },
        children: [
          (item.link || item.recommended_view) === '/kanban' ? jsx(KanbanButton, { ctx }) : null,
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

const el = React.createElement

// Keep the two standalone host entries aligned. Days are UTC ledger dates.
const RUN = { claimed: "Claimed", running: "Running", completed: "Completed", failed: "Run failed",
  cancelled: "Cancelled", missed: "Missed slot(s)", unknown: "Run unknown" };
const SEND = { delivered: "Delivered", failed: "Delivery failed", queued: "Delivery queued",
  not_configured: "No destination", suppressed: "No send", suppressed_acked: "Notice withheld", unknown: "Delivery unknown" };

function outcome(attempt) {
  const { run, delivery } = attempt;
  if (run === "failed") return ["×", "Run failed", "error"];
  if (run === "missed") return ["△", "Missed", "error"];
  if (run === "cancelled") return ["⊘", "Cancelled", ""];
  if (run === "claimed" || run === "running") return ["◷", RUN[run], ""];
  if (delivery === "failed" || delivery === "not_configured") return ["!", SEND[delivery], "error"];
  if (run === "unknown" || delivery === "unknown") return ["?", "Unknown", ""];
  if (delivery === "queued") return ["◷", "Delivery queued", ""];
  if (delivery === "delivered") return ["✓", "Delivered", "success"];
  return ["○", SEND[delivery], ""];
}

const DAY_MARKS = {
  "✓": "M20 12a8 8 0 1 1-4-7M8 11l4 4 9-10",
  "×": "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9l6 6m0-6-6 6",
  "!": "M12 2 22 12 12 22 2 12ZM12 8v5m0 3v.1",
  "△": "M12 3 22 20H2ZM12 9v4m0 3v.1",
  "◷": "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2",
  "○": "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 12h6",
  "⊘": "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M6 18 18 6",
  "?": "M9 9c0-5 7-4 6 0-.3 2-3 2-3 5m0 3v.1",
  "–": "M9 12h6"
};

function DayMark({ mark, tone }) {
  return el("svg", { width: 20, height: 20, viewBox: "0 0 24 24", "aria-hidden": true, fill: "none",
    className: tone ? "olympus-week-" + tone : undefined, stroke: "currentColor", strokeWidth: 2,
    strokeLinecap: "round", strokeLinejoin: "round" }, el("path", { d: DAY_MARKS[mark] }));
}

function RoutineHistory({ history, agents }) {
  const [selected, select] = useState(null);
  if (!history) return el("p", { role: "status" }, "Routine history is unavailable on this backend.");
  const { days, rows, unreadable, omitted } = history;
  const date = (day) => new Date(day).toLocaleDateString("en", { weekday: "short", timeZone: "UTC" });
  return el("section", { className: "olympus-week", "aria-label": "Routine history" },
    el("h2", null, "Routine history"),
    el("p", null, days[0] + " – " + days[6] + " · UTC · Select a day to inspect attempts. Days with failures stay marked after a retry."),
    unreadable.length ? el("p", { role: "status" }, "Could not read routines for " + unreadable.join(", ")) : null,
    omitted ? el("p", null, omitted + " more routines outside this preview. Check Hermes for the full list.") : null,
    !rows.length ? el("p", null, unreadable.length ? "No scheduled routines found in the profiles checked." : "No scheduled routines found.") : null,
    rows.length ? el("div", { className: "olympus-week-row olympus-week-head", "aria-hidden": true },
      el("span", null, "Routine and agent"),
      el("div", { className: "olympus-week-days" }, days.map((day) =>
        el("span", { key: day }, date(day) + " " + day.slice(-2))))) : null,
    rows.map((job) => {
      const agent = agents.find((a) => a.id === job.agent);
      const name = (agent ? agent.label + " · " : "") + job.label;
      const active = selected?.id === job.id && days.includes(selected.day) ? selected.day : null;
      const attempts = active ? job.attempts.filter((a) => a.at.startsWith(active)) : [];
      const unavailable = job.coverage === "unavailable";
      return el("div", { key: job.id, className: "olympus-week-row" },
        el("div", { className: "olympus-week-label" },
          agent ? el(Emblem, { agent }) : null,
          el("div", null, el("strong", null, job.label), el("small", null, agent?.label),
            job.coverage === "limited" ? el("small", null, "Partial history") : null)),
        unavailable ? el("p", null, "History unavailable") :
          el("div", { className: "olympus-week-days" }, days.map((day) => {
            const list = job.attempts.filter((a) => a.at.startsWith(day));
            const worst = list.find((a) => outcome(a)[2] === "error") || list[0];
            const [mark, label, tone] = worst ? outcome(worst) : ["–", "No record", ""];
            const title = name + " · " + day + " UTC · " + label + (list.length > 1 ? " · " + list.length + " attempts" : "");
            return el("button", { key: day, type: "button", "aria-label": title, title, "aria-expanded": active === day,
              onClick: () => select(active === day ? null : { id: job.id, day }) },
              el("small", null, day.slice(-2)), el(DayMark, { mark, tone }));
          })),
        active && !unavailable ? el("div", { key: active, className: "olympus-attempts", role: "region", "aria-label": name + " " + active },
          el("strong", null, name + " · " + active + " UTC"),
          attempts.length ? el("div", { className: "olympus-attempt-head", "aria-hidden": true },
            el("small", null, "Recorded"), el("small", null, "Execution"), el("small", null, "Delivery or schedule")) : null,
          attempts.length ? attempts.map((a, i) => el("div", { key: i, className: "olympus-attempt" },
            el("time", { dateTime: a.at }, a.at.slice(11, 19)),
            el("span", { className: ["failed", "missed"].includes(a.run) ? "olympus-week-error" : "" }, RUN[a.run]),
            el("span", { className: a.delivery === "failed" ? "olympus-week-error" : "" }, a.run === "missed" ? (a.first_due ? "First due " + a.first_due.slice(0, 16).replace("T", " ") + " UTC" : "One or more slots") : SEND[a.delivery])
          )) : el("p", null, "No record for this day. This does not establish a missed run."),
          attempts.some((a) => a.run === "completed" && ["failed", "queued", "unknown"].includes(a.delivery))
            ? el("p", null, "Check the destination and later attempts before resending.") : null
        ) : null
      );
    }),
    rows.length ? el("div", { className: "olympus-week-key" },
      Object.keys(DAY_MARKS).map((mark, i) => el("span", { key: mark },
        el(DayMark, { mark, tone: i === 0 ? "success" : i < 4 ? "error" : "" }),
        ["Delivered", "Run failed", "Delivery issue", "Missed", "In progress", "No send", "Cancelled", "Unknown", "No record"][i]))) : null
  );
}

function AgentList({ agents, pins, setPins, stale }) {
  const pinned = (agent) => pins.includes(agent.pin_key)
  const sorted = agents.slice().sort((a, b) => Number(pinned(b)) - Number(pinned(a)))
  return jsx(Section, {
    title: 'Agents', count: agents.length,
    children: jsx('div', { children: sorted.map(agent => jsxs('div', {
      className: 'olympus-agent-line',
      children: [
        jsx(Emblem, { agent }),
        jsxs('div', { children: [
          jsx('strong', { children: agent.label }),
          jsx('div', { style: text.secondary, children: currentWork(agent) })
        ] }),
        jsx('span', { className: !stale && agent.status === 'working' ? 'olympus-working' : undefined,
          style: { fontWeight: 600, color: ['failed', 'stalled'].includes(agent.status)
          ? 'var(--portal-status-error-ink, var(--ui-text-primary))' : 'inherit' }, children: agent.status_label }),
        agent.pin_key ? jsx('button', {
          type: 'button', 'aria-pressed': pinned(agent), title: 'Keep at the top while this page is open',
          'aria-label': (pinned(agent) ? 'Unpin ' : 'Pin ') + agent.label,
          onClick: () => setPins(prev => prev.includes(agent.pin_key)
            ? prev.filter(key => key !== agent.pin_key) : [...prev, agent.pin_key]),
          children: pinned(agent) ? 'Unpin' : 'Pin'
        }) : null
      ]
    }, agent.id)) })
  })
}

function PartyMeter({ label, value, total, color, unit }) {
  const defined = total > 0 && value != null
  return jsxs('div', { className: 'oly-meter', children: [
    jsxs('div', { children: [
      jsx('span', { children: label }),
      jsx('strong', { children: defined ? value + ' / ' + total + ' ' + unit :
        value == null ? 'Unavailable' : total === 0 ? 'No finished runs' : value + ' used · limit unknown' })
    ] }),
    defined ? jsx('div', { className: 'oly-track', 'aria-hidden': true, style: { '--ink': color },
      children: Array.from({ length: total <= 12 ? total : 1 }, (_, i) => jsx('span', {
        children: jsx('i', { style: { width: (total <= 12 ? Number(i < value) : Math.min(1, value / total)) * 100 + '%' } })
      }, i)) }) : null
  ] })
}

const MYTHS = ['hermes', 'apollo', 'athena', 'atlas', 'clio', 'iris']

function Cameo({ name, art, size }) {
  const slot = MYTHS.indexOf(name)
  return jsx('span', { className: 'oly-portrait', 'aria-hidden': true, 'data-myth': name, style: {
    width: size, backgroundImage: art,
    backgroundPosition: slot % 3 * 50 + '% ' + (slot < 3 ? 0 : 100) + '%'
  } })
}

function Portrait({ agent }) {
  const { visible, portraits } = React.useContext(Appearance)
  const name = visible ? agent.portrait : MYTHS[(agent.emblem || 0) % MYTHS.length]
  return portraits && MYTHS.includes(name)
    ? jsx(Cameo, { name, art: portraits })
    : jsx(NativeAvatar, { id: agent.id, slot: agent.emblem, size: 96 })
}

function PortraitPicker({ agent, ctx, refresh, disabled }) {
  const { visible, portraits } = React.useContext(Appearance)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const trigger = useRef(null)
  useEffect(() => {
    if (open) trigger.current?.closest('.oly-person')?.scrollIntoView({ block: 'nearest' })
  }, [open])
  if (!visible || !agent.portrait_choice || !portraits) return null
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  async function choose(choice) {
    if (choice === agent.portrait_choice) return close()
    setSaving(true)
    setError(false)
    try {
      const query = new URLSearchParams({ pin: agent.pin_key, choice, expected: agent.portrait_choice })
      const result = await ctx.rest('/portrait?' + query, { method: 'POST' })
      if (result.saved) close()
      else setError(true)
      refresh()
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }
  const option = (choice, label, picture) => jsxs('button', {
    type: 'button', 'aria-pressed': agent.portrait_choice === choice, disabled: saving || disabled,
    onClick: () => choose(choice), children: [picture, label]
  }, choice)
  return jsxs('div', { className: 'oly-customize', onKeyDown: event => {
    if (open && event.key === 'Escape') { event.stopPropagation(); close() }
  }, children: [
    jsx('button', { type: 'button', ref: trigger, 'aria-expanded': open, onClick: () => setOpen(!open),
      children: open ? 'Close portraits' : 'Change portrait' }),
    open ? jsxs('div', { className: 'oly-choices', role: 'group', 'aria-label': 'Portrait for ' + agent.label, children: [
      jsx('p', { children: 'Automatic keeps your Hermes avatar in lists. Choose Hermes avatar to use it here too.' }),
      jsx('div', { className: 'oly-myths', children: MYTHS.map(name => option(name, name[0].toUpperCase() + name.slice(1),
        jsx(Cameo, { name, art: portraits, size: 44 }))) }),
      jsxs('div', { className: 'oly-defaults', children: [
        option('auto', 'Automatic', MYTHS.includes(agent.automatic_portrait) ? jsx(Cameo, { name: agent.automatic_portrait, art: portraits, size: 26 }) : null),
        option('native', 'Hermes avatar', jsx(NativeAvatar, { id: agent.id, slot: agent.emblem, size: 26 }))
      ] }),
      error ? jsx('p', { role: 'alert', children: 'Could not confirm the portrait. Refresh and check the agent.' }) : null
    ] }) : null
  ] })
}

function Handoff({ tasks, selected, choose, candidates, scope, board, constraint, agent }) {
  const task = tasks.find(t => t.ref === selected)
  if (!task) return jsx('p', { role: 'status', children: 'The task changed or left this queue. Return to agent details to check again.' })
  const count = task.skills.length
  const missing = a => {
    const found = task.matches[a.id] || []
    return task.skills.filter((_, i) => !found.includes(i))
  }
  const rows = candidates.map(a => {
    const used = board.loads[a.id]?.running
    const limit = board.profile_limit
    return { a, used, limit, full: limit > 0 && used >= limit, gaps: missing(a) }
  }).sort((a, b) => a.gaps.length - b.gaps.length || a.full - b.full || a.used - b.used)
  const fit = rows.find(({ a, gaps, limit, used }) =>
    !board.loads[a.id]?.uncertain && !gaps.length && limit && used < limit && ['working', 'idle'].includes(a.status))
  const named = !!task.skills[0]
  const label = (t, i) => t.title || 'Ready task ' + (i + 1)
  return jsxs('div', { className: 'oly-comparison', children: [
    tasks.length > 1 ? jsx('select', { 'aria-label': 'Ready task', value: task.ref,
      onChange: e => choose(e.target.value), children: tasks.map((t, i) =>
        jsx('option', { value: t.ref, children: label(t, i) }, t.ref)) }) :
      jsx('h4', { children: label(task, 0) }),
    jsx('p', { children: named ? 'Required · ' + task.skills.join(', ') : count + ' required · skill names hidden' }),
    jsx('p', { children: agent.label + ' · ' + (count - missing(agent).length) + ' / ' + count + ' local skills' }),
    jsx('h4', { children: scope }),
    constraint ? jsx('strong', { className: 'oly-limit', children: constraint }) :
      fit ? jsx('p', { children: fit.a.label + ' has all listed skill folders and a free profile slot.' }) :
      rows.length ? jsx('p', { children: 'No clear match. Check the skills and limits below.' }) : null,
    rows.map(({ a, used, limit, full, gaps }) =>
      jsxs('div', { className: 'oly-match', children: [
        jsx(Emblem, { agent: a, size: 36 }),
        jsxs('div', { children: [
          jsx('strong', { children: a.label }),
          jsx('p', { children: board.loads[a.id]?.uncertain ? 'Check expired claim' : full ? 'At profile limit' : used == null ? 'Load unknown' :
            limit ? used + ' / ' + limit + ' slots used' : used + ' running · limit unknown' })
        ] }),
        jsxs('div', { children: [
          jsx('strong', { className: gaps.length || full ? 'oly-limit' : '',
            children: (count - gaps.length) + ' / ' + count + ' local skills' }),
          jsx('p', { children: gaps.length && named ? 'Unconfirmed · ' + gaps.join(', ') : a.status_label })
        ] })
      ] }, a.pin_key)),
    !rows.length ? jsx('p', { children: 'No other profiles to compare.' }) : null,
    jsx('p', { children: 'Preview only. Matches use local folder names. Verify access and dependencies in Hermes before assigning.' })
  ] })
}

function Pantheon({ ctx, agents, board, party, setParty, stale, loading, refresh }) {
  const [preview, setPreview] = useState(null)
  const [selection, select] = useState(null)
  const details = useRef(null)
  const member = a => party.includes(a.pin_key)
  const roster = agents.filter(a => a.pin_key).sort((a, b) => a.label.localeCompare(b.label))
  const team = roster.filter(member)
  const bench = roster.filter(a => !member(a))
  const selected = roster.find(a => a.pin_key === selection)
  const agent = selected || team[0] || bench[0]
  if (!agent) return jsx('p', { children: 'No agents with stable session identities.' })
  const load = a => board?.loads?.[a.id]
  const atLimit = a => board?.profile_limit > 0 && load(a)?.running >= board.profile_limit
  const usage = load(agent)
  const runs = agent.runs_7d
  const fullHost = board?.host_limit > 0 && board.host_running >= board.host_limit
  const fullBoard = board?.board_limit != null && board.running >= board.board_limit
  const room = board?.host_limit && board.host_running != null && board.board_limit != null
    ? Math.min(board.host_limit - board.host_running, board.board_limit - board.running) : null
  const guidance = stale ? 'Refresh to check current limits.' :
    !usage ? 'Current board unavailable. Check the board in Hermes.' :
    fullHost ? 'Host limit reached across boards. Moving work within this host won’t free a slot.' :
    fullBoard ? board.board_limit === 0 ? 'Board dispatch is paused in configuration.' :
      'Board limit reached. Switching agents on this board won’t free a slot.' :
    atLimit(agent) ? 'This agent is at its profile limit.' :
    usage.blocked ? 'Review blocked work in Kanban before assigning more.' :
    usage.ready ? 'Ready work is queued. Check dispatch and dependencies in Kanban.' :
    'Check task requirements and provider limits in Hermes before assigning work.'

  const tasks = board?.handoffs?.filter(t => t.source === agent.id) || []
  const peers = team.filter(a => a !== agent)
  function review(ref) {
    select(agent.pin_key)
    setPreview(ref)
    requestAnimationFrame(() => {
      const panel = details.current
      if (!panel) return
      panel.querySelector('select,button')?.focus({ preventScroll: true })
      panel.scrollIntoView({ block: 'nearest' })
    })
  }

  function group(title, list) {
    return jsxs('section', { children: [
      jsxs('h3', { children: [title, jsx('small', { children: list.length })] }),
      !list.length && title === 'Party' ? jsx('p', { children: 'Add agents to compare them for this session.' }) : null,
      list.map(a => {
        const n = load(a)
        return jsxs('button', { type: 'button', className: 'oly-member', 'aria-pressed': a === agent && (!preview || !!selected),
          onClick: () => {
            setPreview(null)
            select(a.pin_key)
            if (details.current.getBoundingClientRect().top < 0) {
              details.current.focus({ preventScroll: true })
              details.current.scrollIntoView({ block: 'start' })
            }
          }, children: [
            jsx(Emblem, { agent: a, size: 42 }),
            jsxs('span', { children: [
              jsx('strong', { children: a.label }),
              jsx('small', { children: n ? n.running + ' running · ' + n.ready + ' ready' : 'Board unavailable' })
            ] }),
            jsx('span', { className: atLimit(a) ? 'oly-limit' : '',
              children: atLimit(a) && ['working','idle'].includes(a.status) ? 'At limit' : a.status_label })
          ] }, a.pin_key)
      })
    ] })
  }

  return jsxs('section', { className: 'oly-party', children: [
    jsxs('div', { className: 'oly-party-head', children: [
      jsx('h2', { style: display, children: 'Pantheon' }),
      jsx('span', { children: board?.available
        ? board.board + ' board · ' + board.running + (board.board_limit != null ? ' / ' + board.board_limit : '') + ' running'
        : 'Board unavailable' }),
      board?.host_running != null && board.host_limit ? jsx('span', { children: 'Host · ' + board.host_running + ' / ' + board.host_limit + ' running' }) : null
    ] }),
    jsxs('div', { className: 'oly-party-body', children: [
      jsxs('div', { className: 'oly-roster', children: [
        group('Party', team), bench.length ? group('Reserves', bench) : null
      ] }),
      jsxs('section', { className: 'oly-focus', ref: details, tabIndex: -1, 'aria-label': 'Agent details', children: [
        jsxs('div', { className: 'oly-person', children: [
          preview && !selected ? jsx('p', { role: 'status',
            children: 'The original agent is no longer available. Select an agent to start a new preview.'
          }) : jsxs('div', { className: 'oly-identity', children: [
            jsx(Portrait, { agent }),
            jsxs('div', { children: [
              preview ? jsx('strong', { children: 'Handoff from' }) : null,
              jsx('h3', { style: display, children: agent.label }),
              agent.role ? jsx('p', { children: agent.role }) : null,
              jsx('strong', { children: agent.status_label }),
              !preview && agent.current?.label ? jsx('p', { className: 'oly-now', children: currentWork(agent) }) : null
            ] })
          ] }, agent.pin_key),
          !preview ? jsx(PortraitPicker, { agent, ctx, refresh, disabled: stale || loading }, 'portrait:' + agent.pin_key) : null,
        ] }),
        preview && !selected ? null : preview ? jsxs(React.Fragment, { children: [
          stale ? jsx('p', { role: 'alert', children: guidance }) : jsx(Handoff, {
            tasks, selected: preview, choose: setPreview, agent, board,
            candidates: peers.length ? peers : bench.filter(a => a !== agent),
            scope: peers.length ? 'Compare party members' : 'Compare reserves',
            constraint: fullHost || fullBoard ? guidance : room == null ? 'Shared limits unconfirmed.' : null
          }),
          jsxs('div', { className: 'oly-party-action', children: [
            jsx(Button, { variant: 'outline', onClick: () => review(null), children: 'Back to agent' }),
            jsx(KanbanButton, { ctx })
          ] })
        ] }) : jsxs(React.Fragment, { children: [
          jsx(PartyMeter, { label: 'Runs · 7 days', value: runs?.succeeded, total: runs?.finished, unit: 'succeeded', color: 'var(--oly-jade)' }),
          jsx(PartyMeter, { label: 'Profile slots', value: usage?.running, total: board?.profile_limit, unit: 'used', color: 'var(--oly-azure)' }),
          usage ? jsx('p', { children: usage.ready + ' ready · ' + usage.blocked + ' blocked on this board' }) : null,
          jsx('div', { className: 'oly-guidance', children: guidance }),
          !stale && room > 0 ? jsx('p', { children: room === 1
            ? 'Up to 1 shared slot is available.'
            : 'Up to ' + room + ' shared slots are available.' }) : null,
          agent.status_reason ? jsx('p', { children: agent.status_reason }) : null,
          jsxs('div', { className: 'oly-party-action', children: [
            tasks.length && !stale ? jsx(Button, { onClick: () => review(tasks[0].ref), children: 'Preview handoff' }) : null,
            jsx(Button, { variant: member(agent) || tasks.length ? 'outline' : 'default', onClick: () => {
              select(agent.pin_key)
              setParty(prev => prev.includes(agent.pin_key) ? prev.filter(id => id !== agent.pin_key) : [...prev, agent.pin_key])
            }, children: member(agent) ? 'Move to reserves' : 'Add to party' }),
            jsx('small', { children: usage?.ready && !stale
              ? tasks.length ? 'Compare skills for ' + tasks.length + ' of ' + usage.ready + ' ready tasks. No work moves.'
                : 'No ready tasks with comparable skills. Check requirements in Kanban.'
              : 'Party changes last for this session only.' })
          ] })
        ] })
      ] })
    ] })
  ] })
}

function ConnectedPage({ ctx }) {
  const connection = host.state.connectionId
  const gateway = host.state.gatewayProfile
  const connectionId = React.useSyncExternalStore(connection.subscribe, connection.get)
  const profile = React.useSyncExternalStore(gateway.subscribe, gateway.get)
  return jsx(OlympusPage, { ctx, connectionId }, JSON.stringify([connectionId, profile]))
}

function OlympusPage({ ctx, connectionId }) {
  const [art, setArt] = useState(null)
  useEffect(() => {
    if (!('AgentOrb' in sdk)) return
    ctx.rest('/artwork').then(({ webp }) => {
      if (typeof webp === 'string' && /^[A-Za-z0-9+/]+=*$/.test(webp)) setArt('url(data:image/webp;base64,' + webp + ')')
    }).catch(() => setArt(null)) // Older gateways lack the decorative asset.
  }, [ctx])

  const [portraits, setPortraits] = useState(null)
  useEffect(() => {
    ctx.rest('/pantheon-art').then(({ webp }) => {
      if (typeof webp === 'string' && /^[A-Za-z0-9+/]+=*$/.test(webp)) setPortraits('url(data:image/webp;base64,' + webp + ')')
    }).catch(() => setPortraits(null))
  }, [ctx])
  const [view, setView] = useState('Agents')
  const [party, setParty] = useState([])
  const [pins, setPins] = useState([])
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showAdvice, setShowAdvice] = useState(false)
  const inFlight = useRef(false)
  const previous = useRef([])
  const incidentKeys = useRef(null)

  const load = () => {
    if (inFlight.current) return
    inFlight.current = true
    setLoading(true)
    const started = Date.now()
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
        const prior = incidentKeys.current
        const items = next.needs_you || []
        incidentKeys.current = new Set(items.map(item => item.key))
        setData({ ...next, recovered, reveal: !prior && Date.now() - started >= 180,
          needs_you: next.needs_you?.map(item => prior && !prior.has(item.key) ? { ...item, arrived: Date.now() } : item) })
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
        : jsxs('div', { role: 'status', style: { display: 'flex', alignItems: 'center', gap: 10 }, children: [
          jsx('style', { children: `
            .olympus-reading { display: none }
            @media (prefers-reduced-motion: no-preference) {
              .olympus-reading { display: grid; animation: olympus-loading 120ms 180ms backwards }
              @keyframes olympus-loading { from { opacity: 0 } }
            }
          ` }),
          'Loader' in sdk ? jsx('span', { className: 'olympus-reading', 'aria-hidden': true, children:
            jsx(sdk.Loader, { type: 'rose-curve', pathSteps: 220, strokeScale: 0.72, className: 'size-10 text-primary/70' })
          }) : null,
          ' Reading local Hermes state…'
        ] })
    })
  }

  const tuning = data.tuning || {}
  const hq = tuning.agent_hq || {}
  const metrics = hq.metrics || {}
  const findings = hq.recommendations || []
  const adviceKeys = new Set(findings.filter(item => item.severity !== 'critical').map(item => item.key))
  const queue = (data.needs_you || []).filter(item => item.kind !== 'finding' || !adviceKeys.has(item.key))
  const health = data.health || {}
  const queued = new Set(queue.map(item => item.key))
  const advice = []
  for (const item of findings) {
    if (queued.has(item.key) || item.severity === 'ok') continue
    // Entity findings such as failed worker runs can lack a matching task in the queue.
    if (item.severity === 'critical') queue.push({ ...item, kind: 'finding' })
    else advice.push(item)
  }
  const summary = view === 'Pantheon' ? 'Compare your party’s workload and skills before a handoff.'
    : view === 'Agents' && queue.length ? queue.length + (queue.length === 1 ? ' item needs your attention' : ' items need your attention')
    : health.failed_cron_count && health.cron_count
      ? health.cron_count + (health.cron_count === 1 ? ' routine' : ' routines') + ' · ' + health.failed_cron_count + (health.failed_cron_count === 1 ? ' needs attention' : ' need attention')
      : health.summary
  const fixes = data.fixes || []
  const fixKeys = new Set(fixes.map(fix => fix.key))
  const setFixes = next => setData(prev => ({ ...prev, fixes: next }))
  const cron = (data.cost_attribution && data.cost_attribution.cron) || {}
  const background = (data.cost_attribution && data.cost_attribution.background) || {}
  const backlog = (data.backlog && data.backlog.groups) || []

  const visible = data.evidence_sources?.summary?.privacy === 'local labels visible'
  return jsxs('div', {
    style: {
      height: '100%', containerType: 'inline-size', boxSizing: 'border-box', overflowY: 'auto', padding: '52px clamp(16px, 3vw, 36px) 32px',
      display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, alignContent: 'start', maxWidth: 1080, margin: '0 auto',
      fontFamily: 'var(--portal-font-body, inherit)', fontSize: 'var(--portal-type-body-size, 0.875rem)',
      lineHeight: 1.45, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere'
    },
    children: [
      jsx('style', { children: `
        .oly-party {
          --line: var(--ui-stroke-secondary);
          --dim: var(--ui-text-secondary);
          --oly-jade: oklch(from var(--ui-text-primary) clamp(.49,l,.78) .115 161);
          --oly-azure: oklch(from var(--ui-text-primary) clamp(.51,l,.76) .145 255);
          color: var(--ui-text-primary); container-type: inline-size;
        }
        .oly-party h2 { font-size: var(--portal-type-display-lg-size, 1.875rem); }
        .oly-party-head span:first-of-type { margin-left: auto; }
        .oly-party p { margin: 0; color: var(--dim); }
        .oly-party small { color: var(--dim); font-size: .8125rem; font-weight: 400; }
        .oly-party-head, .oly-party-action, .oly-identity { display: flex; align-items: center; gap: 12px 22px; }
        .oly-party-head { flex-wrap: wrap; padding-bottom: 16px; border-bottom: 1px solid var(--line); }
        .oly-party-head span { font-size: .8125rem; color: var(--dim); }
        .oly-party-body { display: grid; grid-template-columns: 40% minmax(0,1fr); padding-top: 22px; }
        .oly-roster { padding-right: 26px; border-right: 1px solid var(--line); }
        .oly-roster h3 { font-size: 1rem; font-weight: 600; margin: 0 0 10px; }
        .oly-roster h3 small { margin-left: 9px; }
        .oly-roster section + section { margin-top: 22px; }
        .oly-member {
          text-align: left; border: 0; border-top: 1px solid var(--line); padding: 12px;
          width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto;
          gap: 12px; align-items: center; cursor: pointer; font: inherit; color: inherit; background: transparent;
        }
        .oly-member small { display: block; }
        .oly-member > span:last-child { font-size: .8125rem; max-width: 8em; }
        .oly-member:hover { background: color-mix(in srgb,currentColor 4%, transparent); }
        .oly-member[aria-pressed=true] { background: color-mix(in srgb,currentColor 7%,transparent); border-left: 2px solid currentColor; padding-left: 10px; }
        .oly-member:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
        .oly-limit { color: color-mix(in srgb, var(--portal-status-attention, currentColor) 65%, var(--ui-text-primary)); font-weight: 600; }
        .oly-focus { padding: 0 4px 0 clamp(22px,4cqw,44px); }
        .oly-person { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: 12px; margin-bottom: 20px; }
        .oly-identity { gap: 20px; padding: 5px; min-width: 0; }
        .oly-customize { display: contents; }
        .oly-identity h3 { font-size: clamp(2rem,4cqw,2.75rem); }
        .oly-identity p { margin: 4px 0; }
        .oly-identity .oly-now { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
        .oly-portrait {
          display: inline-block; flex: none; width: clamp(140px,17cqw,190px); aspect-ratio: 1;
          border-radius: 50%; background-size: 300% 200%; background-repeat: no-repeat;
          background-color: oklch(from currentColor .943 .024 80); background-blend-mode: multiply;
          outline: 1px solid oklch(from currentColor clamp(.51,l,.8) .103 80); outline-offset: 3px;
        }
        .oly-customize button { font: inherit; color: inherit; background: none; cursor: pointer; border: 0; }
        .oly-customize > button { font-size: .875rem; padding: 6px 0; text-decoration: underline; text-underline-offset: 4px; }
        .oly-customize button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
        .oly-choices { grid-column: 1 / -1; padding: 14px 0; border-block: 1px solid var(--line); font-size: .875rem; }
        .oly-myths { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); margin: 12px 0; gap: 4px; }
        .oly-choices button { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 8px 4px; min-height: 44px; }
        .oly-myths button { flex-direction: column; font-size: .8125rem; }
        .oly-choices button:hover { background: color-mix(in srgb,currentColor 5%,transparent); }
        .oly-choices button[aria-pressed=true] { box-shadow: inset 0 -2px currentColor; background: color-mix(in srgb,currentColor 9%,transparent); }
        .oly-choices button:disabled { opacity: .6; }
        .oly-defaults { display: flex; flex-wrap: wrap; gap: 16px; }
        @container (max-width: 880px) {
          .oly-person { grid-template-columns: minmax(0,1fr); gap: 6px; }
          .oly-customize > button { justify-self: start; }
          .oly-myths { grid-template-columns: repeat(3,minmax(0,1fr)); }
          .oly-customize > button { min-height: 44px; }
        }
        .oly-focus, .oly-member, .oly-identity > div { min-width: 0; overflow-wrap: anywhere; }
        .oly-comparison { display: grid; grid-template-columns: minmax(0,1fr); gap: 6px; }
        .oly-comparison select {
          padding: 8px; font: inherit; font-weight: 600; min-height: 42px;
          color: inherit; background: transparent; border: 1px solid var(--line);
        }
        .oly-comparison option { color: CanvasText; background: Canvas; }
        .oly-comparison h4 { font-size: 1rem; font-weight: 600; margin: 0; }
        .oly-comparison h4:not(:first-child) { margin-top: 12px; }
        .oly-match {
          display: grid; align-items: center; grid-template-columns: auto minmax(0,1fr) minmax(0,1.25fr);
          gap: 12px; padding: 10px 0; border-top: 1px solid var(--line);
        }
        .oly-match > div:last-child { text-align: right; }
        .oly-match p { font-size: .8125rem; }
        .oly-party-action small { flex-basis: 100%; }
        .oly-party-action button:focus-visible, .oly-comparison select:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
        .oly-meter { margin-bottom: 15px; }
        .oly-meter > div { display: flex; justify-content: space-between; gap: 10px; }
        .oly-meter .oly-track { height: 8px; margin-top: 8px; gap: 4px; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; }
        .oly-track span { background: color-mix(in srgb,currentColor 10%,transparent); }
        .oly-track i { display: block; height: 100%; background: var(--ink); }
        .oly-guidance { margin: 20px 0 8px; border-top: 1px solid var(--line); padding-top: 18px; font-size: 1rem; }
        .oly-party-action { flex-wrap: wrap; gap: 12px; margin-top: 22px; }
        .oly-party-action button { min-height: 40px; }
        @media (prefers-reduced-motion: no-preference) {
          .oly-identity { animation: olympus-detail-in var(--portal-motion-base,180ms) var(--portal-ease,ease-out); }
        }
        @container (max-width: 780px) {
          .oly-party-body { grid-template-columns: minmax(0,1fr); gap: 22px; }
          .oly-roster, .oly-focus { padding: 0; border: none; }
          .oly-focus { grid-row: 1; padding-bottom: 20px; border-bottom: 1px solid var(--line); }
          .oly-identity { gap: 14px; }
          .oly-person:has(.oly-choices) .oly-identity > .oly-portrait { width: 68px; }
          .oly-person:has(.oly-choices) .oly-identity h3 { font-size: 1.5rem; }
          .oly-person:has(.oly-choices) .oly-identity p { display: none; }
          .oly-portrait { width: min(36cqw,136px); }
          .oly-match { gap: 7px; }
          .oly-party-action button { min-height: 44px; }
          .oly-party-head h2 { width: 100%; }
          .oly-party-head { gap: 6px 14px; }
          .oly-party-head span:first-of-type { margin-left: 0; }
          .oly-member { padding: 11px 6px; gap: 8px; }
        }
        .olympus-summit {
          width: min(40%, 348px); aspect-ratio: 3;
          background: var(--ui-text-primary);
          mask-image: linear-gradient(white,white), var(--summit);
          mask-mode: alpha, luminance;
          mask-size: 100% 100%;
          mask-composite: exclude;
        }
        @container (max-width: 620px) { .olympus-summit { display: none; } }
        .olympus-week {
          --olympus-fg: var(--ui-text-primary);
          --olympus-muted: var(--ui-text-secondary);
          --olympus-hairline: var(--ui-stroke-secondary);
          --olympus-error: var(--portal-status-error-ink, var(--ui-text-primary));
          --olympus-success: color-mix(in srgb, var(--ui-success, var(--ui-text-primary)) 55%, var(--ui-text-primary));
        }
        .olympus-week h2 { font: 300 var(--portal-type-display-lg-size, 1.875rem)/1.2 var(--portal-font-display, inherit); margin: 0; }
        .olympus-agent-line { color: var(--ui-text-primary); display: grid; grid-template-columns: 36px 1fr auto 60px; gap: 14px; align-items: center; padding: 12px 0; border-top: 1px solid var(--ui-stroke-secondary); }
        .olympus-agent-line button, .olympus-nav button { font: inherit; min-height: 40px; cursor: pointer; border: 0; background: transparent; color: var(--ui-text-secondary); padding: 0 8px; }
        .olympus-agent-line button:hover, .olympus-nav button:hover { color: var(--ui-text-primary); }
        .olympus-agent-line button[aria-pressed=true], .olympus-nav button[aria-pressed=true] { color: var(--ui-text-primary); font-weight: 600; }
        .olympus-nav button[aria-pressed=true] { border-bottom: 2px solid currentColor; }
        .olympus-nav button:focus-visible, .olympus-agent-line button:focus-visible { outline: 2px solid currentColor; }
        @media(max-width: 700px) {
          .olympus-agent-line { grid-template-columns: 36px 1fr 60px; gap: 4px 10px; }
          .olympus-agent-line > span:not(:first-child) { grid-column: 2; }
          .olympus-agent-line button { grid-column: 3; grid-row: 1 / 3; }
        }
        .olympus-week { min-width: 0; container-type: inline-size; overflow-wrap: anywhere; color: var(--olympus-fg); }
        .olympus-week p { margin: 6px 0 14px; color: var(--olympus-muted); }
        .olympus-week-row { display: grid; grid-template-columns: minmax(150px, 2fr) minmax(320px, 3fr); gap: 10px 16px; align-items: center; border-top: 1px solid var(--olympus-hairline); padding: 12px 0; }
        .olympus-week-label { display: flex; align-items: center; gap: 12px; }
        .olympus-week-label > :first-child { flex: none; }
        .olympus-week small { display: block; font-size: 12px; color: var(--olympus-muted); }
        .olympus-week-days { display: grid; grid-template-columns: repeat(7,minmax(0,1fr)); gap: 2px; }
        .olympus-week-days button { background: transparent; border: 0; color: inherit; padding: 4px 0; min-width: 0; min-height: 52px; cursor: pointer; font: inherit; font-variant-numeric: tabular-nums; }
        .olympus-week-days button[aria-expanded=true], .olympus-week-days button:hover { background: color-mix(in srgb, currentColor 8%, transparent); }
        .olympus-week-days button[aria-expanded=true] { border-bottom: 2px solid currentColor; }
        .olympus-week-days button:focus-visible { outline: 2px solid currentColor; outline-offset: -2px; }
        .olympus-week-days button { display: grid; place-items: center; }
        .olympus-week-days small { display: none; }
        .olympus-week-head { font-size: 12px; color: var(--olympus-muted); }
        .olympus-week-head .olympus-week-days { text-align: center; }
        .olympus-week-key { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 16px; color: var(--olympus-muted); font-size: 13px; border-top: 1px solid var(--olympus-hairline); padding-top: 16px; }
        .olympus-week-key span { display: inline-flex; gap: 5px; align-items: center; }
        .olympus-week-key svg { width: 16px; height: 16px; }
        .olympus-week-error { color: var(--olympus-error); }
        .olympus-week-success { color: var(--olympus-success); }
        .olympus-attempts { grid-column: 1 / -1; padding: 12px 16px; background: color-mix(in srgb, currentColor 4%, transparent); }
        .olympus-attempt-head, .olympus-attempt { display: grid; grid-template-columns: 6em 1fr 1.5fr; gap: 6px; margin-top: 8px; }
        .olympus-attempt time { color: var(--olympus-muted); }
        @container (max-width: 540px) {
          .olympus-week-row { grid-template-columns: minmax(0, 1fr); }
          .olympus-week-head, .olympus-attempt-head { display: none; }
          .olympus-week-days small { display: block; font-size: 12px; }
          .olympus-attempt { grid-template-columns: 1fr 1fr; }
          .olympus-attempt time { grid-column: 1 / -1; }
        }
        @media (prefers-reduced-motion: no-preference) {
          .olympus-working::before {
            content: ''; display: inline-block; width: 11px; height: 11px; margin-right: 6px;
            border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%;
            animation: olympus-spin var(--portal-motion-spin, 1.2s) var(--portal-ease-indicator-spin, steps(29)) infinite;
          }
          @keyframes olympus-spin { to { transform: rotate(1turn); } }
          .olympus-attempts { animation: olympus-detail-in var(--portal-motion-base, 180ms) var(--portal-ease, cubic-bezier(.2,.8,.2,1)); }
          @keyframes olympus-detail-in { from { transform: translateY(-4px); opacity: .65; } }
        }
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
          .olympus-ink {
            background: linear-gradient(108deg, var(--ui-text-primary) 40%, transparent 60%) 0 0 / 300% 100%;
            animation: olympus-ink 540ms ease-out;
          }
          @keyframes olympus-ink { from { background-position: 100% 0; } }
          .olympus-new, .olympus-recovery { animation: olympus-confirm var(--portal-motion-base, 180ms) var(--portal-ease, cubic-bezier(.2,.8,.2,1)) }
          @keyframes olympus-confirm { from { opacity: .5 } }
        }
      ` }),
      jsxs('header', {
        style: { display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', borderBottom: row.borderTop, paddingBottom: 12 },
        children: [
          jsxs('div', {
            style: { display: 'flex', alignItems: 'center', gap: 16, marginRight: 'auto' },
            children: [
              jsx(Crest, {}),
              jsxs('div', { children: [
                jsx('h1', { style: { ...display, fontSize: 'clamp(2.2rem, 4vw, 3rem)', letterSpacing: '-0.02em' }, children: 'Olympus' }),
                jsx('div', { style: { ...text.secondary, fontSize: 13 }, children: summary })
              ] })
            ]
          }),
          art ? jsx('div', { className: data.reveal ? 'olympus-summit olympus-ink' : 'olympus-summit', 'aria-hidden': true, style: { '--summit': art } }) : null,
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
      jsx('nav', { className: 'olympus-nav', 'aria-label': 'Olympus views',
        children: ['Agents', 'Pantheon', ...(data.routine_history ? ['Routine history'] : [])].map(label =>
          jsx('button', { type: 'button', 'aria-pressed': view === label, onClick: () => setView(label), children: label }, label))
      }),
      view === 'Pantheon' ? jsx(Appearance.Provider, { value: { visible, connectionId, portraits }, children:
        jsx(Pantheon, { ctx, agents: data.agents?.agents || [], board: data.pantheon, party, setParty, stale: !!error, loading, refresh: load })
      }) : view === 'Routine history' && data.routine_history
        ? jsx(Appearance.Provider, { value: { visible, connectionId, portraits }, children:
          jsx(RoutineHistory, { history: data.routine_history, agents: data.agents?.agents || [] })
        })
        : jsxs(React.Fragment, { children: [
      jsx(Section, {
        title: queue.length ? 'Needs you' : data.needs_you ? 'Nothing urgent' : 'Queue unavailable',
        count: queue.length,
        children: jsx('div', {
          children: queue.map(item => jsx(Finding, {
            ctx, item, tracked: fixKeys.has(item.key), onFixes: item.kind === 'finding' && !error ? setFixes : null
          }, item.key))
        })
      }),
      data.agents?.agents?.length ? jsx(Appearance.Provider, { value: { visible, connectionId, portraits }, children:
          jsx(AgentList, { agents: data.agents.agents, pins, setPins, stale: !!error })
        }) : null,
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
        ] })
    ]
  })
}

export default {
  id: 'olympus',
  name: 'Olympus',
  register(ctx) {
    ctx.registerMany([
      { id: 'page', area: ROUTES_AREA, data: { path: ROUTE }, render: () => jsx('AgentOrb' in sdk ? ConnectedPage : OlympusPage, { ctx }) },
      { id: 'nav', area: SIDEBAR_NAV_AREA, data: { path: ROUTE, label: 'Olympus', codicon: 'pulse' } }
    ])
  }
}
