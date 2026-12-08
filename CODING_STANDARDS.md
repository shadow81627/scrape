# Coding Standards

Rules `/code-review` enforces on the Standards axis. Violations are review findings, not suggestions.

Only rules tooling cannot enforce are listed here. Formatting, linting and types are enforced by `pnpm run check` (`format:check`, `lint`, `typecheck`) — run it before every commit.

## Principles

- SHOULD prefer the boring solution. When you find yourself explaining an abstraction, the abstraction is suspect (KISS, grug brain).
- SHOULD ship the least code that does the job. Less code is less to break, and you ain't going to need it.
- SHOULD split functions and interfaces at seams where one idea ends.
- SHOULD give domain concepts their own type instead of bare string/number stand-ins.
- SHOULD point dependencies inward: domain code imports no framework.
- SHOULD hold the line between WET and DRY: repeat a pattern until its interface is clear, then extract one helper that replaces every copy. Duplication that drifts apart is the failure either way.
- SHOULD harness-file edits (`AGENTS.md`, `CODING_STANDARDS.md`, skills, `docs/agents/`) name the session moment they fix and the check that verified the fix; untraceable edits are speculation.

## Maintainability smells

LLM-judged rules (enforced by `/code-review` and the standards review axis): each is checkable by reading the diff, not the runtime. Source: `docs/research/advanced-context-engineering.md` idea 4; added for ticket #41, landed as PR #80, pinned by `.agents/axis.test.ts` and verified by a seeded-diff run of the standards axis prompt.

- MUST no shotgun surgery — a change scattered across many files belongs at a seam that holds it together; one conceptual change fanned out through unrelated files means the abstraction is missing, so land it behind one module or type instead.
- MUST no catch-all error handling — a broad `catch` that swallows, logs-and-continues, or re-wraps without added context carries nothing; handle the error at the boundary it crosses or let it propagate.

## Single Responsibility

- One module, one reason to change. A module that reads two different concerns (e.g. parsing + I/O) splits at the seam before it grows.
- When a module needs a sentence with "and" in it to describe itself, it is doing too much.

## Strict typing

- `strict: true` is non-negotiable; no `@ts-ignore` / `@ts-expect-error` without a comment explaining why.
- No implicit `any`. Explicit `any` only at a trust boundary you can name; prefer `unknown` + narrowing.
- Mandatory return types on all exported functions and public class methods. Internal helpers may infer.
- No type assertions (`as`) to make a compile error go away. Fix the type, or narrow with a type guard.
- Discriminated unions over boolean flag pairs. Exhaustive `switch` with `never` default.

## Explicit boundaries

- Every external call (HTTP API, DB, filesystem, third-party SDK) sits behind an interface defined by this repo, not imported from the dependency.
- The boundary interface takes and returns repo-owned types, never the dependency's wire types.
- Side effects are pushed to the edges; core logic is pure and testable without mocks.

## Runtime validation

- MUST validate every runtime boundary with zod: HTTP payloads, route query params, environment variables, CLI arguments, anything arriving from outside the app. Parse before use; never trust a type that comes from outside.

## Errors

- SHOULD errors say what broke and what to do about it. "That page is already published. Unpublish it first."
- SHOULD a skip branch (`if (x === undefined) return`) carries a comment naming what the absence means — a silent early return on the critical path reads as a bug when it fires.

## Security

The full checklist lives in `skills/security-review/checks.md`; each rule here cites its checks instead of restating them.

- MUST no secret in a tracked file, a shell argument or a URL — read from the keychain or environment at the moment of use (SEC-202, SEC-505).
- MUST untrusted values parsed at their boundary before they reach a shell, an `eval` or a filesystem path (SEC-301, SEC-302, SEC-303, SEC-304).
- MUST errors and logs carry no secret, token or raw request body (SEC-305).
- SHOULD workflow permissions run least privilege with default read, and third-party actions pinned to a commit SHA (SEC-401, SEC-402).
- MUST skill, agent and `.agents/` files reviewed like code before a run rewrites them (SEC-503).
- SHOULD a new dependency wait on SEC-102 and SEC-103: lockfile in step, no known high or critical advisory, no git, tarball or URL dependency, no floating `latest`.

## Commits and PRs

- MUST commits follow Conventional Commits (`feat(scope):`, `fix:`, `docs:`, `chore:`). Subject under 72 characters (50 the style target); body carries the why, only when it isn't obvious.
- SHOULD read the branch line the pre-commit hook prints before every commit: a commit on `factory/*` joins that ticket's PR, not main (2026-10-31: two commits landed on ticket branches by not reading it).
- SHOULD `--amend` only a commit that has not been pushed yet; once the remote has it, land the correction as a follow-up commit.
- MUST a commit aborted by a hook is re-run as a fresh `git commit`; never `--amend` after an abort — HEAD never advanced, so the amend renames the previous commit (often main's tip).
- SHOULD PR bodies state what changed and why in plain sentences — no restating the diff.
- MUST no throat-clearing or signposting in agent prose: "Great question", "it's worth noting", "in summary", transitions that announce the next topic. Start at the point.
- MUST a sentence that carries no fact, step, reason, or decision gets cut (deletion test).
- SHOULD claims and numbers in prose link to their source.
- MUST review comments quote the offending line before judging it, and the judgment names the fix.
- MUST no contrast formulas ("not X, it's Y", "not just X") and no self-answered questions ("The result? A pass."). State it directly.
- SHOULD comments and prose be terse and technical, no adjectives.
- MUST say each idea once — no preview, point, then recap.
- SHOULD give the shape of a number ("~4× faster") plus what the difference changes; exact values only when the exact value is the point.
- SHOULD one-off scripts carry their why and a delete plan in the ticket; generated diffs (migrations, schema dumps) get a plain-English walkthrough in the PR body.

## File size

- Modules stay under 250 lines. Hard stop at 300.
- Rationale: agents digest a whole file per read; longer files force partial reads and lose context.
- Oversize file → split by responsibility, not by arbitrary line count.
- Data-only files are exempt (seed data, generated schema, fixtures) — a table of values is not a module to split. Add the path fragment to `EXEMPT` in `.agents/size-check.ts`.

## Tests

- MUST every behaviour change lands with a runnable test (the `test` script).
- SHOULD tests cite the ticket or acceptance criteria they guard.
- Assert behaviour through the public interface, not internals.
- One red-green slice at a time (`/tdd`): no test written after the fix for the thing it covers.
- SHOULD a test that runs clock-reading code pins the clock through its seam (`SLEEP_NOW` for `sleep-gate.sh`); a test that reads the wall clock fails by schedule (2026-11-04: the shift suite failed nightly between 21:30 and 06:30 until pinned).
