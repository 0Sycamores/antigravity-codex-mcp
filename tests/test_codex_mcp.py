"""Unit tests for CodexMCP discovery, config parsing, telemetry, git delta, and MCP App framing."""

from __future__ import annotations

import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

MCP_DIR = Path(__file__).resolve().parents[1]
if str(MCP_DIR) not in sys.path:
    sys.path.insert(0, str(MCP_DIR))

import codex_client
import run_server


class TestCodexDiscoveryAndConfig(unittest.TestCase):
    def test_find_codex_exe_prefers_explicit_and_env(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            explicit = Path(tmp) / "explicit.exe"
            env_exe = Path(tmp) / "env.exe"
            explicit.write_text("", encoding="utf-8")
            env_exe.write_text("", encoding="utf-8")

            self.assertEqual(
                codex_client.find_codex_exe(str(explicit), appx_location_fn=lambda: None),
                os.path.normpath(str(explicit)),
            )
            with mock.patch.dict(os.environ, {"CODEX_BIN": str(env_exe)}):
                self.assertEqual(
                    codex_client.find_codex_exe(None, appx_location_fn=lambda: None),
                    os.path.normpath(str(env_exe)),
                )

    def test_find_codex_exe_prefers_config_windowsapps_over_glob(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            fake_root = r"C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__abc"
            expected_exe = os.path.normpath(fake_root + r"\app\resources\codex.exe")

            cfg_file = Path(tmp) / "config.toml"
            cfg_file.write_text(
                f'notify = ["{fake_root.replace(chr(92), chr(92) * 2)}\\\\app\\\\tool.exe"]',
                encoding="utf-8",
            )

            with (
                mock.patch.dict(os.environ, {"CODEX_BIN": ""}),
                mock.patch("codex_client.os.path.isfile", side_effect=lambda p: os.path.normpath(p) == expected_exe),
            ):
                resolved = codex_client.find_codex_exe(
                    None,
                    config_path=cfg_file,
                    appx_location_fn=lambda: None,
                )
            self.assertEqual(resolved, expected_exe)

    def test_read_codex_defaults_parses_toml_and_cache(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            (base / "config.toml").write_text(
                'model = "gpt-6.2-sol"\nmodel_reasoning_effort = "medium"\nservice_tier = "default"\n',
                encoding="utf-8",
            )
            (base / "models_cache.json").write_text(
                json.dumps(
                    {
                        "models": [
                            {
                                "slug": "gpt-6.2-sol",
                                "display_name": "GPT-6.2-Sol",
                                "default_reasoning_level": "low",
                                "supported_reasoning_levels": [{"effort": "low"}, {"effort": "high"}],
                                "visibility": "list",
                            }
                        ]
                    }
                ),
                encoding="utf-8",
            )
            defaults = codex_client.read_codex_defaults(base)
            self.assertEqual(defaults["default_model"], "gpt-6.2-sol")
            self.assertEqual(defaults["default_reasoning_effort"], "medium")
            self.assertIn("gpt-6.2-sol", defaults["cached_models"])
            self.assertEqual(
                defaults["cached_models"]["gpt-6.2-sol"]["supported_reasoning_levels"],
                ["low", "high"],
            )

    def test_git_delta_reports_non_git_gracefully(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIsNone(codex_client.get_git_status_map(tmp))
            delta = codex_client.compute_git_delta(tmp, None)
            self.assertEqual(delta, {"is_git_repo": False, "changed_files": [], "diff_stat": ""})


class TestTelemetryStore(unittest.TestCase):
    def test_record_active_complete_aggregate_and_clear(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            store = codex_client.TelemetryStore(path=Path(tmp) / "telemetry.jsonl")
            cid = store.start_call(
                tool="codex_ask",
                model="gpt-6.1-sol",
                reasoning_effort="low",
                sandbox="read-only",
                cwd=tmp,
                prompt="Explain X",
            )
            snap_live = store.get_snapshot(limit=10)
            self.assertEqual(len(snap_live["active_calls"]), 1)
            self.assertEqual(snap_live["active_calls"][0]["model"], "gpt-6.1-sol")

            store.finish_call(
                cid,
                status="completed",
                model="gpt-6.1-sol",
                reasoning_effort="low",
                sandbox="readOnly",
                cwd=tmp,
                thread_id="th-1",
                duration_ms=1200,
                token_usage={
                    "input_tokens": 1000,
                    "cached_input_tokens": 400,
                    "output_tokens": 150,
                    "reasoning_output_tokens": 20,
                    "total_tokens": 1150,
                },
                summary_preview="Done",
            )

            snap = store.get_snapshot(limit=10)
            self.assertEqual(len(snap["active_calls"]), 0)
            self.assertEqual(snap["stats"]["total_calls"], 1)
            self.assertEqual(snap["stats"]["success_count"], 1)
            self.assertEqual(snap["stats"]["total_tokens"], 1150)
            self.assertEqual(snap["stats"]["cache_hit_rate"], 40.0)
            self.assertEqual(snap["stats"]["by_model"][0]["model"], "gpt-6.1-sol")
            self.assertEqual(snap["history"][0]["thread_id"], "th-1")

            store.clear()
            snap_cleared = store.get_snapshot(limit=10)
            self.assertEqual(snap_cleared["stats"]["total_calls"], 0)
            self.assertEqual(snap_cleared["history"], [])


class TestMcpFramingAndApps(unittest.TestCase):
    def test_initialize_tools_and_resources(self) -> None:
        dummy_client = mock.MagicMock()
        init_res = run_server.handle_message(
            dummy_client,
            {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-03-26"}},
        )
        self.assertEqual(init_res["protocolVersion"], "2025-03-26")
        self.assertEqual(init_res["capabilities"], {"tools": {}, "resources": {}})

        tools_res = run_server.handle_message(
            dummy_client,
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}},
        )
        by_name = {tool["name"]: tool for tool in tools_res["tools"]}
        self.assertEqual(
            list(by_name),
            [
                "codex_list_models",
                "codex_ask",
                "codex_run_task",
                "codex_start_task",
                "codex_task_status",
                "codex_cancel_task",
                "codex_manage_threads",
                "codex_open_monitor",
                "codex_get_telemetry",
                "codex_clear_telemetry",
            ],
        )
        self.assertEqual(by_name["codex_ask"]["_meta"]["ui"]["resourceUri"], run_server.CARD_URI)
        self.assertEqual(by_name["codex_run_task"]["_meta"]["ui"]["resourceUri"], run_server.CARD_URI)
        self.assertEqual(by_name["codex_open_monitor"]["_meta"]["ui"]["resourceUri"], run_server.DASHBOARD_URI)
        self.assertEqual(
            [ep["type"] for ep in by_name["codex_open_monitor"]["_meta"]["com.google.antigravity/ui"]["entrypoints"]],
            ["aux_pane", "global"],
        )
        self.assertEqual(by_name["codex_get_telemetry"]["_meta"]["ui"]["visibility"], ["app"])
        self.assertEqual(by_name["codex_clear_telemetry"]["_meta"]["ui"]["visibility"], ["app"])

        res_list = run_server.handle_message(
            dummy_client,
            {"jsonrpc": "2.0", "id": 3, "method": "resources/list", "params": {}},
        )
        uris = [r["uri"] for r in res_list["resources"]]
        self.assertEqual(uris, [run_server.CARD_URI, run_server.DASHBOARD_URI])

    def test_resources_read_and_structured_content(self) -> None:
        dummy_client = mock.MagicMock()
        dummy_client.ask.return_value = {
            "status": "completed",
            "thread_id": "th-9",
            "model": "gpt-6.1-sol",
            "reasoning_effort": "low",
            "sandbox": "readOnly",
            "text": "OK",
        }

        call_res = run_server.handle_message(
            dummy_client,
            {"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "codex_ask", "arguments": {"prompt": "hi"}}},
        )
        self.assertIn("structuredContent", call_res)
        self.assertEqual(call_res["structuredContent"]["model"], "gpt-6.1-sol")
        self.assertIn("gpt-6.1-sol", call_res["content"][0]["text"].splitlines()[0])

        card_read = run_server.handle_message(
            dummy_client,
            {"jsonrpc": "2.0", "id": 5, "method": "resources/read", "params": {"uri": run_server.CARD_URI}},
        )
        self.assertEqual(card_read["contents"][0]["mimeType"], run_server.MIME_MCP_APP)
        self.assertIn("<!doctype html>", card_read["contents"][0]["text"].lower())


if __name__ == "__main__":
    unittest.main()
