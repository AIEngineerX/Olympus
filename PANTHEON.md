# Pantheon feasibility · 18 December 2026

**Test a temporary party in Desktop.** Operators deciding what to do with queued work need to separate a busy agent from a shared limit. A full board is a reason to wait, even when another agent looks idle. The prototype helps with that decision. It never assigns tasks.

## What people reported

| First-hand report | Evidence at review | Implication |
| --- | --- | --- |
| [Full queues can appear stuck](https://github.com/NousResearch/hermes-agent/issues/143346), Oct 23 | 4 comments, 0 reactions. Includes additional field reports of misleading warnings. | Show the shared constraint before suggesting any switch. |
| [Shared resources across projects](https://github.com/NousResearch/hermes-agent/issues/96299), Aug 27 | 1 comment, 0 reactions | Free worker slots do not establish GPU, RAM or provider availability. |
| [Limited Desktop worker visibility](https://github.com/NousResearch/hermes-agent/issues/169472), Dec 13 | 0 comments, 1 reaction | Keep work and load visible across profiles. |
| [Cooldown reported as an authentication failure](https://github.com/NousResearch/hermes-agent/issues/171746), Dec 17 | 0 comments, 0 reactions | Do not infer a cooldown timer from an error message. |

These are separate requests and reports, not adoption numbers. The party metaphor is an owner-requested experiment. No independent operator has compared it with Hermes. The current workaround is to inspect Kanban, read dispatcher diagnostics and compare profiles individually. Olympus 2.2.0 already monitors workers and supports confirmed dashboard reassignment. The decision before that action is the gap.

## What can be shown honestly

| Signal | Source and boundary |
| --- | --- |
| Identity | [Desktop SDK](https://hermesagent.com/docs/developer-guide/desktop-plugin-sdk), AgentOrb and active connection. The existing anonymous mode overrides stored appearance. Party membership uses opaque per-process pin keys in page memory. |
| Evidence of reliability | Seven UTC days from Olympus's existing top-level run summary. Succeeded / finished excludes open sessions. An empty history has no bar. This is neither health nor confirmation of message receipt. |
| Worker slots | [Kanban settings](https://hermesagent.com/docs/user-guide/features/kanban) and the existing read-only task scan. Count running tasks per assignee on the current board, including stale claims. Ready and blocked counts refer to that board. Profile status is fleet-wide. |
| Shared constraints | [Hermes dispatcher](https://github.com/NousResearch/hermes-agent/blob/bfc3c81caa2837c53baa6930c3c9a458b1c0acc0/hermes_cli/kanban_db_dispatch.py) checks other boards for the host cap. Compare explicit max_in_progress, max_spawn (zero pauses board dispatch), and max_in_progress_per_profile separately. Suppress the host total on a board read failure. |
| Unknowns | Missing limits, dynamic memory defaults, active dispatcher overrides, dependencies, retry guards and provider quotas cannot establish that an agent can accept a task. Limits are configuration snapshots. [SDK focused usage](https://github.com/NousResearch/hermes-agent/blob/b6953a524c1c91ad74f4ff0fc1ae9c5812ff4cfb/apps/desktop/src/sdk/index.ts#L534) is session-specific. No fleet mana percentage or cooldown countdown. |
| Control boundary | Existing scoped overview only. No calls to the dispatcher, credential reads, handoffs, new write routes or changes to cron. Adding a member changes the local comparison group. No Hermes change is required for this prototype. |

## Prototype checks

A disposable Hermes 1.0.6 board had five running rows on a six-slot board with an eight-slot host limit. Athena held three slots and had two ready tasks. The dispatcher dry run held both for the profile cap and selected Atlas. With the host cap reduced to five it selected nobody. This validates the difference in a controlled case. The prototype reads limits and counts, not a live dispatch verdict.

Windows Desktop 1.0.6 rendered six seeded profiles in both themes. Party changes, keyboard selection, refresh, reduced motion, private labels and a saturated host were exercised in Electron. Hermes 1.0.7 served the anonymized data through the authenticated plugin endpoint. Native macOS and Linux remain unverified.

## Operator trial before release

Compare 2.2.0 plus Hermes Kanban with Pantheon plus the same Kanban board. Alternate order on comparable examples. Ask operators to identify a saturated profile, a shared cap with an idle reserve, and a board with incomplete evidence. Measure time to correct explanation, unnecessary reassignments and incorrect claims of available capacity. Proceed to handoff design only if decisions improve without new unsafe choices. Before any writes, verify the target, board, permissions, claim and current task state at execution in Hermes.

This is a Desktop experiment. Existing dashboard, package version, release and catalog stay unchanged.
