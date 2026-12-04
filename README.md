# ci-demo

A tiny Node app (one dependency, `ms`) whose only purpose is to show what the supply-chain **golden path** hardening does. The code is trivial. The repo settings, workflows and open pull requests are the demo.

## What is switched on

| Layer | Control | Where to see it |
|---|---|---|
| 0 Repo setup | Wiki and projects off, `SECURITY.md`, private vulnerability reporting, `CODEOWNERS`, one writer | Settings, Security tab |
| 1 Source integrity | Ruleset on `main`: PR required, **no bypass actors**, no force-push or delete, squash only | Settings, Rules |
| 2 Pipeline trust | Read-only `GITHUB_TOKEN`, actions pinned to a full SHA (enforced), fork PRs held for approval, **zizmor** and **actionlint** | `security.yml` |
| 3 Inputs | **gitleaks**, secret scanning plus push protection, lockfile, **dependency-review**, **OSV-Scanner**, Dependabot with a 7-day cooldown, `dependabot-coverage`, `.npmrc` with `ignore-scripts` and `min-release-age` | `security.yml`, `osv-scanner-*.yml`, `dependabot.yml` |
| 4 Code | **CodeQL** default setup, and a ruleset rule that blocks a PR adding a high or critical alert | Security tab |
| 5 Artifacts | Protected `v*.*.*` tags, immutable releases, build provenance (SLSA attestation) | `release.yml` |
| 6 Drift | `.github/scripts/drift-check.sh` re-checks the settings above; OpenSSF Scorecard runs weekly | `scorecard.yml` |

The review model: the ruleset needs a PR but **zero approvals and no bypass**. A solo owner cannot approve their own work, so the six required status checks are the review. Every PR, yours and Dependabot's, merges when they are green.

## Try it

```bash
git push origin main                       # rejected: repository rule violations
bash .github/scripts/drift-check.sh jsundquist/ci-demo
git tag v0.1.0 && git push origin v0.1.0   # builds, attests and publishes an immutable release
gh release verify v0.1.0 -R jsundquist/ci-demo
```

See [docs/ci-checks.md](docs/ci-checks.md) for what each check looks for and why.

Each open pull request tagged `demo` trips exactly one control. None of them can merge.
