# Glossary

| Term | Meaning |
|---|---|
| Acceptance | Observable results that show an outcome is reached. An Issue closes when they are verified. |
| Change check | The project's fast check for a change and its consumers, run by the author on the head merged with the default branch. Its result, with any further checks selected for the change, is the `check` status on the head. See [Run the change check](Where-checks-run.md#run-the-change-check). |
| Delivery | The result reached its delivery path, with evidence. Merging is not delivery; see [Acceptance and delivery](Acceptance-and-delivery.md). |
| Disposition | The recorded decision about an Issue or a review finding: placed, linked, postponed, closed, kept open, fixed or accepted, each with its reason. |
| Exact head | The specific commit a review covers. A merge uses that commit, and a later push needs a new review. |
| Full check | The project's complete check. The environment check, the integration check and requested runs all run it on a clean runner. |
| Grooming | The routine that keeps the handbook relevant and connected. See [Groom the Wiki](Wiki-maintenance.md#groom-the-wiki). |
| Handed off | The Issue or pull request owns execution. It says nothing about delivery. |
| Horizon | A milestone that groups work by when it should happen: soon, after, later or some time. See [Choose a horizon](Project-planning.md#choose-a-horizon). |
| Integration check | The hosted run of the full check on the default branch, on a schedule. See [What a passing check guarantees](Where-checks-run.md#what-a-passing-check-guarantees). |
| Kept open | An Issue left open on purpose, with the reason in a comment. |
| Law | A rule that must always hold, stated once and proven for every input. See [Keep checks few and strong](Verification-and-review.md#keep-checks-few-and-strong). |
| Outcome | One concrete problem to solve or result to reach, owned by an Issue or a small pull request. |
| Ready | Bounded acceptance, known checks and satisfied dependencies. Ready does not authorize implementation outside the selected horizon. |
| Requested run | A hosted run of the full check on a branch, started by someone who wants a clean result. See [Request a run](Where-checks-run.md#request-a-run). |
| Routine | A recurring pass that keeps records healthy, run separately from ordinary work at a pace set by throughput. |
| Triage-refinement | The routine that sorts, researches, connects and prepares Issues. See [Triage and refinement](Triage-and-refinement.md). |
