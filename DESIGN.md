---
name: Olympus
description: Manage your Hermes agents.
colors:
  surface: "inherited from the Hermes page"
  panel: "var(--color-card)"
  text: "var(--color-card-foreground)"
  muted-text: "var(--color-muted-foreground)"
  hairline: "var(--color-border)"
  accent: "var(--color-primary)"
  waiting: "var(--color-warning)"
  failure: "var(--color-destructive)"
  success: "var(--color-success)"
  focus: "var(--color-ring)"
typography:
  wordmark:
    fontFamily: "var(--font-rules-compressed, Oswald, system-ui)"
    fontSize: "2.625rem"
    fontWeight: 300
  heading:
    fontFamily: "inherit (Hermes theme fontSans)"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "inherit (Hermes theme fontSans)"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "inherit (Hermes theme fontSans)"
    fontSize: "12px"
    fontWeight: 600
  numerals: "font-variant-numeric: tabular-nums"
rounded:
  base: "var(--radius)"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
---

# Design System: Olympus

## 1. Overview

**North star: "The Quiet Roster."** One calm list of your agents, each saying in
a word what it is doing, with the ones that need you lifted to the top. It
should feel like Linear's issue list with Stripe's precision, sitting inside
Hermes as if Hermes had shipped it.

## 2. Color

Olympus reads the active Hermes theme through
`--color-*` tokens, so it is native in Hermes Teal, Midnight, Ember, Mono, Rosé
and Nous Blue.

Hermes builds its CSS with Tailwind v4, which emits only the theme variables
Hermes itself uses. `--color-foreground` and `--color-background` do not exist
at runtime: text is `--color-card-foreground` (as `--olympus-fg`) and the page
background is inherited. Use only tokens the Hermes page defines; the visual
tests run against exactly that set.

- **Accent** (`--color-primary`) marks active work, selection and primary buttons.
- **Waiting** (`--color-warning`) marks a decision. Keep queue totals neutral.
- **Failure** (`--color-destructive`): Failed, Stalled, errors.
- **Success** (`--color-success`): confirmations and "fixed" verdicts only.
- Everything else is foreground, muted foreground and hairline borders.

Reserve gold for the crest. Derive its lightness from the active foreground
so it reads as bronze on a light canvas and gold on a dark one. Use semantic
colors for status. Healthy and idle are plain text.

## 3. Typography

Use the host display face for the title, 42 px on the dashboard and 32 px
on phones. Desktop uses the Portal display and body tokens, including font
overrides. Its default is Oswald Light up to 48 px for the page and 30 px for
panel titles. Body text uses the Hermes theme at 14 px with tabular figures.
Keep status words readable by mixing semantic colors with the theme foreground.
Check contrast against the rendered surface in both light and dark modes.

## 4. Surfaces and elevation

Flat. Panels are `--color-card` with a 1px `--color-border` hairline and
`--radius` corners. No gradients, glows, glass or shadows. Depth comes only from
the inspector sitting beside the roster.

## 5. Components

- **Roster row:** profile emblem,
  name and role, status pill, what it is doing now (task, live tool, elapsed
  time), helper counts, last active, runs per day for 7 days with the
  unsuccessful part marked plus the success rate, and issue count. The row
  opens the inspector.
- **Status** pairs a word with a marker. Working has one small rotating arc
  per row (1.2 s), or an orbit for active delegation (2.2 s). All other
  states hold still. Reduced motion keeps the labels and static markers.
- **Needs you** lists three incidents on desktop and one on phones. Expand for
  the rest. Lead with the failure stage, agent and job. Explain what to
  check and link to Routines on Desktop or Cron on the dashboard. Keep
  noncritical setup findings in expandable Advice. A later confirmed
  successful run of the same job can show a single recovery message.
- **Inspector** opens full screen at 1140 px and below with a Back button.
  The roster becomes cards at 720 px and below. Wider layouts keep a side
  panel with a title row, setup line and controls. Sections include Needs
  you, Now (timeline), Scheduled, Kanban, How it's working; a footer of tokens
  per day, Kanban worker success and your fixes.
- **Performance:** a fleet line with its comparison to the window before,
  runs per day by outcome, one row per agent (worst success first), a day
  panel listing the runs behind a clicked bar, and a run view that lists
  every step.
- **Day chart:** stacked bars per UTC day on a value axis of two to four
  hairlines at round values; the day labels under the bars; the bar's numbers
  in a small card on hover or focus, pinned to the chart's edge for the outer
  bars. When the bars are buttons the picked one gets the focus outline.
  The same component draws tokens, runs, run time and cost.
- **Confirmation popover:** anchored to the button, states the exact effect,
  Confirm and Cancel. Never a modal.
- **Pop out:** the roster in a 340 px window that stays on top (Document
  Picture-in-Picture; a plain popup elsewhere). One row per agent: dot, name,
  status word, elapsed time, then what it is on in muted text. Same order as
  the roster. The popout copies the dashboard's stylesheets and the root
  element's theme tokens, so it is native in every Hermes theme. The only
  motion is the working dot. A List / Floor switch shows the floor instead,
  at one column with three subagents per station.
- **Floor:** every agent as a station at a fixed place, in name order, on a
  grid of 300 px columns (one column under 720 px). A station is the agent's
  emblem at 44 px with a static 2 px ring for attention. Waiting uses
  warning, failed and stalled use destructive, and offline uses a dashed
  hairline. Each station shows name, status, current work with its
  elapsed time, the last minute's call count, and one row per subagent (dot,
  label, Done, Failed or Ended, time, last tool in monospace) joined to the disc by
  a hairline spoke in one SVG per station. Motion is only a record: a tool
  call since the last read expands one 1 px accent ring from the disc, 700 ms
  ease-out-quart, 2 px destructive for a failed call, at most six per read 90
  ms apart; a new subagent slides 16 px in from the disc in 260 ms as its
  spoke draws. A finished one keeps its slot. Keep text at full opacity.
  Event animations stay off during first paint and unchanged reads.
- **Charts:** hairline axes, tabular labels, one accent plus two muted tints.
  No chart without a labelled unit.

## 6. Identity

- The **crest** combines the summit, rising sun and two laurel branches.
  Keep the mark still at 60 px on Desktop, 52 px on the dashboard and 40 px
  on phones. The two hosts load separate entry points. Keep their SVG
  paths identical and check the bounds with `npm run test:live`.
- Use a plain hairline under the header in `--color-border`.
- **Artwork** follows the [Desktop design system](https://github.com/NousResearch/hermes-agent/blob/364f6582025d4c9c85690e1030924699f175b02d/apps/desktop/DESIGN.md#artwork).
  Leave the window background to Hermes. Use the original 3:1 summit engraving
  in the header at wide sizes only. Use the active foreground as ink.
  After a slow first read, reveal it once over 540 ms. The connection
  wing belongs to Hermes. Use the SDK rose loader after 180 ms on Desktop.
  Highlight only new queue entries. Keep selection instant and show elapsed
  time in text. Skip these effects for reduced motion.
- **Agent portraits** use the SDK AgentOrb on Desktop. Resolve saved artwork
  only for visible labels on the active connection. Private rows override the
  image, color, index and inversion. Older SDKs keep silhouette marks.
  The dashboard uses eight original engravings on a 4 by 2 sheet with the
  Hermes lightening blend and high-contrast mask colors. They repeat after
  eight slots for private profiles and the Hermes avatar option. Keep the label
  and status word beside the portrait.
- **History** pairs a seven-day grid with a keyboard-accessible attempt list.
  Distinguish execution and delivery in text. Animate only the selected
  detail opening, for 180 ms when motion is allowed.

## Pantheon · Desktop prototype

Use the [Desktop artwork and motion guide](https://github.com/NousResearch/hermes-agent/blob/b6953a524c1c91ad74f4ff0fc1ae9c5812ff4cfb/apps/desktop/DESIGN.md#artwork)
and SDK AgentOrb. Keep native identities in the roster and comparison.
The inspected member gets an original engraved cameo on a warm ground
in both themes. A public mythological name may select its own portrait.
Otherwise choose from the six motifs by local profile identity. With labels
visible, an explicit mythological choice takes precedence across both surfaces.
The Hermes avatar option restores the native orb even in the detail view.
Private profiles rotate motifs by anonymous position. Motifs can repeat and
never imply a role or a capability. Fall back to the native identity
when the local atlas is unavailable. Inherit Portal type, neutral surfaces and
semantic ink. Keep status and identity visible without relying on colour.

The jade meter shows successful runs out of finished runs. The blue meter
shows configured profile slots in use on this board. Keep the denominator
visible, suppress unknown meters and never infer a health score. Selecting
a member may animate detail entry once. Suppress motion on refresh and
when the host requests reduced motion. Verify both themes, anonymous
identities, keyboard operation and the narrow layout.

## 7. Do's and Don'ts

Do keep agents as the subject of every screen; state status in words; confirm
every action with its exact effect; inherit the Hermes theme.

Don't build tile grids of label/number/chip; add colour for decoration; use
gradients, glows, glass or shadows; act without confirmation; show private
labels by default.
