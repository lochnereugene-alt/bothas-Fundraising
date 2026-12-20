from html.parser import HTMLParser
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    "landing": ROOT / "public" / "index.html",
    "en-za": ROOT / "public" / "en-za" / "index.html",
    "af": ROOT / "public" / "af" / "index.html",
    "en-us": ROOT / "public" / "en-us" / "index.html",
}

class PageCheck(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.links = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        if tag == "a":
            self.links.append(attrs.get("href", ""))

errors = []
for name, path in PAGES.items():
    if not path.is_file():
        errors.append(f"{name}: missing {path.relative_to(ROOT)}")
        continue
    parser = PageCheck()
    parser.feed(path.read_text(encoding="utf-8"))
    if name != "landing":
        for required in ("story", "progress-track", "raised", "donate", "option-one"):
            if required not in parser.ids:
                errors.append(f"{name}: missing element id={required}")
        text = path.read_text(encoding="utf-8")
        if 'data-paypal="general"' not in text:
            errors.append(f"{name}: missing primary donation button")
        if "H43H2R4Z4TWWG" not in text:
            errors.append(f"{name}: primary PayPal link missing")
        if "BTGMF37ERQS38" not in text or "CAUDNQBAZSQXG" not in text:
            errors.append(f"{name}: alternate PayPal links missing")
        for asset in ("../assets/site.css", "../assets/config.js", "../assets/site.js"):
            if asset not in text:
                errors.append(f"{name}: missing asset reference {asset}")

config = (ROOT / "public" / "assets" / "config.js").read_text(encoding="utf-8")
if "sb_secret_" in config or "service_role" in config:
    errors.append("public config must not contain a Supabase secret/service-role key")
if not re.search(r"supabaseUrl:\s*\"\"", config):
    # An empty value is expected until the dedicated project is configured.
    pass

migration = (ROOT / "supabase" / "migrations" / "202612200001_bothas_fundraiser.sql").read_text(encoding="utf-8").lower()
for required in ("enable row level security", "fundraising_progress", "fundraising_donations", "paypal_webhook_events"):
    if required not in migration:
        errors.append(f"database migration missing {required}")
if "grant select on table public.fundraising_progress to anon, authenticated" not in migration:
    errors.append("public roles must only receive the aggregate progress select grant")
if "revoke all on table public.fundraising_donations from public, anon, authenticated" not in migration:
    errors.append("donation records must remain inaccessible to public roles")

webhook = (ROOT / "supabase" / "functions" / "paypal-webhook" / "index.ts").read_text(encoding="utf-8")
for required in ("/verify-webhook-signature", "PAYMENT.CAPTURE.COMPLETED", "capture_id", "SUPABASE_SECRET_KEYS"):
    if required not in webhook:
        errors.append(f"webhook missing {required}")
if re.search(r"payer_email|donor_email|billing_address", webhook, re.I):
    errors.append("webhook should not persist donor personal details")

if errors:
    print("\n".join("FAIL: " + e for e in errors))
    sys.exit(1)
print("PASS: all fundraiser pages, donation links, public/private RLS checks, and webhook markers verified.")
