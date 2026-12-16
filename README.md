# dna-template

A starting point for projects that people, agents or both develop. It holds no product code. It holds the process: where each kind of information lives, how work moves from an idea to a delivered result, and the routines that keep the records healthy.

GitHub carries the process: Issues, pull requests, milestones, a planning Project, a default-branch ruleset and a Wiki. Any person, agent or orchestration can read it there and work with it directly in GitHub. The template names no roles and adds no tools. The process says what each step must leave behind, not who takes it.

## What a project gets

- **Information homes.** The past lives in Issues, the Wiki and Releases; the present in pull requests; the future in the planning Project and milestones. [Information homes](wiki/Information-homes.md) explains them.
- **Planning horizons from the start.** `0.0.1` soon, `0.0.2` after, `0.1.x` later, `1.x.x` some time. See [Project planning](wiki/Project-planning.md).
- **Recorded steps.** Review on the exact head, merges through GitHub, and Issues closed deliberately once acceptance is verified.
- **Checks that don't grow with throughput.** Authors check each change where they make it; hosted runs check the environment and the default branch as a whole, per period. See [Where checks run](wiki/Where-checks-run.md).
- **Routines.** [Triage and refinement](wiki/Triage-and-refinement.md) and [Wiki grooming](wiki/Wiki-maintenance.md#groom-the-wiki), at a cadence that follows throughput.
- **A handbook.** The repository's GitHub Wiki when it is available, otherwise the `wiki/` folder, which is treated like a separate Wiki repository.

The `dna/` folder exists only until setup. Setup configures GitHub, replaces this README with the project's own and removes `dna/`, so the project keeps no template code.

## Start a project

You need Git, the GitHub CLI signed in with the `repo` and `project` scopes, and Python 3.11 or later.

1. Create a repository from this template, with **Use this template** on GitHub or:

   ```sh
   gh repo create <owner>/<name> --template Marc-Paul/dna-template --private --clone
   ```

2. Fill the `{{...}}` values in `dna/setup.toml` and review its other decisions: the horizons, the planning Project's title, and the handbook's storage.
3. To keep the handbook in the GitHub Wiki, create the Wiki's first page in the browser now. GitHub creates the Wiki's Git repository only with that page, and setup then seeds it from `wiki/`. Without it, the `wiki/` folder stays the handbook. The GitHub Wiki needs a public repository or a paid plan.
4. Preview setup from the repository root with `python3 dna/setup.py`. Nothing changes.
5. Run `python3 dna/setup.py --apply`. It configures the repository, labels, horizon milestones and the planning Project, seeds the GitHub Wiki when it holds the handbook, and reads the configuration back. It then replaces this README, removes `dna/`, commits the result as `Set up <name> from dna-template`, with the template commit it came from and the readback in the message, and pushes it to the default branch. Finally it creates the default-branch ruleset, which blocks direct pushes from then on. Until the push, setup can run again.
6. Record the first outcomes as Issues and triage them onto the horizons.

[GitHub configuration](wiki/GitHub-configuration.md) describes what setup configures, so that it can be checked or restored in GitHub's settings.

## Improve the template

The process files come from this template: CONTRIBUTING, AGENTS, the pull request and Issue templates, `.gitattributes`, `.gitignore`, and the handbook pages in `wiki/`. Improve them here for the projects created afterwards. From setup on, a project owns its copies and changes them like any other file, with its reasons. A template change reaches an existing project only when that project adopts it in a pull request of its own; the setup commit names the template commit the project started from.

Check a template change with `python3 dna/test_template.py`, which is both its change check and its full check. It needs no preparation. It confirms that every relative link and heading anchor resolves with its exact letter case, that setup rewrites the handbook's links and the horizons its pages name, and that the change check posts the status the ruleset requires. For a change to `dna/setup.py`, also compare the setup preview before and after, in a checkout whose `dna/setup.toml` is filled.
