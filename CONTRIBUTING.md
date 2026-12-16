# Contributing

People and agents follow the same process. This page is the path from a bounded change to a merged pull request. The [handbook](wiki/Home.md) owns the detailed methods.

## Choose a bounded change

Search existing Issues and pull requests first, and extend the record that already owns the problem. A small, self-contained change can start directly as a pull request. Investigation and coordinated work start from an Issue with a concrete outcome and acceptance stated as observable results. [Project planning](wiki/Project-planning.md) explains horizons, selection and blocked-by dependencies.

## Prepare

1. Read the owning Issue or pull request and the relevant handbook page. Check their claims against the current source.
2. Branch from the current default branch.

## Make the change

- Keep each change and each commit cohesive. Separate mechanical moves from behavior changes.
- A change that merges must stand alone. When a part of the work waits on a decision, merge only what is complete without it.
- Stop when the acceptance is met. Record further improvement as its own Issue.
- Let names, parameters and types say what code does, and comment only what the code can't say. [Writing](wiki/Writing.md) gives the rules for code and for every record.
- Inspect a file's consumers before you move or remove it.
- Keep build output, downloaded data and credentials out of the repository. `.gitignore` covers common credential files, logs and system files. Add the patterns for the project's own build output and data, and a `!` pattern for a covered file the project must commit, such as `!.env.development` or `!tests/fixtures/ca.pem`.

## Check the change

Run the project's change check and the checks selected for the change on the head merged with the default branch, and post the result on the head as a `check` status. Add checks that would detect an incorrect change, and once the change is verified, keep only those that protect the behavior from here on. A zero-test result verifies nothing. [Verification and review](wiki/Verification-and-review.md) explains how to choose checks, and [Where checks run](wiki/Where-checks-run.md) how to run them and what the hosted checks add.

## Open the pull request

Complete the [pull request template](.github/pull_request_template.md). Lead with the problem and the resulting behavior, record the checks once, and keep the description current. Reference the Issue without a closing keyword.

## Review

Review the current head against its base. Prefer a reviewer who did not write the change. Review is a separate step even when you wrote it. Give every finding a disposition: fixed, moved to its own Issue, or accepted with a reason. Record the verdict as a review on the exact head. [Review](wiki/Verification-and-review.md#review) gives the details.

## Merge

The author merges the pull request on GitHub once a review approves the current head, its conversations are resolved and its checks pass. Use a merge commit, GitHub's default. From the command line, pin the reviewed head: `gh pr merge <number> --merge --match-head-commit <head>`. Add the `delivery: pending` label when the change still needs a deployment, build or publication. [Merge a reviewed change](wiki/Acceptance-and-delivery.md#merge-a-reviewed-change) gives the details.

## Update the Wiki

When the change affects what a handbook page explains, name the page and the rule in the pull request. After the merge, publish the Wiki change on its own: a pull request that changes only `wiki/`, or an edit of the GitHub Wiki. [Update guidance with a change](wiki/Wiki-maintenance.md#update-guidance-with-a-change) gives the steps.

## Finish

Close the Issue when its acceptance is verified, with one short comment: the merged pull request, where the verification is recorded, the remaining limits and where follow-up went. [Acceptance and delivery](wiki/Acceptance-and-delivery.md) separates merging from delivery.
