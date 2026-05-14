# Decisions

A small log of judgment calls made during the build, written down so the rationale survives across sessions. Each entry is the call, the reason, and what would change it.

The bar for an entry is: a decision that's likely to be re-litigated if it's not written down. Style preferences and one-off implementation choices don't need to live here — those are in code comments.

---

## 1 · Personal state on Home is allowed; role-specific landing pages are not

**Date:** 2026-05-14

**The call:** the Home page is allowed to react to *who the logged-in user is* — show their assigned cases, their pending peer reviews, their submission quality. The page is **not** allowed to be a different shape per role (e.g., a CTI-Lead-specific landing distinct from an Analyst-specific landing).

**The distinction that matters:**

- **Personal state** — one page, same shape, different *data* based on the current user. A Senior Analyst sees their own cases here; a CTI Lead sees their own cases here. Same component, same layout, different rows.
- **Role-specific landing** — different *pages* for different roles. CTI Lead's home is operational; Analyst's home is triage; Viewer's home is reference. Distinct shells, distinct components.

Personal state is built. Role-specific landing is deferred until there's user evidence justifying the complexity.

**Why this matters:**

This was raised when the "Your work" card was proposed. It's adjacent enough to role-specific landing that without writing this down, future feedback like "make the page a bit more personal for CTI leads" can slide the codebase from a single page-with-personal-data into a per-role shell without anyone making that decision deliberately.

**What would flip this:**

Specific, repeated user feedback that the same page is fundamentally wrong for two different roles — not just "needs different data" but "needs different *structure*." E.g., if CTI leads consistently say the queue itself is the wrong focal point for them and they need a team-throughput dashboard instead. That would be evidence to invest in role-specific shells. Without that evidence, every "personalize this" request gets answered with personal-state inside the same page.

**Concretely shipped:**

- `app/(app)/home/page.tsx` renders the same component tree for every authenticated user.
- Cards inside the page may conditionally render based on role (e.g., the Team Quality card is for CTI Lead + Admin only). That's allowed — it's hiding a card, not switching the shell.
- The Your Work card is the same component for an Analyst and a CTI Lead; the data inside it just shows their own work.

---

## 2 · Sequencing UI changes: subtract first, restructure later, add deliberately

**Date:** 2026-05-14

**The call:** when a UI surface is over-dense, cut content before changing structure. Reassess after the cut. Only then add new content.

**Why this matters:**

Across a recent dashboard pass on the Home page, cards were added to the right rail reactively in response to feedback. None were ever removed. The rail accumulated six near-identical cards that no longer had visual hierarchy. The instinctive fix was "split it into two columns" — but that would have produced two cluttered columns instead of one. The actual fix was to cut the cards that weren't earning their space (the Why-this-ranking card was static principle text occupying right-rail real estate; the Calibration card had a descriptive paragraph that belonged in a tooltip).

**The meta-rule:** every "add X" should come paired with "and what comes out." If nothing comes out, the addition has to justify itself against doing nothing.

**Order for any future UI density complaint:**

1. **Subtract first.** Cut things that don't earn their space. Pure removal is the safest move because nothing depends on these being big.
2. **Reassess.** With the dead weight gone, the structural problem you thought you had may not exist anymore. Don't restructure preemptively.
3. **Add deliberately.** Only after the surface is clean. Add into clean space, not pile onto a full surface.
4. **Structural changes are last.** Multi-column rails, panel splits, drawer extractions — these come after you've proven the surface still needs them post-subtraction.

This is written down because the natural instinct is to do all four simultaneously when reviewing a busy page, and that order makes it impossible to know which move actually fixed the problem.

---

## 3 · Single-column right rail on Home (for now)

**Date:** 2026-05-14

**The call:** the Home page's right rail stays a single column.

**Why this matters:**

After the cuts in decision #2, the rail carries three real cards (Your Work, Active IRs, Disposition) plus two slim accents (Source signals chip, Calibration). For most users that's five items at most — fine as a stack. The two-column proposal was solving the symptoms of the bloat in decision #2, not a genuine layout problem.

**What would flip this:**

If the rail accumulates back to seven or more items and the average user is scrolling past the disposition card to reach Calibration. Then the structural change becomes warranted. Until then it's premature.

---

## 4 · Queue rows are read-only on Home; triage actions live in Workbench

**Date:** 2026-05-14

**The call:** clicking a queue row on Home opens the indicator in Workbench. Home doesn't carry hover-reveal action buttons (ack, defer, mark-disposition).

**Why this matters:**

Turning the queue into a working surface is a real feature, not a visual tweak. Every disposition action has to hit the immutable audit trail (per §7.7 of the design doc). "Defer" needs a data-model decision — is it a state on the indicator, a tag, a per-analyst pin? Optimistic updates need conflict resolution. Undo needs a window. These questions are worth answering, but they're a scoped piece of work, not a one-line visual change.

**What would flip this:**

A deliberate decision to scope and ship in-line triage actions, with the audit-trail / undo / defer-semantics questions answered ahead of time. Probably as its own commit titled `feat(home): in-line triage actions` with its own design note.

---

## 5 · Structured records are the default; specialized visualizations are opt-in

**Date:** 2026-05-14

**The call:** investigation starts with a **readable, structured record** of an entity — text, lists, panels, stated relationships. Specialized visualizations (graphs, treemaps, network diagrams, force layouts) are reachable from the record as a *lens* — "see this in graph view," "show me a timeline" — but are never the entry point.

**The principle underneath:**

A graph is powerful for the questions it's good at — "what's connected to what, and how" — and a bad interface for everything else. Most analytical questions are answered faster by reading a list of stated relationships than by interpreting their spatial layout. The product's job is to make sure nobody has to navigate a graph to get to information that a panel or a list would have communicated faster.

This is a sibling to **§2.6 data presentation, not summaries** and **§2.7 relevance over volume**: the calm, structured surface is the default; the impressive thing is opt-in.

**Concretely shipped:**

- `/intelligence/threat-groups` — list of canonical groups (text + counts, click-through). Used to render cards with embedded campaign + indicator lists; that's now collapsed to a scannable list with the deep read on the entity record.
- `/intelligence/threat-groups/[id]` — the readable record. Aliases stated as a list of badges. Campaigns listed with summary text. Indicators listed with score chips. Contributing sources listed with reliability. Related cases listed with status. No graph by default.
- **The graph view has no nav entry.** Removed from the Intelligence tab strip entirely. The `/intelligence/graph` route still exists but is reachable only from "See in graph view" buttons on entity records (threat-group records, cluster records, indicator detail panels with a threat-group attribution). The empty state (when you hit `/intelligence/graph` cold without `?focal=<id>`) routes you back to threat groups with the message "open a record first."
- Graph toolbar simplified: one default layout (the "attribution chain" — concentric rings around the focal) visible up front; alternates ("Grouped by activity," "Spread out") tucked behind a `Layout ▾` dropdown.
- Graph chips relabeled in plain language: `direct evidence`, `inferred`, `attribution`, `cases` — not `force-directed`, `cluster`, `node degree`.
- Canvas header inside the graph links the focal name back to its record and shows a "← Back to record" chip — every graph view is one click from its structured counterpart.

**What this rejects:**

- Vendor TIPs that present a graph view as the first thing an analyst sees when they open a campaign. The graph is impressive in demos and slow during real work.
- "Advanced mode" toggles. If the default has to hide complexity behind a toggle, the default surface is wrong; progressive disclosure should be the answer.
- Graph jargon (cluster, force-directed, node degree) in user-facing labels. Sophistication is allowed underneath; vocabulary should be readable by someone who's never heard the term.

**What would flip this:**

Specific, repeated user evidence that analysts open the record, immediately click into the graph, and stay there — never returning to the record. That would be evidence the record is failing to answer the analytical question. Without that evidence, every "make the graph more prominent" request gets answered with "improve the record's stated relationships first."

---

## 6 · Open gaps documented for the next pass

Documenting these here so they're not forgotten between sessions:

### a) Changelog of meaningful changes, not a counter

The "since you last looked" chip on Home shows a count (`2 new since 09:14`). The richer surface would be a small changelog of what *actually changed in a way you can act on*: `2 new critical indicators · 1 of your cases got a peer review · Recorded Future connector went unhealthy at 03:11`. A counter answers "how many," a changelog answers "what happened that matters."

Deferred until the platform actually generates per-user activity events. Right now there's no event log to project from — the seed data is static. Doing this without an event log would mean inventing fake activity, which is the kind of mock data that's misleading rather than useful.

### b) Source-reliability change deltas with magnitude

The Source signals chip shows count only (`N sources changed reliability this week`). The richer surface shows per-source magnitude: `GreyNoise +0.04 · Mandiant -0.02`. Deferred because the seed data doesn't track historical reliability changes — would need to introduce a `SourceReliabilityChange` event type and snapshot history.

### c) Score-vs-disposition feedback loop UI

§4.4 of the design doc talks about systematic disagreement between analyst dispositions and verdict scores as a calibration signal. There's no UI for surfacing "you marked this as a false positive but the model gave it 87" patterns yet. Lives in the calibration story.
