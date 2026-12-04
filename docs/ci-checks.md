# CI checks

What each workflow in this repo checks, the attack it is there to stop, and what happens when it fails. The open pull requests labelled `demo` each trip one of these on purpose.

**How to read "required".** The ruleset on `main` requires a pull request but zero approvals and has no bypass, so the required checks *are* the review. A check that is not required gates nothing: it only reports.

| Check | Workflow | Required | Demo PR that trips it |
|---|---|---|---|
| `zizmor` | `security.yml` | Yes | #4 |
| `actionlint` | `security.yml` | Yes | #4 |
| `gitleaks` | `security.yml` | Yes | #3 |
| `dependency-review` | `security.yml` | Yes | #5 |
| `dependabot-coverage` | `dependabot-coverage.yml` | Yes | #6 |
| `scan-pr / osv-scan` | `osv-scanner-pr.yml` | Yes | #5 |
| CodeQL | Default setup, no workflow file | Yes, by alert severity | #7 |
| `osv-scanner-scheduled` | `osv-scanner-scheduled.yml` | No | none: it reports on `main` |
| `scorecard` | `scorecard.yml` | No | none: it scores the repo |
| `release` | `release.yml` | No: it runs on a tag | none: see `v0.1.0` |

## Pipeline trust: can CI itself be abused?

### zizmor
Static analysis of the workflow files for GitHub Actions security mistakes: untrusted input interpolated into a shell step (`${{ github.event.pull_request.title }}`), a missing `permissions:` block, `pull_request_target` with an untrusted checkout, credentials persisted by `actions/checkout`, unpinned actions.

**Why.** A workflow runs with the repo's token and sometimes secrets. A PR title is attacker-controlled text; if it lands in a `run:` step, it is code execution in CI. This is the most common way Actions get compromised, and CodeQL does not reliably catch it.

### actionlint
Syntax and type checking of workflow files: bad expressions, wrong event names, unknown action inputs, shellcheck on `run:` blocks.

**Why.** It finds mistakes that otherwise surface only at run time. It also guards the guards: a typo in a security workflow can make it silently check nothing.

### Action pinning (a repo setting, not a check)
The repo requires every action to be pinned to a full commit SHA. A workflow that uses `actions/checkout@v4` does not start at all (PR #4 shows this as the failed `greet` job). Dependabot moves the pins, with the version in a comment.

**Why.** A tag is a movable pointer. In the `tj-actions/changed-files` compromise a tag was repointed to malicious code, and every workflow that used the tag ran it. A SHA cannot be repointed.

## Inputs: what comes into the repo?

### gitleaks
Scans the diff and history for credentials: API keys, tokens, private keys, high-entropy secrets next to names like `api_key`.

**Why.** A secret in git history is public the moment the repo is, and removing it from the next commit does not revoke it. Catching it in the PR means the key never reaches `main`. GitHub push protection (on) blocks known provider token formats at push time; gitleaks adds generic patterns that push protection does not know. The `demo/leaked-secret` PR uses a generic key for exactly that reason.

### dependency-review
Compares the dependency graph before and after a PR and fails when it adds a dependency with a known advisory.

**Why.** It stops a vulnerable package at the moment it is introduced, using GitHub's advisory data.

### osv-scanner-pr (`scan-pr / osv-scan`)
Google's OSV-Scanner reads every lockfile in the repo and fails the PR only on vulnerabilities *the PR introduces*.

**Why.** One scanner for every ecosystem, using the OSV database, which also covers advisories GitHub's data lacks. Because it fails only on what the PR adds, it is safe to require: a newly published CVE in an old dependency cannot block unrelated work.

### osv-scanner-scheduled
The same scanner over the whole repo, on every push to `main` and every Monday. It is **not required**.

**Why.** New CVEs appear without any commit, so a PR-only scan goes blind the day after merge. It is deliberately separate: if it were required, one new advisory against an existing dependency would block every PR. Kept apart, red means "the repo has a known vulnerability", not "this change broke something". Results land in the Security tab.

### dependabot-coverage
A script that fails when the repo has a manifest (`package.json`, `Dockerfile`, `go.mod`, `*.tf` and so on) with no matching `dependabot.yml` entry, or an entry without a 7-day cooldown.

**Why.** An ecosystem with no entry is never updated and nobody notices. The cooldown keeps updates off brand-new releases, which is when most malicious versions are published and caught.

### Dependabot and `.npmrc` (settings, not checks)
Dependabot opens the update PRs, which pass through the same required checks. `.npmrc` sets `min-release-age=7` and `ignore-scripts=true`, so installs refuse a release younger than a week and never run a package's install scripts. A committed lockfile makes installs repeatable.

## Code: is what we wrote safe?

### CodeQL
GitHub's dataflow analysis, set up with default setup so there is no workflow to maintain. A ruleset rule blocks a PR that introduces a **high or critical** security alert. It gates on severity, not on a check name, because default setup generates the check names.

**Why.** It finds user input reaching a dangerous call across several functions, which pattern matching cannot. PR #7 sends a query parameter into `eval` and is stopped by a critical `js/code-injection` alert.

## Artifacts: can we prove what we shipped?

### release
Runs on a `v*.*.*` tag, as three jobs with separate permissions: **build** (read-only), **attest** (the only job allowed to request a signing identity) and **release** (the only job allowed to write the release).

**Why.** Build provenance, signed with Sigstore, records which workflow in which repo built the files from which commit, so a consumer can prove a download is not a swap. The release is created as a draft, files are attached, then it is published; immutable releases then freeze the tag and the files. Tags matching `v*.*.*` are protected from deletion and moving.

Check it yourself:

```bash
gh release verify v0.1.0 -R jsundquist/ci-demo
gh release download v0.1.0 -R jsundquist/ci-demo -p '*.tar.gz'
gh attestation verify ci-demo.tar.gz --repo jsundquist/ci-demo \
  --signer-workflow jsundquist/ci-demo/.github/workflows/release.yml
```

## Drift: do the controls stay on?

### scorecard
OpenSSF Scorecard, weekly and when branch protection changes. Not required; it grades the repo and uploads results to the Security tab.

**Why.** An outside score for the whole posture, and an early warning when a setting is weakened.

### drift-check.sh
`.github/scripts/drift-check.sh OWNER/REPO` re-reads the settings these checks depend on (ruleset, Actions settings, security features, collaborators, keys, webhooks) and exits 1 on any difference. Run by hand here.

**Why.** Every check above is only as strong as the settings that make it required. If someone turns one off, the PRs stay green and nothing complains. Try it: flip a setting with `gh api -X PATCH repos/jsundquist/ci-demo -F has_wiki=true`, run the script, see `DRIFT`, then flip it back.
