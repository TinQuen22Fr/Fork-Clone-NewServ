"""screenshot_url : l'image doit etre renvoyee au modele, pas seulement le chemin."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend import server

PNG = b"\x89PNG\r\n\x1a\nfake"


def test_screenshot_image_reaches_model(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "SCREENSHOT_DIR", tmp_path)
    name = "a" * 32 + ".png"
    (tmp_path / name).write_bytes(PNG)
    out = f"Capture reussie de https://x (titre : t).\nChemin de l'image : /api/screenshots/{name}\n"

    blocks = server._anthropic_tool_content(out)
    assert blocks[1]["type"] == "image" and blocks[1]["source"]["data"]

    follow = server._image_followup([out])
    assert follow[0]["role"] == "user"
    assert follow[0]["content"][1]["image_url"]["url"].startswith("data:image/png;base64,")
    assert server._image_followup([out], responses=True)[0]["content"][1]["type"] == "input_image"
    assert server._ollama_tool_msg("screenshot_url", out)["images"]

    # Sortie ordinaire : inchangee, aucune image
    assert server._anthropic_tool_content("ls ok") == "ls ok"
    assert server._image_followup(["ls ok"]) == []
    assert "images" not in server._ollama_tool_msg("bash", "ls ok")
    # Chemin cite dans une autre sortie (cat d'un fichier...) : ignore
    assert server._tool_image("echo " + out) is None
