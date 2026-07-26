# Intellescope OpenCTI enrichment connector (reference)

Free Developer-tier connector. Uses `pk_test_` or a live Developer API key.

```bash
export INTELLESCOPE_API_KEY=pk_test_opencti_connector
export INTELLESCOPE_BASE_URL=http://localhost:3000
python connectors/opencti/enrichment.py --type ip --value 203.0.113.10
```

Emits STIX 2.1 `opinion` + `note` JSON for OpenCTI (or any STIX-aware TIP) to ingest.
Port this pattern to MISP / Cortex / Splunk / Sentinel — do not wait for native connectors.
