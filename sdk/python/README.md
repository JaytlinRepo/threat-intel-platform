# Intellescope Python SDK

OEM / developer-platform client for `/api/v1/verdicts`, batches, usage, and free outcome write-back.

```bash
pip install -e sdk/python
```

```python
from intellescope import Client

client = Client(api_key="pk_test_your_sandbox_key", base_url="http://localhost:3000")
verdict = client.create_verdict(type="ip", value="203.0.113.10")
print(verdict["verdict"]["score"], verdict["engineVersion"])
client.report_outcome(verdict["id"], outcome="malicious")  # free, unmetered
```

Metering is **unique observables per month**. Outcome POST does not consume quota.
Redistribution rights require an OEM contract — see Terms.
