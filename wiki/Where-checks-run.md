# Where checks run

A check runs where it proves the most for what it costs. The author checks each change on the machine where the change is made. Hosted runs, as GitHub Actions workflows, prove what an author's machine can't: that the project works in a clean environment, and that the default branch works as a whole. They run per period, per environment change, per release and on request, not per pull request, so hosted minutes don't grow with the number of changes.

| Check | Proves | Runs | When |
|---|---|---|---|
| Change check | The change and its consumers work with the current default branch. | Where the author works. | Before the pull request is put up for review, and on each corrected head. |
| Environment check | A change to dependencies, the toolchain or a workflow works on a clean runner. | Hosted. | On a ready pull request that changes an environment file. |
| Integration check | The default branch works as a whole. | Hosted. | On a schedule, unless the default branch's commit already passed. |
| Requested run | A branch works on a clean runner. | Hosted. | When someone starts it. |
| Delivery check | The result builds and starts where it is delivered. | Hosted, on the delivery platforms. | On a release tag. |

The project's README names the command that prepares a checkout and two checks: the change check, which covers a change and its consumers and stays fast, and the full check, which covers everything. A project without code names them with its first code change. The environment check, the integration check and a requested run all run the full check.

## What a passing check guarantees

Every merged change passed its change check with the default branch as it was when the author ran it, and every environment change passed on a clean runner. The default branch passed its full check at the last integration check.

Between integration checks, the default branch isn't guaranteed to pass. Two changes that each pass can fail together, and a status can claim more than was checked. The integration check finds both within one period, and [a failing default branch](#when-the-default-branch-fails) comes before new work in the area it affects. The project accepts this gap so that hosted minutes follow time and environment changes instead of the number of changes.

## Run the change check

The change check runs on the head merged with the current default branch, so that it checks the result of the merge and not only the branch. The merge is committed in a temporary worktree with the default branch as its first parent, as GitHub's own merge commit has it, so that tools that select tests by the last commit's changes see the change. The pushed head stays as it is, and nothing new is pushed. The result is posted on the head as a commit status named `check`. That status covers the change check and any further checks [selected for the change](Verification-and-review.md#select-checks-by-behavior); for a change to prose only, it covers the selected checks alone.

Before you start, push the head: GitHub accepts a status only for a commit it has. Posting a status needs push access, and a fine-grained token needs write permission for commit statuses.

Run these lines as one script from the branch's checkout, with the three parts in angle brackets replaced:

```sh
(
  head=$(git rev-parse HEAD) || exit 1
  gh api "repos/{owner}/{repo}/commits/$head" --silent || { echo "Push $head first." >&2; exit 1; }
  git fetch -q origin && base=$(git rev-parse origin/HEAD) && dir=$(mktemp -d) || exit 1
  trap 'git worktree remove --force "$dir"' EXIT
  git -c core.hooksPath=/dev/null worktree add -q --detach "$dir" "$base" || exit 1
  git -C "$dir" -c user.name=check -c user.email=check@invalid -c commit.gpgSign=false -c core.hooksPath=/dev/null \
    merge -q --no-ff --no-edit "$head" || exit 1
  if (cd "$dir" && <prepare> && <checks>); then state=success; else state=failure; fi
  gh api "repos/{owner}/{repo}/statuses/$head" -f state="$state" -f context=check \
    -f description="<what ran>: $state, merged with $(git rev-parse --short "$base")"
)
```

- `<prepare>` is the README's command that prepares a checkout, and `<checks>` the change check followed by any further selected checks.
- `<what ran>` names them briefly. The whole description holds at most 140 characters.
- `origin/HEAD` names the default branch. When it is missing, `git remote set-head origin --auto` sets it.
- The script works on any checked-out head that GitHub has, including a contributor's branch from a fork after `gh pr checkout`.

A merge conflict stops the script before it posts anything, and the worktree is removed. Resolve the conflict on the branch, push it and run the script again. The resolution is a new head, which needs its own review. Then record the environment and the result in the pull request, as [Prepare the change for review](Verification-and-review.md#prepare-the-change-for-review) describes.

A status belongs to the commit it names. A later push leaves it behind, so a head without a `check` status hasn't been checked. Anyone with push access can post a status, so it is a claim. The integration check confirms it within a period, and a reviewer who doubts it can [request a run](#request-a-run).

## Add the hosted checks

Add them with the change that gives the project behavior to verify. Start from this workflow, saved as `.github/workflows/integration.yml`, and fill in the lines marked `Fill in`: the schedule, the environment files, the steps that install the toolchain and the full check. Until the full check is filled in, every run fails with a message that says so.

```yaml
name: Integration

on:
  schedule:
    - cron: '17 3 * * *'  # Fill in: the cadence
  workflow_dispatch:
  pull_request:
    types: [opened, reopened, synchronize, ready_for_review]
    paths: ['.github/workflows/**']  # Fill in: also the lockfiles and toolchain files

permissions: {}

concurrency:
  group: integration-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true

jobs:
  full:
    if: ${{ !github.event.pull_request.draft }}
    runs-on: ubuntu-latest
    permissions:
      contents: read
      actions: read
      issues: write
    env:
      GH_TOKEN: ${{ github.token }}
    steps:
      # A scheduled run skips a commit that already passed. Any other result, or none, means checking it.
      - id: last
        if: github.event_name == 'schedule'
        run: |
          pass=$(gh run list -R "$GITHUB_REPOSITORY" -w "$GITHUB_WORKFLOW" -b "$GITHUB_REF_NAME" -s success -L 20 \
            --json headSha,event -q 'map(select(.event != "pull_request"))[0].headSha // ""' || true)
          echo "pass=$pass" >> "$GITHUB_OUTPUT"
          echo "skip=$([ "$pass" = "$GITHUB_SHA" ] && echo true || echo false)" >> "$GITHUB_OUTPUT"
      - if: steps.last.outputs.skip != 'true'
        uses: actions/checkout@v7
      # Fill in: the steps that install the toolchain, each with the condition above.
      - if: steps.last.outputs.skip != 'true'
        timeout-minutes: 30
        run: echo "Fill in the full check." >&2; exit 1  # Fill in: the full check
      - if: failure() && github.event_name == 'schedule'
        run: |
          if [ -n "${{ steps.last.outputs.pass }}" ]; then
            since="Since the last pass: $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/compare/${{ steps.last.outputs.pass }}...$GITHUB_SHA"
          else
            since="No passing run on record."
          fi
          body="Run: $GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID
          $since"
          open=$(gh issue list -R "$GITHUB_REPOSITORY" --state open --label defect --search 'in:title "fails its integration check"' --json number -q '.[0].number')
          if [ -n "$open" ]; then
            gh issue comment "$open" -R "$GITHUB_REPOSITORY" --body "$body"
          else
            gh issue create -R "$GITHUB_REPOSITORY" --label defect --title "The default branch fails its integration check" --body "$body"
          fi
```

- A scheduled run on a commit that already passed still bills one minute, because GitHub rounds each job up to a whole minute. While the project changes daily, run it nightly; when the project is quiet, run it weekly.
- GitHub notifies only whoever last changed the schedule line about a failed scheduled run, so the workflow records the failure as an Issue instead.
- List every file that changes the environment: lockfiles, toolchain version files and container definitions, besides the workflows. A change to a file missing from the list gets no environment check.
- For the delivery check, add a workflow of its own that runs on release tags, on each platform the project delivers to.
- Keep jobs with side effects, such as deployment, publication and signing, off pull requests.

## Request a run

When a reviewer doubts the recorded evidence, when a change depends on its environment in a way the environment files don't cover, or when a release candidate has had no integration check, start the workflow for its branch:

```sh
gh workflow run integration.yml --ref <branch>
gh run list --workflow integration.yml --event workflow_dispatch --commit <head> --limit 1
gh run watch <run-id>
```

The run checks the branch's head on a clean runner. It takes a few seconds to appear in the list. GitHub doesn't show it on the pull request, so record its result in the pull request's Checks section. `--ref` takes a branch or a tag, so to check a commit that heads neither, push a branch for it first.

## Without hosted checks

When the project has no workflow yet, or its hosted minutes are used up, a run on a fresh clone stands in for a hosted run. Clone the repository into an empty directory, check out the commit, prepare the checkout and run the full check. Record that run where the hosted run would be recorded: in the pull request's Checks section, or with the release.

## When the default branch fails

The workflow opens an Issue labeled `defect`, with the failed run and the commits since the last passing run, or comments on the one already open. Each further scheduled run checks again and comments on that Issue until the default branch passes. Treat the Issue as an urgent case and place it at the top of the soon milestone, as [Prioritize](Project-planning.md#prioritize) describes. Find the merge in that range that causes the failure, and fix forward or revert it before new work starts in the area it affects.

When a failure passes on a rerun of the same run or on a requested run, it is a defect of its own: record it in an Issue as well. Record a check that fails for a reason outside the project, such as an unavailable service, in an Issue too.

## Choose differently when the situation differs

This arrangement fits a private repository with limited hosted minutes, where changes arrive faster than anyone could wait for hosted runs. When that doesn't hold, choose differently, and record the choice and its reason on this page:

- **Public repository.** Hosted minutes on standard runners are free, and rulesets are available. Remove the `paths` filter so that every ready pull request gets the full check, and require that check in the [default-branch ruleset](GitHub-configuration.md#default-branch-ruleset). Contributors from forks can't post statuses, so a maintainer posts the `check` status for their pull requests, or the ruleset requires the full check instead. GitHub turns off scheduled workflows in a public repository after 60 days without activity; turn the workflow on again when work resumes.
- **Merge queue.** It checks each merge against the latest default branch before the merge, so the default branch passes every check the queue requires. It runs those checks again for every merge, so its minutes grow with the number of changes. It is available to public repositories owned by an organization and to private ones on GitHub Enterprise Cloud, and its workflows run on the `merge_group` event. A `check` status that an author posts on a head doesn't reach the queue's own commits, so the queue requires the full check from a workflow instead.
- **A larger minutes budget.** It pays for hosted runs on every pull request, but their cost still grows with the number of changes.
