# Verification and review

Choose checks for the changed behavior and its consumers. Review is a separate, recorded step on the exact revision that will merge.

## Select checks by behavior

Identify the observable change, the responsible module, the affected consumers and the relevant failure cases. Choose checks that would detect an incorrect change. When you apply an earlier fix or a shared rule to another consumer, first check the assumption that makes it applicable there.

| Change | Starting checks | Expand when |
|---|---|---|
| Prose or navigation | Claims, links and described commands. | Software consumes the file. |
| Behavior | The affected tests and the real interaction. | Shared state, persistence, interfaces or concurrency change. |
| Interface or contract | Producer and consumer checks, including error cases. | Encoding, authorization or compatibility change. |
| Shared helper or check definition | Consumer checks and selection boundaries. | The impact cannot be bounded. |

When concurrency changes, prefer a deterministic simulation to tests that depend on timing: the simulation drives the interleavings and checks what must always hold.

Run the checks you selected before the pull request is put up for review. [Where checks run](Where-checks-run.md) explains how the change check runs and what the hosted checks add.

## Keep checks few and strong

A check exists to catch an incorrect change. Ask what must always hold for the behavior, and express it once, in the strongest form the project's language and tools offer: one that cannot pass while the behavior is wrong, at the level where a mistake would show. A check through the real boundary often says more than many checks of the parts, but not always: choose the one that would fail for the right reason.

Forms that say more than examples include:

- types that make a wrong state impossible to express;
- property tests that check a rule over generated inputs;
- conformance to a reference, such as a standard, an earlier implementation or an executable model, checked over many inputs;
- proven laws: rules that a proof checker confirms for every input, for example properties of a model proven in Lean.

Such a form replaces the example tests of a behavior only when the behavior lies entirely inside the code the form checks. Input and output, serialization, persistence and user interfaces keep checks through the real boundary.

A law or a reference moves the risk from the code to its statement, and a law that says too little passes forever. Review the statement as you would review acceptance, and keep one or two concrete examples beside it that would fail if it were vacuous. A proof that relies on an escape, such as an assumed lemma or a disabled check, proves nothing about what the escape covers: list the escapes in the pull request, and let a check fail on new ones.

Checks written to find your way through a change are scaffolding. Once the change is verified, keep those that protect the behavior from here on, and remove or disable the rest. More checks are not more safety: a suite that grows with every change gets slower and is trusted less. This doesn't lower what [Select checks by behavior](#select-checks-by-behavior) asks for.

Retire a check only once its replacement has run beside it and would have caught what it caught; a deliberately broken change shows whether it does. Review the checks as a whole when [the horizons roll forward](Project-planning.md#roll-the-horizons-forward). Early on, example tests guide work that still changes daily. Once behavior settles, fewer and stronger checks protect it.

## Establish meaningful evidence

A zero-test result or a missing prerequisite verifies nothing, so confirm that the selected tests ran. Check expected results independently of the implementation. Exercise the real boundary when mocks could hide serialization, authorization, persistence or process failures. For asynchronous behavior, observe the transition that matters, not only the final state.

## Prepare the change for review

Record the checks once, in the pull request description: the tested head, the default-branch commit it was merged with, the environment, what ran for its `check` status and the result, and any failed or unavailable check. Give test counts only for focused tests that prove the change. Lead with the problem and the resulting behavior, keep the description current, and link evidence instead of pasting logs.

## Review

Review the current head against its base. Trace the changed behavior through its state, interfaces, side effects and callers, and scale compatibility and recovery checks to the affected contract. Hold code and text to [Writing](Writing.md): a comment that explains what code does is a finding about the code. When someone who did not write the change can review it, ask them. Otherwise review it yourself as a step of its own: read the diff afresh, as a reviewer.

Confirm that the current head carries a passing `check` status. Without one, the head hasn't been checked. When you doubt the one it carries, [request a run](Where-checks-run.md#request-a-run).

Tie each finding to its location, trigger, consequence and a useful correction, and separate blockers from suggestions. Every finding gets a disposition: fixed, moved to its own Issue, or accepted with a reason. Resolve each review thread with its disposition.

Record the verdict as a pull request review on the exact head. Use an approval, or, where GitHub doesn't allow one, such as on your own pull request, a comment review that starts with `Approved`. After corrections, review the new head; an approval of an earlier head doesn't carry over. When a review finds blockers on a third head, the corrections aren't converging: before you correct further, reconsider the approach or split the change, and record the decision on the pull request.
