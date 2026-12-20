# Product

## Users

Hermes operators who run several agents (profiles) with cron jobs, Kanban
workers, subagents and messaging gateways, much of it unattended. They keep
Olympus open on a second monitor and glance at it to see whether any agent is
stuck or waiting on them, then stop to deal with one.

## Problem and evidence

Every feature must trace to one of these. Evidence is from the open
NousResearch/hermes-agent issues (all 17,003 read by title and body on
2026-10-24; counts are distinct authors and are upper bounds).

| Problem | Evidence | Olympus today |
| --- | --- | --- |
| Agents and their helpers fail or stall, and nobody sees it | #6779, #107310, #131648, #137466, #88580 (about 128 people) | Roster, Needs-you queue, inspector |
| Cron runs fail, skip, or report success silently | #20302, #20353, #127723, #134858, #143960 (about 96) | Failed and overdue jobs in Needs you, seven days of recorded attempts and delivery outcomes |
| Kanban tasks are held back or stuck with no reason shown | #29458, #119070, #83047, #35986, #137597 (about 61) | Stalled, blocked and failing tasks with Answer, Retry, Reclaim, Reassign; held-back tasks planned |
| Which runs succeed, how long they take, which tools fail | #6642 (1 clear request) | Performance view; no further investment until a real user uses it |
| Cost per job or task | #106615, #107744, #131119 (7 people) | Spend per cron job in Checks |
| Which subagents are still running, on what, and how far a batch is | #143077, #132468, #58725 (3 people, 0 to 1 comments each): a **bet**, not a counted problem | Live view: lanes of open runs with their subagents, last tool, tasks done of dispatched |
| Keeping every agent in view while working in other windows | No Hermes user has asked (#58725, 0 reactions). Analogy only: always-visible agent views for other tools are the most adopted pattern (pixel-agents 9,985 stars, Star-Office-UI 7,547, clawd-on-desk 6,589 on 2026-10-30). A **bet** approved by the owner | Pop out: the roster in a small always-on-top window |
| Reading the whole fleet from across a room, with motion only where an agent is really working | No Hermes user has asked. Same analogy as Pop out: the pixel-office views win on ambient presence (every agent in one frame, each with a place, motion only on real work). The owner said no to an office itself. A **bet** approved by the owner, with the motion rules in [Design](DESIGN.md#5-components) | Floor: every agent at a fixed place, pulses from recorded tool calls, subagents joined to their agent; also a popout mode |

## 2.3.0 experiment

[Pantheon feasibility and operator trial](PANTHEON.md) covers a Desktop
comparison party. Test whether operators distinguish shared limits from a
busy profile faster. Group membership is local to this session.

## 2.2.0 scope

Multi-profile operators need to find a missing report without accidentally
resending it. [Profile visibility](https://github.com/NousResearch/hermes-agent/issues/168644),
[missed runs](https://github.com/NousResearch/hermes-agent/issues/171147) and
[pinned agents](https://github.com/NousResearch/hermes-agent/issues/172195)
were reviewed on 18 December 2026. On the same date the owner requested native
Hermes avatars and original mythological artwork after reviewing the early icons. No outside operator trial has run.

1. Implemented. Use native Desktop avatars, dashboard engravings and session pins.
   Keep labels and status words. Leave the incident queue independent of pins.
2. Implemented. Show seven UTC days of routine attempts in both hosts. Keep retries,
   delivery, grouped misses and incomplete evidence distinct. No job writes.
3. [Main CI](https://github.com/AIEngineerX/Olympus/actions/runs/50344079051)
   passed on Windows, macOS and Linux. Native Desktop 1.0.6 passed both
   themes on Windows. The authenticated 1.0.7 dashboard passed at 390,
   1024 and 1440 px. Native macOS and Linux Desktop remain unverified.
4. Pending. Before expanding controls, compare time and wrong-agent decisions against
   Hermes Inbox with willing operators on their own data.

## Profile recognition

Operators can keep their Hermes naming conventions and choose a portrait in
Olympus. Verify that inserting an earlier profile, renaming an agent or hiding
labels never gives another agent its saved artwork or recent interventions.
A portrait is a recognition aid. Only Hermes data informs a handoff.

## Release progress

19 December 2026 · **2.3.0 RC4** · [Release gates](RELEASE.md)

- **Published** · [2.2.0](https://github.com/AIEngineerX/Olympus/releases/tag/v2.2.0) matches the [Hermes catalog pin](https://github.com/NousResearch/hermes-agent/commit/d76f2cc60f957145d0ddddc4dfa6175b52f65105).
- **Candidate** · [PR #9](https://github.com/AIEngineerX/Olympus/pull/9) introduced Pantheon. [PR #10](https://github.com/AIEngineerX/Olympus/pull/10) improved control safety and board visibility. [PR #11](https://github.com/AIEngineerX/Olympus/pull/11) adds persistent portraits, claim checks, action feedback and Desktop navigation.
- **Verified** · [CI on `7304e30`](https://github.com/AIEngineerX/Olympus/actions/runs/50550907673) passed on Windows, macOS and Linux with Hermes 1.0.6. Each platform ran 83 visual tests, 13 authenticated dashboard checks and Desktop preflight. Windows passed on retry after a gateway startup timeout.
- **Native Desktop** · Windows passed in both themes. Native macOS and Linux sessions and the [independent operator trial](PANTHEON.md#operator-trial-before-release) remain open.

| Phase | In this candidate | Still open |
| --- | --- | --- |
| 0 · Validate the need | Isolated installations and native Windows Desktop checks | Compare with Hermes Inbox and Webapp. No independent operator has validated usefulness on their own fleet. |
| 1 · Diagnose scheduled work | Execution and delivery failures, a recovery notice, light and dark layouts, reduced motion and a narrower phone queue | Older or incomplete ledgers can omit attempts. A successful rerun cannot prove the original message arrived. |
| 2 · Act safely | Recheck the task and profile at confirmation. Show partial answers, observed task phases and failed log writes. Keep jobs read-only. | Link a later run to the intervention only with supporting evidence. Hermes can still accept a concurrent edit between the last check and the write. Cron changes need an atomic host check. |
| 3 · Understand workers | Claim expiry checks, repeated blockers, shared limits and Desktop board navigation | A free slot cannot establish worker health. Reconcile finished tasks with sessions that remain open. |
| 4 · Route decisions | Read-only comparison of party members, slots and required skill folders | Run the [operator trial](PANTHEON.md#operator-trial-before-release). Verify permissions, dispatch and outcomes before live handoffs. |

Prioritize independent validation before adding controls. Compare time to
identify the responsible profile and choose the right action, including
whether anyone would duplicate a delivery or act on the wrong profile.

## Product Purpose

Olympus is where you manage your Hermes agents. It shows every agent with what
it is doing, what it is waiting on and what went wrong, gathers everything that
needs a person into one queue, shows how reliably each agent's runs succeed,
and lets you act safely through Hermes' own APIs.

Success means an operator can answer, in one glance: which agent needs me, and
what do I do about it?

## Own

- The agent roster: one row per agent (Hermes profile) with live state, current
  task and tool, helpers, last activity and a week of runs.
- One Needs-you queue: questions waiting on an answer, failed or overdue cron,
  stalled or failing workers, blocked or unassigned work, offline gateways,
  looping or expensive runs.
- The agent inspector: recent activity, scheduled jobs, Kanban work, how the
  agent works, and whether your fixes worked.
- Performance: run success, run time, tool failures and cost per agent, with
  a timeline for runs that have recorded steps.
- Confirmed, logged Kanban controls through Hermes. Answer, retry, reclaim,
  reassign or assign a task. `dashboard.olympus.controls: false` turns them off.
- Scheduled job monitoring and a link to Hermes Cron for changes.
- Checks that are not about one agent: findings, backlog triage, skill hygiene,
  policy, where spend goes.
- Opt-in alerts through a Hermes no-agent cron job.

## Do Not Own

- Writing Hermes files or databases. Every store is opened read-only; every
  change goes through a Hermes endpoint.
- Creating or deleting agents, cron jobs or tasks; editing prompts, models,
  skills, toolsets, keys or config. Olympus links to the Hermes page that owns
  them.
- Usage ledgers and model leaderboards. Hermes Analytics owns those.
- Scores, decoration, or anything that does not trace to a problem above.

## Brand Personality

Use the summit and laurel crest, the host display font and a plain hairline.
Lead with the affected agent, what happened and the safest next action.
State uncertainty when Hermes lacks evidence.

## Anti-references

- A tokens or spend dashboard. Usage is per-agent evidence, not the page.
- A readiness or health score. Nobody asked for one, and it hides the reason.
- Generic AI-tool marketing, buzzwords, feature theater.
- Decorative visuals that do not show an agent's state (constellations,
  glows, gradients, glass, drop shadows).
- A shrunk network diagram with unreadable labels.
- Rows of identical label/number/chip tiles.
- Controls that act without saying exactly what will happen.
- Hidden local paths, secrets or raw private labels unless explicitly enabled.

## Design Principles

1. Agents first. Every screen is organised around the agents; everything else
   is a detail of an agent or a check.
2. One queue. Anything that needs a person appears once, in Needs you, with
   its action.
3. Safe hands. Controls are few, always confirmed, always logged, and always
   executed by Hermes, never by Olympus writing files.
4. Native to Hermes. Colours, radius and fonts come from the active Hermes
   theme.
5. Evidence on demand. The main view states; the inspector explains.
6. Private by default. Labels and content stay hidden unless the operator opts
   in on a private machine.

## Accessibility & Inclusion

WCAG 2.2 AA for contrast, keyboard and focus. The roster is fully keyboard
operable (arrows, Enter, Esc). Status is never colour alone: every pill has a
word. Active markers and recorded events follow the [motion rules](DESIGN.md#5-components).
Reduced motion keeps the same information visible.
