# Hydra — state

<!-- Written by /wrap at session close. Newest log entry on top; keep about five. -->

## Now

- **Shipped:** v0.4.0, published 2026-12-07 as Latest (tag `v0.4.0`), with the Mac DMG, the Linux AppImage, and the `.deb`, now the package `hydra-desktop` because Ubuntu's and Debian's own `hydra` package is THC-Hydra. It holds cache-stable requests for local servers (on `openai-completions` routes tool-call arguments are stored and resent as the server streamed them, and `dsh-compaction-tool-result-pruner` is off in the `dsh` base and the Standard, Lean, PTC, and Cordis presets, so earlier history changes only at compaction) and four fixes picked from upstream DeepSeek Harness (upstream pull requests 7527, 7570, 7768, and 7792).
- **In flight:** nothing.
- **Next:** Reproduce the reported cold prefill after every bash call on a real oMLX with 0.4.0; it was not reproduced, and 0.4.0 is not shown to fix it. On a custom route, plan mode, `/kb add`, a model switch, and an MCP server connecting mid-session replace the system message in place (most also change the tool list), so a local server reads the whole prompt again; decide whether to keep those at the end. A keyless snapshot of the exact tool-call text needs harness support, since replays bypass the pi-ai adapter. Decide what follows an oMLX memory refusal (HTTP 400 `prefill_memory_exceeded`), which fails the turn today: wait and retry, or compact. Decide how a finished background job reaches a session on a local route: today it adds a user-role notice and wakes an idle session. Bring the Web e2e expectations up to date with Hydra: `openSettings()` in `apps/web/tests/support.ts` still clicks the removed DeepSeek "Account menu", the `standard` catalog case in `apps/cli/tests/web-agent-presets.e2e.ts` lacks Hydra's own tools, and the `skill-tool-row` UI golden predates "Rewind to here". Open the 0.4.0 packages on a Mac and on an Ubuntu desktop; they were built, checksummed, and install-tested on GitHub's Ubuntu runner, not opened. The v0.3.0 release page has no warning about the `hydra` package name; v0.3.1's points to 0.4.0. On macOS the desktop app's command installer writes `/usr/local/bin/hydra`, the path where an Intel Mac's Homebrew installs THC-Hydra.

## Log

### 2026-12-07
- Published v0.4.0 as Latest, with the tag `v0.4.0` on `main`: GitHub Actions built the Mac DMG, the Linux AppImage, and the `.deb` from the release commit, the install test passed every check, and the published checksums equal the local ones.
- The build rounds found an upstream liveshare test whose fixed "live" date, 2026-11-14, had passed (its dates now follow the clock), a relative `.deb` path that apt read as a package name in the install test, and a real apt behavior: installing `hydra-desktop` while Hydra 0.3.x is installed upgrades `hydra` to THC-Hydra, so the upgrade guide and release notes remove 0.3.x first.
- A user reported a cold prefill on oMLX after every bash call. Hydra resent reasoning and text unchanged, but pi-ai serialized tool-call arguments again (`{"a": 1.0}` became `{"a":1}`), and the tool-result pruner cut earlier results in place every few tool calls near the compaction threshold. oMLX parses tool-call arguments before its chat template, so the first of these does not explain that report; its cause was not reproduced.
- Tool-call text is now stored and resent as streamed when it is strict JSON whose numbers read alike in any parser, and the pruner is off by default, with an upgrade guide for turning it back on.

### 2026-12-02
- Installing the 0.3.1 `.deb` on Ubuntu downgraded the package `hydra` from 9.5-1build3, THC-Hydra, to Hydra 0.3.1, because both use that name. Added a warning to the v0.3.1 release page.
- Renamed the `.deb` package and the Linux executable to `hydra-desktop`, with `Conflicts` and `Replaces` on `hydra (<< 1~)`, and added an install test to the Linux workflow that installs it beside THC-Hydra in both orders and, with the `takeover` input, over the published 0.3.1 `.deb`.

### 2026-11-11
- Landed four fixes picked from upstream DeepSeek Harness, each with its upstream test: "Load earlier" keeps working when the loaded page crosses a compaction, old sessions that hold version 1 or 2 subagent descriptors open again, a running goal stays active when its agent is disposed, and the Chinese label tells a goal that waits to continue from a paused one.
- Each test fails with its fix removed. The goal-round-driver README pair was corrected with them.

### 2026-11-10
- Checked the 0.3.1 provider code against a running oMLX 0.7.4.dev1 server with one Gemma model, through a recording proxy: an `incomplete_tool_call` error frame is retried and the session finishes, the custom-route `chat_template_kwargs` are accepted, and no learning-review request follows a turn.
- In every recorded session, headless and the Standard preset, the system message and the tool list stayed identical and requests were append-only, through a failed read, a failed fetch, a bash exit code 2, a call moved to the background, and the turn a finished background job starts.
- On a scripted server with `contextWindow: 32768` the tool-result pruner rewrote earlier tool results on every second or third tool call once the estimate passed 80% of the window; the first cut changed 94% of the text the server had cached.
- Landed the learning review off by default (`reviewTurns: false` in the base bundle, with its upgrade guide) and version 0.3.1, then published v0.3.1: GitHub Actions built the three packages from `0441026544`, and the published checksums equal the local ones.

### 2026-11-09
- Added the `lean` preset: the `standard` rows with the workflow, plugin-management, usage, doctor, and off-peak tool rows disabled; listed after Standard and visible with Coding Tools off; copy in all eight UI locales.
- Measured on the fake oMLX rails, first request: 45,303 → 36,905 characters of system prompt plus tool schemas (−18.5%), 37 → 33 tools; the remaining schemas are byte-identical to Standard's.
- Lean reads the clock at most hourly (`refreshIntervalMs: 3600000`), so fewer mid-turn user-role messages force a re-prefill on chat templates that drop earlier reasoning.
- Added the authored `snapshots/web/lean-preset` scenario (header class `web-lean`), the exact-catalog e2e case for `lean`, and e2e cases showing that a saved default, a stale-order preset override, and a profile's own `lean` declaration all survive the change.
