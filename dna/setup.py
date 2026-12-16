#!/usr/bin/env python3
"""Set up a project created from dna-template, then remove the template material.

Run it from the root of a clone of the new repository, on the default branch:

    python3 dna/setup.py            # preview every step; nothing changes
    python3 dna/setup.py --apply    # make the changes

With --apply, setup makes the changes the preview lists; the README's "Start a project" summarizes them.

Afterwards the repository holds no template code. Until it pushes its commit, setup can run again.
It needs Git, the GitHub CLI signed in with the repo and project scopes, and Python 3.11.
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote

if sys.version_info < (3, 11):
    sys.exit("Setup needs Python 3.11 or later.")

import tomllib  # noqa: E402

DNA = Path(__file__).resolve().parent
ROOT = DNA.parent
WIKI = ROOT / "wiki"
PLACEHOLDER = re.compile(r"\{\{[^{}]+\}\}")
RULESET = "Default branch"
CHECK_STATUS = "check"
HANDBOOK_HORIZONS = ("0.0.1", "0.0.2", "0.1.x", "1.x.x")
GH_CREDENTIAL = ["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"]
LS_REMOTE_NO_MATCHING_REFS = 2
# A page link in the folder form (Page.md or Page.md#anchor), inline or as a reference definition.
PAGE_LINK = re.compile(r"(\]\(\s*<?|^\s{0,3}\[[^\]]+\]:\s*<?)([A-Za-z0-9_][A-Za-z0-9-]*)\.md(#[^)\s>]*)?", re.MULTILINE)
REPO_WIKI_LINK = re.compile(r"\]\((?:\./)?wiki/([A-Za-z0-9_][A-Za-z0-9-]*)\.md(#[^)\s]*)?\)")


class CommandError(Exception):
    def __init__(self, args, result):
        output = (result.stderr or result.stdout).strip().removeprefix("gh: ")
        self.detail = output or f"exit code {result.returncode}, no message"
        super().__init__(f"{' '.join(args)} failed ({result.returncode}): {self.detail}")

    def summary(self):
        return self.detail.splitlines()[0][:160]


def run(args, *, input=None, check=True, cwd=ROOT):
    # Never wait for a credential prompt: a missing credential is a failed command.
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}
    result = subprocess.run(args, input=input, capture_output=True, text=True, cwd=cwd, env=env)
    if check and result.returncode != 0:
        raise CommandError(args, result)
    return result


def git(*args, input=None, cwd=ROOT):
    return run(["git", *args], input=input, cwd=cwd).stdout.strip()


def gh(*args, input=None):
    return run(["gh", *args], input=input).stdout


def gh_json(*args):
    output = gh(*args)
    return json.loads(output) if output.strip() else None


def api(path, method="GET", body=None, paginate=False):
    args = ["api", "-X", method, path, "-H", "Accept: application/vnd.github+json"]
    if paginate:
        args += ["--paginate", "--slurp"]
    if body is not None:
        args += ["--input", "-"]
    output = gh(*args, input=json.dumps(body) if body is not None else None)
    if not output.strip():
        return None
    data = json.loads(output)
    if paginate:
        return [item for page in data for item in (page if isinstance(page, list) else [page])]
    return data


def graphql(query, **variables):
    payload = {"query": query, "variables": variables}
    data = json.loads(gh("api", "graphql", "--input", "-", input=json.dumps(payload)))
    if data.get("errors"):
        raise RuntimeError("; ".join(error["message"] for error in data["errors"]))
    return data["data"]


def unfilled_placeholders(value):
    if isinstance(value, str):
        return PLACEHOLDER.findall(value)
    if isinstance(value, dict):
        return [found for item in value.values() for found in unfilled_placeholders(item)]
    if isinstance(value, list):
        return [found for item in value for found in unfilled_placeholders(item)]
    return []


def load_config():
    with open(DNA / "setup.toml", "rb") as handle:
        config = tomllib.load(handle)
    unfilled = unfilled_placeholders(config)
    if unfilled:
        raise SystemExit("Fill dna/setup.toml first: " + ", ".join(unfilled))
    if len(config["planning"]["horizons"]) != 4:
        raise SystemExit("dna/setup.toml: planning.horizons needs four milestones: soon, after, later, some time.")
    if config["wiki"]["mode"] not in ("auto", "native", "folder"):
        raise SystemExit(f"dna/setup.toml: wiki.mode must be auto, native or folder, not {config['wiki']['mode']!r}.")
    return config


def wiki_url(name):
    return f"https://github.com/{name}.wiki.git"


def wiki_reachable(name):
    result = run(["git", *GH_CREDENTIAL, "ls-remote", "--exit-code", wiki_url(name)], check=False)
    return result.returncode in (0, LS_REMOTE_NO_MATCHING_REFS)


class Context:
    def __init__(self, config):
        self.config = config
        self.repo = gh_json("repo", "view", "--json", "nameWithOwner,owner,url,isTemplate,defaultBranchRef")
        self.name = self.repo["nameWithOwner"]
        self.owner = self.repo["owner"]["login"]
        self.default_branch = self.repo["defaultBranchRef"]["name"]
        self.horizons = config["planning"]["horizons"]
        self.project_title = config["planning"]["project_title"] or f"{config['project']['name']} planning"
        mode = config["wiki"]["mode"]
        if mode == "auto":
            mode = "native" if not WIKI.is_dir() or wiki_reachable(self.name) else "folder"
        self.wiki_mode = mode
        # Set by wiki_area: whether the handbook's home is ready for the wiki/ folder to go.
        self.wiki_ready = mode == "folder"
        # Problems an area found that stop setup before it changes the repository's files.
        self.blockers = []


def settings(ctx, apply):
    # wiki/GitHub-configuration.md describes these settings and their reasons.
    desired = {
        "allow_merge_commit": True,
        "allow_squash_merge": True,
        "allow_rebase_merge": False,
        "merge_commit_title": "PR_TITLE",
        "merge_commit_message": "PR_BODY",
        "delete_branch_on_merge": True,
        "has_issues": True,
        "has_projects": True,
        "has_wiki": ctx.wiki_mode == "native",
    }
    current = api(f"repos/{ctx.name}")
    differences = {key: value for key, value in desired.items() if current.get(key) != value}
    if not differences:
        return ["Repository settings: ok."]
    changes = ", ".join(f"{key} → {str(value).lower()}" for key, value in differences.items())
    if apply:
        api(f"repos/{ctx.name}", "PATCH", differences)
    return [f"Repository settings: {'set' if apply else 'would set'} {changes}."]


def labels(ctx, apply):
    desired = {label["name"]: label for label in ctx.config["labels"]}
    listed = gh_json("label", "list", "--repo", ctx.name, "--limit", "500", "--json", "name,color,description")
    current = {label["name"]: label for label in listed}
    lines = []
    for name, label in desired.items():
        existing = current.get(name)
        args = ["--repo", ctx.name, "--color", label["color"], "--description", label["description"]]
        if existing is None:
            lines.append(f"Label {name!r}: {'created' if apply else 'would create'}.")
            if apply:
                gh("label", "create", name, *args)
        elif existing["color"].lower() != label["color"].lower() or (existing["description"] or "") != label["description"]:
            lines.append(f"Label {name!r}: {'updated' if apply else 'would update'} color and description.")
            if apply:
                gh("label", "edit", name, *args)
    for name in sorted(set(current) - set(desired)):
        used = api("search/issues?q=" + quote(f'repo:{ctx.name} label:"{name}"', safe=""))["total_count"]
        if used:
            lines.append(f"Label {name!r}: kept, {used} Issues or pull requests use it.")
        else:
            lines.append(f"Label {name!r}: {'removed' if apply else 'would remove'} (unused, not in the process).")
            if apply:
                gh("label", "delete", name, "--repo", ctx.name, "--yes")
    return lines or ["Labels: ok."]


def milestones(ctx, apply):
    existing = {milestone["title"] for milestone in api(f"repos/{ctx.name}/milestones?state=all&per_page=100", paginate=True)}
    missing = [title for title in ctx.horizons if title not in existing]
    if not missing:
        return ["Horizon milestones: ok."]
    if apply:
        for title in missing:
            api(f"repos/{ctx.name}/milestones", "POST", {"title": title})
    return [f"Horizon milestones: {'created' if apply else 'would create'} {', '.join(missing)}."]


def actions(ctx, apply):
    current = api(f"repos/{ctx.name}/actions/permissions/workflow")
    desired = {"default_workflow_permissions": "read", "can_approve_pull_request_reviews": False}
    if all(current.get(key) == value for key, value in desired.items()):
        return ["Actions permissions: ok."]
    if apply:
        api(f"repos/{ctx.name}/actions/permissions/workflow", "PUT", desired)
    return [f"Actions permissions: {'set' if apply else 'would set'} workflows to read-only by default and unable to approve pull requests."]


PROJECT_QUERY = """
query($id: ID!) {
  node(id: $id) {
    ... on ProjectV2 {
      items(first: 1) { totalCount }
      repositories(first: 50) { nodes { nameWithOwner } }
      views(first: 50) { nodes { id name layout filter } }
      fields(first: 50) {
        nodes {
          ... on ProjectV2FieldCommon { id name }
          ... on ProjectV2SingleSelectField { options { id name } }
        }
      }
    }
  }
}"""


def find_planning_project(ctx):
    projects = gh_json("project", "list", "--owner", ctx.owner, "--format", "json", "--limit", "100")["projects"]
    return next((project for project in projects if project["title"] == ctx.project_title and not project.get("closed")), None)


def planning_project(ctx, apply):
    title = ctx.project_title
    try:
        found = find_planning_project(ctx)
    except CommandError as error:
        ctx.blockers.append("Give the GitHub CLI the project scope: gh auth refresh -s project")
        return [f"Planning Project: not readable ({error.summary()})."]
    if not found:
        if not apply:
            return [f"Planning Project {title!r}: would create it under {ctx.owner}, link it to {ctx.name}, and set its fields and views."]
        created = gh_json("project", "create", "--owner", ctx.owner, "--title", title, "--format", "json")
        lines = [f"Planning Project {title!r}: created ({created['url']})."]
        number, project_id = created["number"], created["id"]
    else:
        lines = []
        number, project_id = found["number"], found["id"]

    state = graphql(PROJECT_QUERY, id=project_id)["node"]
    if ctx.name not in {repo["nameWithOwner"] for repo in state["repositories"]["nodes"]}:
        lines.append(f"Planning Project: {'linked to' if apply else 'would link to'} {ctx.name}.")
        if apply:
            gh("project", "link", str(number), "--owner", ctx.owner, "--repo", ctx.name)
    fields = {field["name"]: field for field in state["fields"]["nodes"] if field}
    items = state["items"]["totalCount"]
    board = ctx.config["board"]
    lines += _select_field(apply, project_id, fields, "Status", board["status_options"], items)
    lines += _select_field(apply, project_id, fields, "Priority", board["priority_options"], items)
    lines += _views(ctx, apply, project_id, state["views"]["nodes"])
    return lines or [f"Planning Project {title!r}: ok."]


def _select_field(apply, project_id, fields, name, options, item_count):
    field = fields.get(name)
    wanted = [option["name"] for option in options]
    if field is None:
        if apply:
            graphql(
                "mutation($input: CreateProjectV2FieldInput!) { createProjectV2Field(input: $input) { clientMutationId } }",
                input={"projectId": project_id, "dataType": "SINGLE_SELECT", "name": name, "singleSelectOptions": options},
            )
        return [f"Project field {name}: {'created' if apply else 'would create'} with {', '.join(wanted)}."]
    current = [option["name"] for option in field.get("options", [])]
    if current == wanted:
        return []
    if item_count and set(current) - set(wanted):
        return [f"Project field {name}: options are {', '.join(current)}; the process uses {', '.join(wanted)}. The Project has items, so change them by hand."]
    if apply:
        ids = {option["name"]: option["id"] for option in field.get("options", [])}
        # Keeping an existing option's ID keeps automations that set it, such as "Done".
        with_ids = [{**option, "id": ids[option["name"]]} if option["name"] in ids else option for option in options]
        graphql(
            "mutation($input: UpdateProjectV2FieldInput!) { updateProjectV2Field(input: $input) { clientMutationId } }",
            input={"fieldId": field["id"], "singleSelectOptions": with_ids},
        )
    return [f"Project field {name}: {'set' if apply else 'would set'} options {', '.join(wanted)}."]


def _views(ctx, apply, project_id, existing):
    by_name = {view["name"]: view for view in existing}
    spare = by_name.get("View 1") if len(existing) == 1 else None
    lines = []
    for view in ctx.config["board"]["views"]:
        name, layout, view_filter = view["name"], view["layout"], view["filter"].replace("{soon}", ctx.horizons[0])
        kind = layout.split("_")[0].lower()
        current = by_name.get(name)
        if current and current["layout"] == layout and (current["filter"] or "") == view_filter:
            continue
        if not apply:
            lines.append(f"Project view {name!r}: would {'update' if current else 'create'} ({kind}, filter {view_filter}).")
            continue
        try:
            if current is None and spare is not None and spare["layout"] == layout:
                current, spare = spare, None  # Reuse the new Project's default view instead of leaving it beside the process views.
            if current is None:
                current = graphql(
                    "mutation($input: CreateProjectV2ViewInput!) { createProjectV2View(input: $input) { projectV2View { id } } }",
                    input={"projectId": project_id, "name": name, "layout": layout},
                )["createProjectV2View"]["projectV2View"]
            graphql(
                "mutation($input: UpdateProjectV2ViewInput!) { updateProjectV2View(input: $input) { clientMutationId } }",
                input={"viewId": current["id"], "name": name, "layout": layout, "filter": view_filter},
            )
            lines.append(f"Project view {name!r}: set (filter {view_filter}).")
        except (RuntimeError, CommandError) as error:
            lines.append(f"Project view {name!r}: create it by hand ({kind}, filter {view_filter}); the API refused: {str(error)[:140]}.")
    return lines


def with_configured_horizons(text, horizons):
    names = {f"`{old}`": f"`{new}`" for old, new in zip(HANDBOOK_HORIZONS, horizons) if old != new}
    if not names:
        return text
    # One pass, so that a configured name that equals another default is not replaced again.
    return re.sub("|".join(re.escape(name) for name in names), lambda match: names[match.group(0)], text)


def handbook_text(path, horizons):
    return with_configured_horizons(path.read_text(encoding="utf-8"), horizons)


def with_native_page_links(text):
    return PAGE_LINK.sub(lambda match: f"{match.group(1)}{match.group(2)}{match.group(3) or ''}", text)


def wiki_area(ctx, apply):
    if ctx.wiki_mode == "folder":
        return ["Wiki: the wiki/ folder holds the handbook; the GitHub Wiki stays off."]
    if not WIKI.is_dir():
        ctx.wiki_ready = True
        return ["Wiki: the GitHub Wiki holds the handbook."]
    if not wiki_reachable(ctx.name):
        ctx.blockers.append(f"Create the GitHub Wiki's first page at {ctx.repo['url']}/wiki, or set wiki.mode to folder.")
        return ["Wiki: the GitHub Wiki has no Git repository yet."]
    with tempfile.TemporaryDirectory(prefix="dna-wiki-") as directory:
        clone = Path(directory)
        run(["git", *GH_CREDENTIAL, "clone", "-q", wiki_url(ctx.name), directory])
        wanted = {path.name: with_native_page_links(handbook_text(path, ctx.horizons)) for path in sorted(WIKI.glob("*.md"))}
        present = {path.name: path.read_text(encoding="utf-8") for path in clone.glob("*.md")}
        if all(present.get(name) == text for name, text in wanted.items()):
            ctx.wiki_ready = True
            return ["Wiki: the GitHub Wiki holds the handbook pages."]
        unexpected = sorted(name for name in present if name != "Home.md" and present[name] != wanted.get(name))
        if unexpected:
            ctx.blockers.append("Merge the wiki/ pages into the GitHub Wiki by hand, or remove its other pages.")
            return [f"Wiki: the GitHub Wiki already has other pages ({', '.join(unexpected)})."]
        if not apply:
            return [f"Wiki: would seed the GitHub Wiki with {len(wanted)} pages from wiki/."]
        for name, text in wanted.items():
            (clone / name).write_text(text, encoding="utf-8")
        git("add", "-A", cwd=clone)
        git("commit", "-q", "-m", "Seed the handbook from dna-template", cwd=clone)
        run(["git", *GH_CREDENTIAL, "push", "-q", "origin", "HEAD"], cwd=clone)
    ctx.wiki_ready = True
    return [f"Wiki: seeded the GitHub Wiki with {len(wanted)} pages."]


AREAS = [settings, labels, milestones, actions, planning_project, wiki_area]


def ruleset_body():
    # wiki/GitHub-configuration.md describes these rules and their reasons.
    return {
        "name": RULESET,
        "target": "branch",
        "enforcement": "active",
        "conditions": {"ref_name": {"include": ["~DEFAULT_BRANCH"], "exclude": []}},
        "rules": [
            {"type": "deletion"},
            {"type": "non_fast_forward"},
            {
                "type": "required_status_checks",
                "parameters": {
                    "strict_required_status_checks_policy": False,
                    "required_status_checks": [{"context": CHECK_STATUS}],
                },
            },
            {
                "type": "pull_request",
                "parameters": {
                    "required_approving_review_count": 0,
                    "dismiss_stale_reviews_on_push": True,
                    "require_code_owner_review": False,
                    "require_last_push_approval": False,
                    "required_review_thread_resolution": True,
                },
            },
        ],
    }


def ruleset(ctx, apply):
    try:
        existing = [item for item in api(f"repos/{ctx.name}/rulesets") or [] if item["name"] == RULESET]
    except CommandError as error:
        return [f"Ruleset: unavailable ({error.summary()}). Rulesets need a public repository or a paid plan. "
                "Follow its rules by practice, and create it once available, as the handbook's GitHub configuration page describes."]
    body = ruleset_body()
    if existing:
        current = api(f"repos/{ctx.name}/rulesets/{existing[0]['id']}")
        if _rules_match(current, body):
            return [f"Ruleset {RULESET!r}: ok."]
        if apply:
            api(f"repos/{ctx.name}/rulesets/{existing[0]['id']}", "PUT", body)
        return [f"Ruleset {RULESET!r}: {'updated' if apply else 'would update'} to the process rules."]
    if apply:
        api(f"repos/{ctx.name}/rulesets", "POST", body)
        return [f"Ruleset {RULESET!r}: created for the default branch."]
    return [f"Ruleset {RULESET!r}: would create it for the default branch after the push "
            "(no deletion or force push; pull requests with resolved conversations and a passing check status)."]


def _rules_match(current, body):
    if current.get("enforcement") != body["enforcement"] or current.get("conditions") != body["conditions"]:
        return False
    actual = {rule["type"]: rule.get("parameters") or {} for rule in current.get("rules", [])}
    for rule in body["rules"]:
        parameters = actual.get(rule["type"])
        if parameters is None:
            return False
        for key, value in (rule.get("parameters") or {}).items():
            if key == "required_status_checks":
                # GitHub adds fields such as integration_id; the contexts are what the process requires.
                if sorted(check["context"] for check in parameters.get(key) or []) != sorted(check["context"] for check in value):
                    return False
            elif parameters.get(key) != value:
                return False
    return True


def fill(text, values):
    def replace(match):
        key = match.group(0)[2:-2].strip()
        if key not in values:
            raise SystemExit(f"dna/project-README.md: unknown placeholder {match.group(0)}")
        return values[key]
    return PLACEHOLDER.sub(replace, text)


def planning_link(ctx):
    try:
        found = find_planning_project(ctx)
    except CommandError:
        found = None
    return f"[planning Project]({found['url']})" if found else "planning Project"


def file_steps(ctx):
    project = ctx.config["project"]

    def write_readme():
        values = {
            "project.name": project["name"],
            "project.description": project["description"],
            "repository": ctx.name,
            "repository.url": ctx.repo["url"],
            "planning": planning_link(ctx),
        }
        text = fill((DNA / "project-README.md").read_text(encoding="utf-8"), values)
        (ROOT / "README.md").write_text(text, encoding="utf-8")

    steps = [("Replace README.md with the project's README.", write_readme)]
    if ctx.wiki_mode == "folder" and _horizon_pages(ctx.horizons):
        steps.append(("Name the configured horizon milestones in the wiki/ pages.", lambda: _name_horizons(ctx.horizons)))
    if ctx.wiki_mode == "native" and WIKI.is_dir():
        steps += [
            ("Point links from repository files at the GitHub Wiki.", lambda: _relink(ctx.repo["url"])),
            ("Remove the wiki/ folder; the GitHub Wiki holds the handbook.", lambda: shutil.rmtree(WIKI)),
            ("Remove the wiki/ lines from .gitattributes.", _drop_wiki_attributes),
        ]
    steps.append(("Remove dna/, including this script.", lambda: shutil.rmtree(DNA)))
    return steps


def _horizon_pages(horizons):
    return [path for path in sorted(WIKI.glob("*.md")) if handbook_text(path, horizons) != path.read_text(encoding="utf-8")]


def _name_horizons(horizons):
    for path in _horizon_pages(horizons):
        path.write_text(handbook_text(path, horizons), encoding="utf-8")


def with_wiki_urls(text, url):
    return REPO_WIKI_LINK.sub(lambda match: f"]({url}/wiki/{match.group(1)}{match.group(2) or ''})", text)


def _relink(url):
    for name in git("ls-files", "--", "*.md").split("\n"):
        path = ROOT / name
        if not name or name.startswith(("wiki/", "dna/")) or not path.is_file():
            continue
        text = path.read_text(encoding="utf-8")
        changed = with_wiki_urls(text, url)
        if changed != text:
            path.write_text(changed, encoding="utf-8")


def _drop_wiki_attributes():
    path = ROOT / ".gitattributes"
    if path.is_file():
        kept = [line for line in path.read_text(encoding="utf-8").splitlines() if not line.startswith("/wiki/")]
        if any(line.strip() and not line.startswith("#") for line in kept):
            path.write_text("\n".join(kept) + "\n", encoding="utf-8")
        else:
            path.unlink()


def template_origin(ctx):
    """A report line naming the template commit the repository was created from.

    "Use this template" starts the repository with one commit whose tree is the template's tree at that
    moment, so the template commit is the one on its default branch with the same tree. Commit dates can't
    tell: a pull request's commits are dated before it merges.
    """
    try:
        trees = {git("rev-parse", f"{root}^{{tree}}") for root in git("rev-list", "--max-parents=0", "HEAD").split()}
        repo = api(f"repos/{ctx.name}")
        template = repo.get("template_repository")
        if not template:
            return "Template: GitHub records no template for this repository."
        branch = template["default_branch"]
        # The matching commit was on the branch when the repository was created, so it is dated no later.
        commits = api(f"repos/{template['full_name']}/commits?sha={quote(branch, safe='')}"
                      f"&until={quote(repo['created_at'], safe='')}&per_page=100", paginate=True)
    except CommandError as error:
        return f"Template: not readable ({error.summary()})."
    match = next((commit for commit in commits if commit["commit"]["tree"]["sha"] in trees), None)
    if match is None:
        return f"Template: no commit on {template['full_name']}'s {branch} has this repository's first tree."
    return f"Template: {template['full_name']} at {match['sha'][:12]}, whose tree this repository started with."


def checkout_problems(ctx):
    problems = []
    branch = git("branch", "--show-current")
    if branch != ctx.default_branch:
        problems.append(f"Switch to the default branch {ctx.default_branch!r} (the checkout is on {branch or 'a detached HEAD'!r}).")
    remote = git(*GH_CREDENTIAL, "ls-remote", "origin", f"refs/heads/{ctx.default_branch}").split("\t")[0]
    if remote != git("rev-parse", "HEAD"):
        problems.append(f"Make the checkout match origin/{ctx.default_branch}: setup pushes its commit there.")
    # Edits inside dna/ are expected (dna/setup.toml); dna/ is removed anyway.
    # Not git(): stripping the output would cut the first line's status column.
    status = run(["git", "status", "--porcelain", "--untracked-files=all"]).stdout.splitlines()
    changed = [line for line in status if not line[3:].startswith("dna/")]
    if changed:
        problems.append("Commit or remove the changes outside dna/: " + ", ".join(line[3:] for line in changed[:5]) + ("…" if len(changed) > 5 else ""))
    return problems


def report(lines):
    for line in lines:
        print(f"- {line}")


def main(argv=None):
    parser = argparse.ArgumentParser(prog="python3 dna/setup.py", description=__doc__.split("\n\n")[0])
    parser.add_argument("--apply", action="store_true", help="make the changes; without it, setup only previews them")
    args = parser.parse_args(argv)
    os.chdir(ROOT)
    config = load_config()
    ctx = Context(config)
    print(f"{'Applying setup' if args.apply else 'Setup preview'} for {ctx.name} (handbook: {'GitHub Wiki' if ctx.wiki_mode == 'native' else 'wiki/ folder'}).\n")

    problems = checkout_problems(ctx)
    if ctx.repo["isTemplate"]:
        problems.insert(0, f"{ctx.name} is a template repository. Setup prepares a repository created from it.")
    if args.apply and problems:
        raise SystemExit("Setup can't apply yet:\n" + "\n".join(f"- {problem}" for problem in problems))

    print("GitHub:")
    for area in AREAS:
        report(area(ctx, args.apply))
    if not args.apply:
        print("\nRepository:")
        report(f"Would: {description}" for description, _ in file_steps(ctx))
        report([f"Would: Commit \"Set up {config['project']['name']} from dna-template\" and push it to {ctx.default_branch}.",
                template_origin(ctx)])
        print("\nRuleset:")
        report(ruleset(ctx, False))
        if problems or ctx.blockers:
            print("\nBefore --apply:")
            report(problems + ctx.blockers)
        print("\nNothing changed. Run python3 dna/setup.py --apply to make these changes.")
        return 0

    print("\nReadback:")
    ctx = Context(config)
    readback = [line for area in AREAS for line in area(ctx, False)]
    report(readback)
    if ctx.blockers or not ctx.wiki_ready:
        reasons = ctx.blockers or ["The GitHub Wiki doesn't hold the handbook pages yet."]
        raise SystemExit("\nSetup stopped before changing the repository's files. Resolve these, then run it again:\n"
                         + "\n".join(f"- {reason}" for reason in reasons))

    # Read before the file steps remove dna/: a failure here leaves the files as they were.
    origin = template_origin(ctx)
    print("\nRepository:")
    report([origin])
    for description, action in file_steps(ctx):
        action()
        report([description])
    message = (f"Set up {config['project']['name']} from dna-template\n\n{origin}\n\nSetup readback:\n"
               + "\n".join(f"- {line}" for line in readback) + "\n")
    try:
        git("add", "-A")
        git("commit", "-q", "-F", "-", input=message)
        report([f"Committed {git('rev-parse', '--short', 'HEAD')}."])
        run(["git", *GH_CREDENTIAL, "push", "-q", "origin", f"HEAD:refs/heads/{ctx.default_branch}"])
        report([f"Pushed to {ctx.default_branch}."])
    except CommandError as error:
        raise SystemExit(
            f"\n{error}\nThe setup change is in the working tree or the last local commit. "
            f"Commit and push it to {ctx.default_branch}, then create the ruleset as the handbook's GitHub configuration page describes."
        )

    print("\nRuleset:")
    try:
        report(ruleset(ctx, True))
    except CommandError as error:
        report([f"Ruleset: not created ({error.summary()}). Create it as the handbook's GitHub configuration page describes."])
    print("\nSetup is complete; the repository holds no template code. Next: record the first outcomes as Issues and triage them onto the horizons.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except CommandError as error:
        sys.exit(f"error: {error}")
