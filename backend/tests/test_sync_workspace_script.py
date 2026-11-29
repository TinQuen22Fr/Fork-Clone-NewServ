# Regression tests for deploy/sync-workspace-from-dedibox.sh (rsync flag conflict bug, dry-run parsing, user guard)
import os
import re
import stat
import subprocess
import pytest

SCRIPT = "/app/fork-clone-newserv/deploy/sync-workspace-from-dedibox.sh"


def _mk_exec(path, content):
    with open(path, "w") as f:
        f.write(content)
    os.chmod(path, os.stat(path).st_mode | stat.S_IEXEC | stat.S_IXGRP | stat.S_IXOTH)


@pytest.fixture
def env_tree(tmp_path):
    src = tmp_path / "src"
    dst = tmp_path / "dst"
    (src / "proj" / "node_modules" / "x").mkdir(parents=True)
    (src / "proj" / "app.py").write_text("print('hi')\n")
    (src / "proj" / "node_modules" / "x" / "i.js").write_text("x")
    (src / "proj" / "debug.log").write_text("log")
    (src / "big.bin").write_bytes(os.urandom(200000))
    bindir = tmp_path / "bin"
    bindir.mkdir()
    # fake id -> 'ubuntu' (only for -un), else real id
    _mk_exec(bindir / "id", '#!/bin/bash\nif [ "$1" = "-un" ]; then echo ubuntu; else exec /usr/bin/id "$@"; fi\n')
    # fake ssh: skip options, drop host, run remote command locally
    _mk_exec(bindir / "ssh", '#!/bin/bash\nwhile [ $# -gt 0 ]; do case "$1" in -p|-o|-l) shift 2;; -*) shift;; *) break;; esac; done\nshift\nexec sh -c "$*"\n')
    env = dict(os.environ)
    env["PATH"] = f"{bindir}:{env['PATH']}"
    env["DEDIBOX_SSH"] = "fake@localhost"
    env["SRC_DIR"] = f"{src}/"
    env["DEST_DIR"] = f"{dst}/"
    return src, dst, env


def _run(args, env=None):
    return subprocess.run(["bash", SCRIPT, *args], capture_output=True, text=True, env=env, timeout=60)


# Syntax check
def test_bash_syntax():
    r = subprocess.run(["bash", "-n", SCRIPT], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr


# No --append / --append-verify in executable (non-comment) lines
def test_no_append_in_command():
    with open(SCRIPT) as f:
        code = [l for l in f if not l.lstrip().startswith("#")]
    joined = "".join(code)
    assert "--append" not in joined
    assert "--partial-dir=.rsync-partial" in joined and "--partial " in joined


# Exact flag set against local dirs -> exit 0
def test_exact_flags_local(tmp_path):
    src = tmp_path / "s"; dst = tmp_path / "d"
    src.mkdir(); (src / "a.txt").write_text("A"); (src / "node_modules").mkdir(); (src / "node_modules" / "z").write_text("z")
    r = subprocess.run(["rsync", "-aH", "--info=progress2", "--partial", "--partial-dir=.rsync-partial",
                        "--timeout=120", "--exclude=node_modules/", "--exclude=*.log", f"{src}/", f"{dst}/"],
                       capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    assert "syntax or usage error" not in r.stderr
    assert (dst / "a.txt").read_text() == "A"
    assert not (dst / "node_modules").exists()


# Old flag combo still reproduces the original error (proves the test is meaningful)
def test_old_combo_reproduces_bug(tmp_path):
    src = tmp_path / "s"; src.mkdir(); (src / "a").write_text("a")
    r = subprocess.run(["rsync", "-aH", "--append-verify", "--partial", "--partial-dir=.rsync-partial",
                        f"{src}/", f"{tmp_path}/d/"], capture_output=True, text=True)
    assert r.returncode == 1 and "--append cannot be used with --partial-dir" in r.stderr


# User guard: non-ubuntu user -> clear message + exit 1, before rsync
def test_guard_non_ubuntu(tmp_path):
    env = dict(os.environ); env["DEST_DIR"] = f"{tmp_path}/never/"
    r = _run(["-n"], env)
    assert r.returncode == 1
    assert "Lance ce script en tant que 'ubuntu'" in r.stderr
    assert not (tmp_path / "never").exists()


def test_unknown_option():
    r = _run(["--bogus"])
    assert r.returncode == 1 and "option inconnue" in r.stderr


# Full script dry-run (-n): exit 0, --stats output, nothing copied
@pytest.mark.parametrize("flag", ["-n", "--dry-run"])
def test_script_dry_run(env_tree, flag):
    src, dst, env = env_tree
    r = _run([flag], env)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "syntax or usage error" not in r.stderr
    assert "(SIMULATION)" in r.stdout
    assert "Number of files" in r.stdout  # --stats
    assert "Simulation terminee" in r.stdout
    assert list(dst.iterdir()) == []


# Full script real run (light mode): copies files, excludes heavy dirs/logs
def test_script_real_light(env_tree):
    src, dst, env = env_tree
    r = _run([], env)
    assert r.returncode == 0, r.stdout + r.stderr
    assert (dst / "proj" / "app.py").exists()
    assert (dst / "big.bin").read_bytes() == (src / "big.bin").read_bytes()
    assert not (dst / "proj" / "node_modules").exists()
    assert not (dst / "proj" / "debug.log").exists()
    assert "[OK] Workspace synchronise" in r.stdout
    # idempotent re-run
    r2 = _run([], env)
    assert r2.returncode == 0


# Full mode: copies everything
def test_script_real_full(env_tree):
    src, dst, env = env_tree
    r = _run(["--full"], env)
    assert r.returncode == 0, r.stderr
    assert (dst / "proj" / "node_modules" / "x" / "i.js").exists()
    assert (dst / "proj" / "debug.log").exists()
