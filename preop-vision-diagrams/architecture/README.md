# PreOp Vision — Architecture diagrams

Mermaid diagrams derived from SRS v2.0 (24 Nov 2026) and the Software Testing Plan. Each file has a diagram plus "Agent rules" (do / do not). GitHub, GitLab and VS Code render them directly.

| # | File | Answers |
|---|---|---|
| 01 | [Scope boundary](01-scope-boundary.md) | What may I build, and what must I never build? |
| 02 | [Architecture](02-architecture.md) | Which part of the system does this belong to? |
| 03 | [Data model](03-data-model.md) | Which tables, keys and versions? |
| 04 | [Frontend state](04-frontend-state.md) | Where does state live, who updates it? |
| 05 | [Capability gating](05-capability-gating.md) | Is this 3D control allowed for this structure? |
| 06 | [State machines](06-state-machines.md) | Valid transitions for content, tours, model load |
| 07 | [Sequences](07-sequences.md) | Exact call order for study, progress, notes, assets |
| 08 | [Screen flow](08-screen-flow.md) | Which screen → route → API → role |

See also `/AGENTS.md`.
