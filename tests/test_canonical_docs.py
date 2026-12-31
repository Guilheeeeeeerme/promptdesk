import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CANONICAL = [
    ROOT / "README.md",
    ROOT / "CLAUDE.md",
    ROOT / "AGENTS.md",
    ROOT / "docs" / "DEPLOYMENT.md",
    ROOT / "docs" / "PORTFOLIO.md",
    ROOT / "docs" / "observability.md",
    ROOT / "docs" / "intelligence-routing.md",
    ROOT / "deploy" / "README.md",
]
LIVE_HOSTS = (
    "promptdesk.gflab.dev",
    "promptdesk-api.gflab.dev",
    "promptdesk-support.gflab.dev",
)


class CanonicalDocsTests(unittest.TestCase):
    def test_canonical_docs_use_gflab_and_drop_ferredemo_hosts(self):
        for path in CANONICAL:
            text = path.read_text(encoding="utf-8")
            self.assertNotIn(".ferredemo.dev", text, path.name)
            self.assertNotIn("dokploy.ferredemo.dev", text, path.name)

    def test_live_hosts_are_named(self):
        blob = "\n".join(path.read_text(encoding="utf-8") for path in CANONICAL)
        for host in LIVE_HOSTS:
            self.assertIn(host, blob)
        self.assertIn("promptdesk-api.gflab.dev/health", blob)

    def test_claude_live_table_is_public_demo(self):
        text = (ROOT / "CLAUDE.md").read_text(encoding="utf-8")
        self.assertIn("https://promptdesk.gflab.dev", text)
        self.assertNotIn("| Admin | https://promptdesk.gflab.dev |", text)
        self.assertIn("public demo", text.lower())
        self.assertIn("private", text.lower())

    def test_agents_names_live_hosts_and_demo_checks(self):
        text = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
        for host in LIVE_HOSTS:
            self.assertIn(host, text)
        self.assertIn("/health", text)
        self.assertIn("apps/demo", text)

    def test_deployment_names_hosts_and_health(self):
        text = (ROOT / "docs" / "DEPLOYMENT.md").read_text(encoding="utf-8")
        for host in LIVE_HOSTS:
            self.assertIn(host, text)
        self.assertIn("/health", text)
        self.assertIn("Caddy", text)
        self.assertNotIn("Dokploy", text)

    def test_observability_does_not_claim_loki_hub(self):
        text = (ROOT / "docs" / "observability.md").read_text(encoding="utf-8")
        self.assertNotIn("Loki", text)
        self.assertNotIn("Alloy", text)
        self.assertNotIn("Grafana", text)
        self.assertIn("gflab.dev", text)

    def test_intelligence_routing_separates_public_demo(self):
        text = (ROOT / "docs" / "intelligence-routing.md").read_text(encoding="utf-8")
        self.assertIn("public demo", text.lower())
        self.assertIn("gemini-3.5-flash-lite", text)
        self.assertIn("private", text.lower())

    def test_gh_pages_prompt_is_not_live_map(self):
        text = (ROOT / "docs" / "prompts" / "update-gh-pages.md").read_text(encoding="utf-8")
        self.assertIn("not the live map", text.lower())
        self.assertIn("gflab.dev", text)


if __name__ == "__main__":
    unittest.main()
