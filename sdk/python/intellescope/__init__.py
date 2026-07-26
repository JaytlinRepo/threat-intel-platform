"""
Intellescope Python SDK (OEM / developer platform).

Install (editable):
  pip install -e sdk/python

Example:
  from intellescope import Client
  client = Client(api_key="pk_test_sandbox_demo_key01", base_url="http://localhost:3000")
  verdict = client.create_verdict(type="ip", value="203.0.113.10")
  client.report_outcome(verdict["id"], outcome="malicious")
"""

from __future__ import annotations

from typing import Any, Iterable, Mapping, Optional

import urllib.error
import urllib.request
import json


class IntellescopeError(Exception):
    def __init__(self, status: int, body: Any):
        self.status = status
        self.body = body
        super().__init__(f"HTTP {status}: {body}")


class Client:
    def __init__(self, api_key: str, base_url: str = "https://app.intellescope.com"):
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")

    def _request(
        self,
        method: str,
        path: str,
        body: Optional[Mapping[str, Any]] = None,
        headers: Optional[Mapping[str, str]] = None,
    ) -> Any:
        url = f"{self.base_url}{path}"
        data = None if body is None else json.dumps(body).encode("utf-8")
        req_headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        if headers:
            req_headers.update(headers)
        request = urllib.request.Request(url, data=data, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                raw = response.read().decode("utf-8")
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8")
            try:
                parsed = json.loads(raw) if raw else None
            except json.JSONDecodeError:
                parsed = raw
            raise IntellescopeError(err.code, parsed) from err

    def create_verdict(
        self,
        *,
        type: str,
        value: str,
        format: str = "json",
        idempotency_key: Optional[str] = None,
    ) -> dict[str, Any]:
        headers = {}
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        payload = self._request(
            "POST",
            "/api/v1/verdicts",
            {"type": type, "value": value, "format": format},
            headers,
        )
        return payload["data"] if isinstance(payload, dict) and "data" in payload else payload

    def get_verdict(self, verdict_id: str, *, format: str = "json") -> dict[str, Any]:
        qs = f"?format={format}" if format != "json" else ""
        payload = self._request("GET", f"/api/v1/verdicts/{verdict_id}{qs}")
        return payload["data"] if isinstance(payload, dict) and "data" in payload else payload

    def report_outcome(
        self, verdict_id: str, *, outcome: str, note: Optional[str] = None
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"outcome": outcome}
        if note:
            body["note"] = note
        return self._request("POST", f"/api/v1/verdicts/{verdict_id}/outcome", body)

    def create_batch(self, items: Iterable[Mapping[str, str]]) -> dict[str, Any]:
        payload = self._request("POST", "/api/v1/batches", {"items": list(items)})
        return payload["data"] if isinstance(payload, dict) and "data" in payload else payload

    def get_batch(self, batch_id: str) -> dict[str, Any]:
        payload = self._request("GET", f"/api/v1/batches/{batch_id}")
        return payload["data"] if isinstance(payload, dict) and "data" in payload else payload

    def get_batch_results(self, batch_id: str) -> Any:
        payload = self._request("GET", f"/api/v1/batches/{batch_id}/results")
        return payload["data"] if isinstance(payload, dict) and "data" in payload else payload

    def usage(self) -> dict[str, Any]:
        payload = self._request("GET", "/api/v1/usage")
        return payload["data"] if isinstance(payload, dict) and "data" in payload else payload
