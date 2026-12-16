# Writing

This page says how the project writes code and its comments, Issues, pull requests, reviews, commit messages and handbook pages. People and agents act on what these say, so each fact is stated once, in [its home](Information-homes.md), as plainly as it can be.

## Make code explain itself

The code is the one home for what it does. A comment that restates what the code does is a second copy: the copy drifts without failing a check, and readers, agents most of all, trust the comment instead of reading the code. The aim is fewer comments, not more.

- Let names, parameters and types say what a function does, takes and returns. A reader should understand a call without opening the function or reading a comment.
- When code seems to need a comment about what it does, change the code: rename, extract the step, return a value instead of setting shared state, or model the states it handles.
- Comment only what the code can't say: a reason, a fact about something outside the code, or a contract or invariant that no type or check expresses. Documentation comments count as comments.
- Turn a stated constraint, such as "must" or "do not remove", into a type, assertion, test or lint where the project's tools can express it, then remove the comment. [Keep checks few and strong](Verification-and-review.md#keep-checks-few-and-strong) describes the forms that say more than examples.

## Write for the reader

A reader acts on what a record says, so each sentence states one claim precisely enough to act on.

- Lead with the purpose or the result.
- Name who or what acts, the action and what it affects. Give each pronoun one clear referent, and put each qualifier beside what it limits.
- Use plain words, active verbs and one term per concept. Define an unfamiliar term in the [Glossary](Glossary.md), and preserve exact identifiers, commands and paths.
- Put conditions before the actions they govern.
- Keep facts, interpretations and proposals apart, and keep the uncertainty that would change what a reader does.
- Link to a fact's home instead of restating it. Once a point is clear, stop.
- Use paragraphs for explanations, numbered steps for procedures and tables for comparisons.

Handbook pages and code comments describe current behavior, without change wording such as "now" or "new". Pull requests and commit messages describe the change, and Git history keeps it.
