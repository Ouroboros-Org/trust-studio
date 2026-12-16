#!/usr/bin/env python3
"""The template's check: links and anchors, setup's rewriting of links and horizons, and the status the ruleset requires."""
import os
import re
import tomllib
import unittest
from pathlib import Path

import setup

README_AFTER_SETUP = setup.DNA / "project-README.md"
OTHER_HORIZONS = ["2.0.1", "2.0.2", "2.1.x", "3.x.x"]
INLINE_LINK = re.compile(r"\]\(\s*<?([^)\s>]+)")
REFERENCE_LINK = re.compile(r"^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)", re.MULTILINE)
CODE_BLOCK = re.compile(r"^\s*```.*?^\s*```", re.DOTALL | re.MULTILINE)
HEADING = re.compile(r"^#{1,6} +(.+?)\s*$", re.MULTILINE)
SCHEME = re.compile(r"[a-z][a-z0-9+.-]*:")


def markdown_files():
    return sorted(path for path in setup.ROOT.rglob("*.md") if ".git" not in path.parts)


def without_code_blocks(text):
    return CODE_BLOCK.sub("", text)


def link_targets(text):
    prose = without_code_blocks(text)
    return [target for target in INLINE_LINK.findall(prose) + REFERENCE_LINK.findall(prose)
            if not SCHEME.match(target) and "{{" not in target]


def exists_as_written(path):
    # macOS and Windows match file names regardless of letter case; GitHub doesn't.
    try:
        parts = Path(os.path.normpath(path)).relative_to(setup.ROOT).parts
    except ValueError:
        return False
    folder = setup.ROOT
    for part in parts:
        if not folder.is_dir() or part not in os.listdir(folder):
            return False
        folder = folder / part
    return True


def github_anchors(path):
    headings = HEADING.findall(without_code_blocks(path.read_text(encoding="utf-8")))
    return {re.sub(r"[^\w\- ]", "", heading.lower()).replace(" ", "-") for heading in headings}


class Links(unittest.TestCase):
    def test_every_relative_link_names_an_existing_file_and_heading(self):
        broken = []
        for path in markdown_files():
            base = setup.ROOT if path == README_AFTER_SETUP else path.parent
            for target in link_targets(path.read_text(encoding="utf-8")):
                file_part, _, anchor = target.partition("#")
                linked = base / file_part if file_part else path
                if not exists_as_written(linked) or (anchor and linked.suffix == ".md" and anchor not in github_anchors(linked)):
                    broken.append(f"{path.relative_to(setup.ROOT)}: {target}")
        self.assertEqual(broken, [])

    def test_setup_turns_every_page_link_into_a_github_wiki_link(self):
        self.assertEqual(setup.with_native_page_links("[a](Page.md#b)\n[c]: Page.md"), "[a](Page#b)\n[c]: Page")
        broken = []
        for page in sorted(setup.WIKI.glob("*.md")):
            for target in link_targets(setup.with_native_page_links(page.read_text(encoding="utf-8"))):
                name = target.partition("#")[0]
                if name and not exists_as_written(setup.WIKI / f"{name}.md"):
                    broken.append(f"{page.name}: {target}")
        self.assertEqual(broken, [])

    def test_setup_points_every_repository_link_into_wiki_at_the_github_wiki(self):
        url = "https://github.com/owner/name"
        self.assertEqual(setup.with_wiki_urls("[a](wiki/Page.md#b)", url), f"[a]({url}/wiki/Page#b)")
        left = [f"{path.relative_to(setup.ROOT)}: {target}"
                for path in markdown_files() if setup.WIKI not in path.parents
                for target in link_targets(setup.with_wiki_urls(path.read_text(encoding="utf-8"), url)) if "wiki/" in target]
        self.assertEqual(left, [])


class Horizons(unittest.TestCase):
    def test_the_pages_name_the_horizons_that_setup_replaces_and_other_files_none(self):
        pages = sorted(setup.WIKI.glob("*.md"))
        self.assertTrue(pages)
        handbook = "".join(page.read_text(encoding="utf-8") for page in pages)
        self.assertEqual([horizon for horizon in setup.HANDBOOK_HORIZONS if f"`{horizon}`" not in handbook], [])
        with open(setup.DNA / "setup.toml", "rb") as handle:
            self.assertEqual(tomllib.load(handle)["planning"]["horizons"], list(setup.HANDBOOK_HORIZONS))
        kept = [path for path in markdown_files() if path == README_AFTER_SETUP
                or (setup.WIKI not in path.parents and setup.DNA not in path.parents and path != setup.ROOT / "README.md")]
        self.assertEqual([f"{path.relative_to(setup.ROOT)}: {horizon}" for path in kept
                          for horizon in setup.HANDBOOK_HORIZONS if horizon in path.read_text(encoding="utf-8")], [])

    def test_setup_names_the_configured_horizons_in_one_pass(self):
        shifted = ["0.0.2", "0.0.3", "0.1.x", "1.x.x"]
        self.assertEqual(setup.with_configured_horizons("`0.0.1` then `0.0.2`", shifted), "`0.0.2` then `0.0.3`")
        missed = [f"{page.name}: {horizon}"
                  for page in sorted(setup.WIKI.glob("*.md"))
                  for horizon in setup.HANDBOOK_HORIZONS if horizon in setup.handbook_text(page, OTHER_HORIZONS)]
        self.assertEqual(missed, [])


class CheckStatus(unittest.TestCase):
    def test_the_change_check_posts_the_status_that_the_ruleset_requires(self):
        page = (setup.WIKI / "Where-checks-run.md").read_text(encoding="utf-8")
        posted = re.search(rf"-f context={re.escape(setup.CHECK_STATUS)}(?=\s|\\|$)", page)
        self.assertTrue(posted, f"Where-checks-run.md doesn't post context={setup.CHECK_STATUS}")


if __name__ == "__main__":
    unittest.main()
