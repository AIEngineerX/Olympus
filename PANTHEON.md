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
| Control boundary | Party membership lasts for the page session. A handoff preview reads the overview without dispatching or changing tasks. [Portrait choices](README.md#choose-a-portrait) persist through `POST /portrait` in Olympus storage only. Hermes avatars and cron jobs stay unchanged. |

## Prototype checks

A disposable Hermes 1.0.6 board had five running rows on a six-slot board with an eight-slot host limit. Athena held three slots and had two ready tasks. The dispatcher dry run held both for the profile cap and selected Atlas. With the host cap reduced to five it selected nobody. This validates the difference in a controlled case. The prototype reads limits and counts, not a live dispatch verdict.

Windows Desktop 1.0.6 rendered six seeded profiles in both themes. Party changes, keyboard selection, refresh, reduced motion, private labels and a saturated host were exercised in Electron. Hermes 1.0.7 served the anonymized data through the authenticated plugin endpoint. Native macOS and Linux remain unverified.

## Handoff preview · 18 December

**The strongest use case to test is avoiding an unsuitable handoff.** A multi-profile operator sees an idle worker, moves a ready card and only learns at startup that the new owner lacks a forced skill. Today the operator must compare each profile's skills, active work and dispatcher settings. Put those checks next to the card. Measure correct decisions before a retry is spent.

| Direct evidence | What to test |
| --- | --- |
| [Oct 17 · skill absent on the assignee](https://github.com/NousResearch/hermes-agent/issues/140436), 2 comments, 0 reactions | The reporter saw this twice in two days. A skill installed for the coordinator did not exist for the worker. |
| [Nov 21 · disabled or unresolved skill](https://github.com/NousResearch/hermes-agent/issues/158578), 4 comments, 0 reactions | A failed worker can leave an ambiguous board status. Flag unconfirmed skills before dispatch. |

These reports document failure modes. They do not establish prevalence, willingness to pay or the outcome of an operator trial.

### Control plane comparison

A capability comparison of public documentation, without a market ranking or independent product tests.

| System | Relevant capability | Decision for Olympus |
| --- | --- | --- |
| [Hermes Kanban](https://hermesagent.com/docs/user-guide/features/kanban) | Board ownership, task requirements, dispatch and recovery | Keep one authoritative task record in Hermes. Compare profiles before a decision. |
| [Paperclip](https://docs.paperclip.ing/guides/welcome/what-is-paperclip/) | Roles, assignments, budgets and action history | Use existing profile roles, spend and recorded controls. Connect the next run to its handoff before adding automation. |
| [Microsoft Agent 365](https://learn.microsoft.com/en-us/office365/servicedescriptions/microsoft-agent-365/microsoft-agent-365) | Inventory, visibility into access and permissions | Separate visible skills from effective authority. Olympus has no fleet-wide permission verdict. |
| [OpenAI Frontier](https://openai.com/index/introducing-openai-frontier/) | Identity, shared context, permissions and feedback | Verify what work and evidence should travel with a task. Never forward a private transcript by default. |

### What the prototype can decide

1. Select the current owner. Preview a ready task with explicit skills. The current party is the comparison group. With no other party members the preview compares reserves.
2. Compare unique local skill folder names, profile slots and shared limits. Duplicate names remain unconfirmed. The existing scan counts local SKILL.md files. Hidden folders, linked files, linked immediate parents and names listed in the profile's global skills.disabled list do not qualify. A folder match cannot prove frontmatter names, platform policy, external skills, provider access, memory, permissions or dependencies. Absence means unconfirmed.
3. A known shared limit takes precedence. Unknown limits suppress a positive suggestion. A database pin must identify a known board. Otherwise the preview is unavailable. Without a pin, a valid board override precedes the saved selection. Refresh invalidates the preview if the owner disappears or the card, board or requirements change, even if another profile inherits the anonymous number. The overview returns up to 64 comparable cards on the current board, each with at most 24 distinct requirements. Counts cover all ready tasks. Hidden labels omit task and skill names. The preview sends no mutation.

Windows Desktop 1.0.6 showed the difference between busy and unsuitable. Athena held three of three slots. Apollo held one and had both required skills. Iris was idle and had one. In separate disposable profile processes, the [Hermes preloader](https://github.com/NousResearch/hermes-agent/blob/bfc3c81caa2837c53baa6930c3c9a458b1c0acc0/agent/skill_commands.py#L999) confirmed the two matches and the missing skill. A host limit of five prevented any positive suggestion. All ten sample task owners, IDs, states and requirements stayed unchanged.

### Release decisions

- **Now** · Keep comparison read-only. Include missing, disabled and ambiguous skills in the operator trial below.
- **Before live handoffs** · Require authoritative skill resolution for the target profile, effective permissions, fresh task and claim checks, explicit confirmation, outcome recording and a way to see whether the next run started. Keep the existing dashboard controls separate. No change to Hermes was requested.
- **Later** · Evaluate cost-aware routing only if operators actually change decisions based on cost and reliable per-worker limits are available. Defer synthetic ratings and autonomous balancing.

## Operator trial before release

Compare 2.2.0 plus Hermes Kanban with Pantheon plus the same Kanban board. Alternate order on comparable examples. Ask operators to identify a saturated profile, a shared cap with an idle reserve, and a board with incomplete evidence. Measure time to correct explanation, unnecessary reassignments and incorrect claims of available capacity. Advance beyond preview only if decisions improve without new unsafe choices. Before any live handoff, verify the target, board, permissions, claim and current task state at execution in Hermes.

The [Desktop preview](README.md#pantheon-on-desktop) is part of the unreleased 2.3.0 candidate. The published 2.2.0 package does not include Pantheon. Dashboard controls remain separate.
