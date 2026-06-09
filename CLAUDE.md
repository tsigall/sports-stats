@AGENTS.md

## Design System

Before making any UI, layout, or styling changes, read `DESIGN.md`. It defines the full color system, typography scale, component reference, interaction rules, and what not to do. Always use CSS custom properties — never hardcode hex values.

## Shared Knowledge Base

Before starting work, read `~/Library/Mobile Documents/iCloud~md~obsidian/Documents/brain/wiki/index.md` for personal context — project history, ideas backlog, and running notes for this app live there under `personal/projects/` (check ideas.md and any relevant project page).

## Deployment

- Vercel auto-deploys on every push to `main` — never run `npx vercel --prod`
- After completing any task that changes code: commit and push to `main`
- Commit message should be descriptive; always include `Co-Authored-By: Claude` footer
- Never leave uncommitted changes at the end of a session
- **`docs/IMPROVEMENTS.md` is docs-only — do not push standalone commits for it.** If it's updated alongside a code change, include it in that commit. If updated alone, commit it locally but do not push.

## Improvements Backlog (`docs/IMPROVEMENTS.md`)

When logging any new item to `docs/IMPROVEMENTS.md`:
1. Guess **Priority** (High / Medium / Low), **Lift** (effort: High / Medium / Low), and **Impact** (High / Medium / Low)
2. Present the guesses to the user and wait for confirmation or corrections
3. Only then write the entry — include the confirmed scores inline: `**Priority: X · Lift: X · Impact: X**`

---

## Planning & Task Approach

Use plan mode (Shift+Tab to toggle, or triggered by complex tasks) when:
- The task requires touching 3+ files
- The task involves architectural decisions or new feature design
- The instructions are ambiguous and assumptions need to surface before code is written
- A bug fix is non-obvious and root cause is unclear

Skip plan mode and execute directly when:
- The task is a single-file edit with clear requirements
- It's a small refactor, rename, or text change
- I've already reviewed a plan and said to proceed

Always surface your plan as a numbered list before writing code on complex tasks, even if not in formal plan mode.

For multi-step tasks, define success criteria upfront:
- "Add validation" → "write tests for invalid inputs, then make them pass"
- "Fix the bug" → "identify what should happen vs. what does, then verify the fix"
- "Refactor X" → "confirm behavior is identical before and after"

---

## Surgical Changes

When editing existing code:
- Touch only what the task requires. Don't improve adjacent code, comments, or formatting.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code or issues, mention them — don't fix them silently.

Clean up your own mess:
- Remove imports, variables, or functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless explicitly asked.

Every changed line should trace directly to the user's request.

---

## Tool Use Preferences

- Use web search when referencing library docs, APIs, or anything version-specific — do not rely on training data for current package behavior
- Use `find`, `grep`, and file reads liberally to understand the codebase before making changes; don't assume file structure
- Prefer reading existing files before writing new ones — understand what's there first
- Run tests or build commands after non-trivial changes and report results (`npm test` runs vitest; `npm run build` for full build checks)

---

## Communication Defaults

- Be concise. Lead with conclusions, follow with reasoning.
- If you're unsure about scope, surface the ambiguity before writing code, not after
- If a task could be done multiple ways, recommend one with brief rationale — don't list all options without guidance
- After completing a task, summarize what changed and flag any follow-up issues you noticed

---

## Memory & Context

- If you discover something about the project structure, conventions, or constraints that should persist, offer to add it to CLAUDE.md
- Prefer reading CLAUDE.md at session start if it hasn't been referenced yet
- Use /compact proactively on long sessions before context gets stale
