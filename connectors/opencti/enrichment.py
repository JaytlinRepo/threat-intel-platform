"""
Intellescope → OpenCTI enrichment connector (reference implementation).

Authenticate with a Developer-tier (or sandbox) API key. Publishes Opinion + Note
STIX objects from POST /api/v1/verdicts?format=stix.

This is intentionally small so the community can port it to MISP / Cortex / Splunk / Sentinel.
Not a native in-app connector — OEM brief cut list.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request


def create_verdict(base_url: str, api_key: str, observable_type: str, value: str) -> dict:
    url = f"{base_url.rstrip('/')}/api/v1/verdicts"
    body = json.dumps({"type": observable_type, "value": value, "format": "stix"}).encode()
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read().decode("utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser(description="Intellescope OpenCTI enrichment reference")
    parser.add_argument("--type", required=True, help="Observable type (ip, domain, …)")
    parser.add_argument("--value", required=True, help="Observable value")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("INTELLESCOPE_BASE_URL", "http://localhost:3000"),
    )
    parser.add_argument(
        "--api-key",
        default=os.environ.get("INTELLESCOPE_API_KEY", "pk_test_opencti_connector"),
    )
    args = parser.parse_args()

    try:
        payload = create_verdict(args.base_url, args.api_key, args.type, args.value)
    except urllib.error.HTTPError as err:
        print(err.read().decode("utf-8"), file=sys.stderr)
        return 1

    # OpenCTI-style: print STIX Opinion + Note for the worker to ingest.
    data = payload.get("data") or {}
    print(json.dumps({"objects": [data.get("opinion"), data.get("note")]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
