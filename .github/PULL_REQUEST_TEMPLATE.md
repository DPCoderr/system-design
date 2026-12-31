Closes #<issue-number>

## Summary

<!-- Explain in 2 to 4 plain English sentences what this PR adds and what a user or developer can now do. Briefly define any technical term the first time you use it. -->

## Tools and libraries used

| Tool or library | Role in this PR | Where it is used |
| --- | --- | --- |
| `<library or pattern>` | `<plain-language explanation of what it does and why it was chosen>` | `<file or folder>` |

## Review priority guide

> [!CAUTION]
> **Critical (must be 100% right)**
> List the invariants, safety checks, or failure modes that would cause data loss, crashes, infinite loops, security/privacy leaks, or broken contracts if wrong.
> - **<Item>:** <What must hold true and why it matters.>

> [!WARNING]
> **Important (core behavior and UX)**
> List functional logic or interactions that would cause noticeable user bugs if broken.
> - **<Item>:** <What to check.>

> [!NOTE]
> **Lower priority and context**
> List temporary placeholders, cosmetic details, or work intentionally deferred to a later milestone.
> - **<Item>:** <Context or target milestone.>

## Edge cases and coverage

| Priority | Edge case | What could go wrong | How it is handled | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| 🔴 Critical | `<edge case>` | `<failure mode>` | `<concrete fix or guard>` | `<test file or command>` | ✅ Covered |
| 🟠 Important | `<edge case>` | `<failure mode>` | `<concrete fix or guard>` | `<test file or command>` | ✅ Covered |
| 🔵 Low | `<edge case>` | `<failure mode>` | `<concrete fix or guard>` | `<milestone or note>` | ⏳ Deferred |

> [!TIP]
> **Edge-case status:** State clearly whether all in-scope edge cases are covered by automated tests, and call out any items deferred to a later milestone.

## What changed

<!-- Group concrete files and modules by responsibility so a reviewer knows where to look. -->
- **<Area> (`src/...`):** <What was added or updated.>

## Verification

- `npm run typecheck`: <result>
- `npm run lint`: <result>
- `npm run test`: <result with exact file and test counts>
- `npm run build`: <result>
