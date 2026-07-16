"""
tests/test_provisioning_mongo.py
────────────────────────────────
Unit tests for MongoAtlasProvisioner with mocked httpx.
No real Atlas API call is made.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.provisioning.mongo import MongoAtlasProvisioner, _safe_db_name


# ── Identifier helpers ────────────────────────────────────────────────────────

def test_safe_db_name_replaces_hyphens():
    uid = "abc-def-123"
    name = _safe_db_name(uid)
    assert "-" not in name
    assert name.startswith("t_")


def test_safe_db_name_max_length():
    result = _safe_db_name("a" * 100)
    assert len(result) <= 38


# ── Provisioning (mocked httpx) ───────────────────────────────────────────────

@pytest.mark.asyncio
async def test_provision_posts_to_atlas_api():
    """
    Verify that provision() calls the Atlas API with the correct payload
    and returns a ProvisionResult.
    """
    mock_response = MagicMock()
    mock_response.status_code = 201
    mock_response.raise_for_status = MagicMock()

    mock_http_client = AsyncMock()
    mock_http_client.__aenter__ = AsyncMock(return_value=mock_http_client)
    mock_http_client.__aexit__ = AsyncMock(return_value=False)
    mock_http_client.post = AsyncMock(return_value=mock_response)

    with (
        patch("app.provisioning.mongo.httpx.AsyncClient", return_value=mock_http_client),
        patch("app.provisioning.mongo.get_settings") as mock_settings,
    ):
        settings = MagicMock()
        settings.mongo_atlas_public_key = "pub"
        settings.mongo_atlas_private_key = "priv"
        settings.mongo_atlas_project_id = "proj123"
        settings.mongo_atlas_cluster_name = "Cluster0"
        settings.mongo_admin_uri = "mongodb+srv://admin:pw@cluster0.xxx.mongodb.net/"
        mock_settings.return_value = settings

        provisioner = MongoAtlasProvisioner()
        result = await provisioner.provision("abc-def-123", user_id="user-1")

    mock_http_client.post.assert_called_once()
    call_kwargs = mock_http_client.post.call_args
    payload = call_kwargs.kwargs["json"]

    # Payload must include a readWrite role
    assert any(r["roleName"] == "readWrite" for r in payload["roles"])
    assert result["connection_uri"].startswith("mongodb+srv://")
    assert len(result["password"]) == 32


@pytest.mark.asyncio
async def test_teardown_sends_delete_request():
    mock_response = MagicMock()
    mock_response.status_code = 204

    mock_http_client = AsyncMock()
    mock_http_client.__aenter__ = AsyncMock(return_value=mock_http_client)
    mock_http_client.__aexit__ = AsyncMock(return_value=False)
    mock_http_client.delete = AsyncMock(return_value=mock_response)

    with (
        patch("app.provisioning.mongo.httpx.AsyncClient", return_value=mock_http_client),
        patch("app.provisioning.mongo.get_settings") as mock_settings,
    ):
        settings = MagicMock()
        settings.mongo_atlas_public_key = "pub"
        settings.mongo_atlas_private_key = "priv"
        settings.mongo_atlas_project_id = "proj123"
        mock_settings.return_value = settings

        provisioner = MongoAtlasProvisioner()
        await provisioner.teardown("abc-def-123")

    mock_http_client.delete.assert_called_once()
