# Code review

Use for a requested review or the final review of a substantial implementation.

1. Read AGENTS.md, selected skills and the complete scoped diff, including new
   files. Identify intended behavior and affected consumers before findings.
   Read complete modified files, not only hunks.
2. Check correctness, regressions, contract compatibility, dependency boundaries,
   async lifecycle and error handling. Apply
   [security-review](../skills/security-review/SKILL.md) to input, provider,
   secret and error-exposure changes, and the react-development accessibility
   checklist to UI changes. Raise performance only with evidence.
3. Review design: single clear responsibilities, orchestration separated from
   detail, reuse of existing components and services, no speculative
   abstractions or forwarding layers, and the
   [code-readability](../skills/code-readability/SKILL.md) review signals for
   changed code. Distinguish defects the change introduced or materially
   worsened from directly relevant existing issues and unrelated debt.
4. Apply [test-quality](../skills/test-quality/SKILL.md) to regression protection
   and [verify-change](../skills/verify-change/SKILL.md) to check evidence. Verify
   documentation paths and commands match actual behavior.
5. Report actionable findings with file/line, trigger, impact, severity and evidence:
   high for broken critical behavior/security, medium for reproducible regressions,
   low for concrete maintainability issues. Mark uncertainty; avoid speculative
   architecture prescriptions and cosmetic finding lists. If none, say so and
   identify coverage limits. Review-only tasks do not authorize implementation.
6. Preserve unrelated changes and manual Git. Never stage, commit, push or create
   a pull request without explicit authorization.
