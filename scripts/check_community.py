"""Catch broken local docs links and common issue form errors before merging."""
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit, unquote

import yaml

root = Path(__file__).resolve().parents[1]
forms = root / ".github/ISSUE_TEMPLATE"
errors = []


def check(path, condition, message):
    if not condition:
        errors.append(f"{path.relative_to(root)}: {message}")


names = set()
for path in sorted(forms.glob("*.yml")):
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if path.name == "config.yml":
        check(path, any("security/advisories/new" in link["url"] for link in data["contact_links"]),
              "Missing private vulnerability reporting link")
        continue
    name = data["name"]
    check(path, name not in names and len(name) >= 3, "Duplicate or short name")
    names.add(name)
    check(path, bool(data["description"] and data["labels"]), "Missing description or labels")
    ids, labels = set(), set()
    for field in data["body"]:
        kind = field["type"]
        attrs = field["attributes"]
        if kind == "markdown":
            check(path, bool(attrs["value"]), "Empty instructions")
            continue
        key, label = field["id"], attrs["label"]
        check(path, re.fullmatch(r"[a-zA-Z0-9_-]+", key) and key not in ids, f"Invalid or duplicate id {key}")
        check(path, label and label not in labels, f"Empty or duplicate label {label}")
        ids.add(key)
        labels.add(label)
        if kind == "dropdown":
            options = attrs["options"]
            check(path, options and len(options) == len(set(options)), f"Missing or duplicate options in {key}")
    check(path, ids, "Form needs at least one question")

docs = [*root.glob("*.md"), *root.glob("docs/**/*.md"), *root.glob(".github/**/*.md")]
for path in docs:
    text = path.read_text(encoding="utf-8")
    for link in re.findall(r"\]\(([^)]+)\)", text):
        url = urlsplit(link)
        if url.scheme:
            if "issues/new?template=" in link:
                check(path, (forms / url.query.split("=", 1)[1]).is_file(), f"Unknown issue template {link}")
            continue
        dest = (path.parent / unquote(url.path)).resolve() if url.path else path
        if not dest.is_relative_to(root) or not dest.is_file():
            check(path, False, f"Missing local link {link}")
        elif url.fragment and dest.suffix == ".md":
            titles = re.findall(r"^#+ (.+)$", dest.read_text(encoding="utf-8"), re.M)
            anchors = {re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-") for title in titles}
            check(path, url.fragment in anchors, f"Unknown heading {link}")

if errors:
    sys.exit("\n".join(errors))
print(f"Checked {len(names)} issue forms and {len(docs)} Markdown files")
