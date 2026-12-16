"""Vérifie le scaffold App Web lors de la création d'un projet."""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server  # noqa: E402


def test_create_project_scaffold_and_empty(monkeypatch, tmp_path):
    asyncio.run(_assert_project_scaffold(monkeypatch, tmp_path))


async def _assert_project_scaffold(monkeypatch, tmp_path):
    workspace = tmp_path / "workspace"
    monkeypatch.setattr(server.settings, "workspace_root", str(workspace))
    monkeypatch.setattr(server.settings, "templates_root", "templates/")
    monkeypatch.setattr(
        server,
        "_assign_project_meta",
        lambda *args, **kwargs: _async_value(
            {"preview_url": "", "preview_port": None, "kind": "web"}
        ),
    )
    monkeypatch.setattr(server, "fetch_and_store_project", _async_none)

    scaffolded = await server.create_project(
        server.CreateProjectRequest(name="planning-app"),
        {"id": "test-user"},
    )
    assert (Path(scaffolded["path"]) / "frontend" / "package.json").is_file()
    assert (Path(scaffolded["path"]) / "backend" / "requirements.txt").is_file()
    assert (Path(scaffolded["path"]) / "memory" / "PRD.md").is_file()
    assert (Path(scaffolded["path"]) / "test_result.md").is_file()

    existing = workspace / "existing-app"
    existing.mkdir(parents=True)
    marker = existing / "keep.txt"
    marker.write_text("keep")
    await server.create_project(
        server.CreateProjectRequest(name="existing-app"),
        {"id": "test-user"},
    )
    assert list(existing.iterdir()) == [marker]

    empty = await server.create_project(
        server.CreateProjectRequest(name="empty-app", kind="chip"),
        {"id": "test-user"},
    )
    assert list(Path(empty["path"]).iterdir()) == []

    database = _FakeDatabase()
    monkeypatch.setattr(server, "get_db", lambda: database)
    conversation = await server.create_conversation(
        server.CreateConversationRequest(title="Planning", project="conversation-app"),
        {"id": "test-user"},
    )
    conversation_path = workspace / conversation["project"]
    assert (conversation_path / "frontend" / "package.json").is_file()
    assert (conversation_path / "backend" / "requirements.txt").is_file()

    existing_conversation = workspace / "existing-conversation-app"
    existing_conversation.mkdir()
    conversation_marker = existing_conversation / "keep.txt"
    conversation_marker.write_text("keep")
    await server.create_conversation(
        server.CreateConversationRequest(
            title="Existing", project="existing-conversation-app"
        ),
        {"id": "test-user"},
    )
    assert list(existing_conversation.iterdir()) == [conversation_marker]

    monkeypatch.setattr(server, "_schedule_preview_map_refresh", lambda: None)
    await server.link_conversation_project(
        "conversation-id",
        server.CreateProjectRequest(name="linked-app"),
        {"id": "test-user"},
    )
    linked_path = workspace / "linked-app"
    assert (linked_path / "frontend" / "package.json").is_file()
    assert (linked_path / "memory" / "PRD.md").is_file()

    existing_linked = workspace / "existing-linked-app"
    existing_linked.mkdir()
    linked_marker = existing_linked / "keep.txt"
    linked_marker.write_text("keep")
    await server.link_conversation_project(
        "conversation-id",
        server.CreateProjectRequest(name="existing-linked-app"),
        {"id": "test-user"},
    )
    assert list(existing_linked.iterdir()) == [linked_marker]

    await server.link_conversation_project(
        "conversation-id",
        server.CreateProjectRequest(name="linked-empty-app", kind="chip"),
        {"id": "test-user"},
    )
    assert list((workspace / "linked-empty-app").iterdir()) == []

    # Creation par conversation avec un type non traite : dossier vide.
    await server.create_conversation(
        server.CreateConversationRequest(
            title="Carte", project="conversation-chip-app", kind="chip"
        ),
        {"id": "test-user"},
    )
    assert list((workspace / "conversation-chip-app").iterdir()) == []


class _FakeCollection:
    async def insert_one(self, document):
        return None

    async def update_one(self, *args, **kwargs):
        return type("Result", (), {"matched_count": 1})()


class _FakeDatabase:
    conversations = _FakeCollection()


async def _async_value(value):
    return value


async def _async_none(*args, **kwargs):
    return None
