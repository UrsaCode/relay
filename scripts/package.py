"""Build a stable extension archive without local or untracked files."""
from pathlib import Path
from subprocess import check_output
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import json

root = Path(__file__).resolve().parents[1]
files = check_output(["git", "ls-files", "-z", "extension"], cwd=root).decode().strip("\0").split("\0")
with ZipFile(root / "relay.zip", "w") as archive:
    for path in sorted(files):
        file = root / path
        if file.is_symlink() or file.suffix not in {".js", ".html", ".css", ".json", ".svg", ".png"}:
            raise ValueError(path)
        data = file.read_bytes()
        if file.suffix != ".png":
            data = data.replace(b"\r\n", b"\n")
        info = ZipInfo(file.relative_to(root / "extension").as_posix())
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=ZIP_DEFLATED)

with ZipFile(root / "relay.zip") as archive:
    manifest = json.loads(archive.read("manifest.json"))
    assert archive.testzip() is None
    assert manifest["name"] == "Relay" and manifest["manifest_version"] == 3
    print("Relay", manifest["version"], len(archive.namelist()), "files")
