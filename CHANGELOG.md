# Changelog

All notable changes to `doctorkit-core` are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [0.1.4] - Unreleased

### Added
- `details` field on `CheckResult`/`CheckRecord`/the JSON `checks[]` entries: a plain object of structured diagnostic data (e.g. `{ command, exit_code, stdout, stderr }`). Surfaced in the JSON payload, the TAP diagnostic block, and (with `verbose: true`) printed under the check line in human output.
- `execCheck` (process): runs an arbitrary command through a shell and validates its exit code (default: must be `0`), plus optional `stdoutMatch` / `stderrMatch` regexes. The command, exit code, and captured stdout/stderr are exposed on the result's `details`.

No breaking changes — drop-in replacement for `doctorkit-core@0.1.3`.

## [0.1.3] - 2026-11-27

### Added
- `portAvailableCheck` (network): verifies that a local port is free, the opposite of `tcpCheck`. Fails with `"Port <n> is already in use"` when the port is already bound. Options: `host` (default `0.0.0.0`).
- `gitStatusCheck` (process): verifies that the git working tree is clean. Fails with the number of uncommitted changes, or if the directory isn't a git repository. Options: `cwd`.
- `fileContentCheck` (filesystem): verifies that a file matches (or doesn't match) a regex pattern, generalizing the pattern already used by `envfileVarsCheck` to any file. Options: `shouldMatch` (default `true`; set `false` to assert the pattern is absent).
- `enabled` check option on `check()`/`add()`: a boolean, or a function evaluated at run time (e.g. `enabled: () => process.env.CI === undefined`). A disabled check behaves as if it were never registered — it doesn't run, doesn't appear in results, and doesn't block dependents.
- GitHub Actions annotations: new `github_actions: true` run option emits a `::error::`/`::warning::` workflow command for every fail/warn/error check, alongside the normal human output, so failures surface as inline annotations on the PR diff. `fail`/`error` checks emit `::error::`, `warn` checks emit `::warning::`. Ignored when combined with `json`, `junit_xml`, or `tap`.
- Markdown output: new `markdown: true` run option emits a Markdown results table instead of human output, suitable for a PR comment body. `markdown_file` writes the same table to a file independently of the stdout format, pairing naturally with GitHub's `$GITHUB_STEP_SUMMARY`.
- `summary.total`: `RunSummary` and the JSON payload now expose `total` (`ok + warn + fail + skipped`), alongside the `error` field added in v0.1.2.

No breaking changes — drop-in replacement for `doctorkit-core@0.1.2`.

## [0.1.2] - 2026-09-21

### Added
- `sslCertCheck` (network): verifies TLS certificate validity and upcoming expiry. Returns `warn` when expiry is within `minDaysRemaining` days (default 14), `fail` if already expired. Options: `port` (default 443), `minDaysRemaining`.
- `diskSpaceCheck` (filesystem): verifies available disk space using Node's built-in `fs.statfsSync`. Fails when free space falls below `minFreeGb` (default 1 GB). Defaults to the home directory. Options: `minFreeGb`.
- TAP version 13 output: new `tap: true` run option emits TAP v13, consumable by any compatible reporter (`tap-spec`, Jest TAP reporter, etc.). Test lines use the tag/check-name format. Skipped checks include a `# SKIP` directive, failed/warn checks include a YAML diagnostic block.
- `RunSummary.error`: new field that counts checks that threw an unexpected exception, separately from `summary.fail`. Additive change — `summary.fail` behaviour is unchanged.
- `total_ms` in JSON output: the JSON payload now exposes `total_ms` (total wall-clock time in ms), matching what `runDetailed()` already returned.

### Fixed
- All import examples in the README and the `doctorkit init` generated file now correctly use `"doctorkit-core"` instead of `"doctorkit"`.
- `engines.node` updated to `>=18.15.0` (minimum required for `fs.statfsSync`).

## [0.1.1] - 2026-09-15

### Changed
- Package renamed to `doctorkit-core`. The original npm name `doctorkit` was already taken. The package was first renamed to `@r-seize/doctorkit` and is now published as `doctorkit-core` (no scope, simpler to install): `npm install doctorkit-core`.

### Fixed
- Corrected repository URL in `package.json`.
- Fixed CI publish workflow to trigger on release edited and support manual dispatch.
- Loosened timeout duration assertion to reduce flakiness on slow CI runners.

## [0.1.0] - 2026-07-30

### Added
- Health-check engine for CLI tools. Declare checks, get structured diagnostics with zero dependencies.
- Check registration: `doctor.check()` (decorator-style) and `doctor.add()` (programmatic, for loops).
- Dependency chains: `depends_on` cascade-skips downstream checks when a dependency fails.
- Wave-based parallel execution: DAG scheduling respecting dependencies, configurable with `max_concurrency`.
- Per-check timeouts and retries: abandon hanging checks cleanly.
- Slow check detection: flag passing checks that take too long (global or per-check threshold).
- Human, JSON, and JUnit XML output: human output for terminals, JSON/XML for CI pipelines.
- File output: `json_file` / `junit_file` write results to files independently of stdout format.
- Fix callbacks: register repair functions that run automatically on `run({ fix: true })`.
- `runDetailed()`: returns a structured `RunResult` instead of a bare exit code, for programmatic use.
- Built-in check library: `env`, `filesystem`, `network`, `process` factories with zero extra dependencies.
- `doctorkit init`: scans your project and generates a starter `doctor.ts`.

[0.1.3]: https://github.com/r-seize/doctorkit-ts/releases/tag/v0.1.3
[0.1.2]: https://github.com/r-seize/doctorkit-ts/releases/tag/v0.1.2
[0.1.1]: https://github.com/r-seize/doctorkit-ts/releases/tag/v0.1.1
[0.1.0]: https://github.com/r-seize/doctorkit-ts/releases/tag/v0.1.0
