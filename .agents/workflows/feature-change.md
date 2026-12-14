# Feature change

Use for scoped implementation: Understand -> Plan -> Implement -> Verify -> Report.

1. Follow AGENTS.md skill selection. Inspect relevant instructions, working-tree
   changes, configuration, modules, contracts and consumers. Search for an
   existing component, hook, service, mapper or DTO before adding another.
2. Before significant implementation, write a short structural plan: owning
   files and responsibilities, public interfaces, reused implementations, any
   new abstraction and its concrete justification, expected tests and security
   or accessibility constraints. A sentence suffices for small edits; this is
   not an approval gate. For React, complete the component ownership review.
3. Implement in small, independently verifiable increments with the smallest
   compatible change. Reassess responsibilities as code grows using the
   [code-readability](../skills/code-readability/SKILL.md) review signals, and
   review complete modified files and affected callers, not only hunks.
   Preserve unrelated changes.
4. Apply [test-quality](../skills/test-quality/SKILL.md) when adding or updating
   observable regression protection. Run focused checks during each increment.
5. Diagnose failures instead of repeating them: read the error, fix the cause
   and retry with bounded attempts. After two unsuccessful targeted repairs,
   reassess the cause. Continue independent work meanwhile; a failing or slow
   command is not a blocker by itself. Track commands you start to an observed
   exit status.
6. Run `npm run check:changed` after meaningful changes. Delegate broader check
   selection to [verify-change](../skills/verify-change/SKILL.md).
7. Complete [final-verification](final-verification.md), including review and
   report. A plan or partial implementation is not completion when
   implementation was requested.
