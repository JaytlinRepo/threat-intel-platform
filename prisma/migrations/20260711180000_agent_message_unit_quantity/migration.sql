-- Agent turns now share the daily Usage pool (1 unit each). Prior token-metered
-- quantities would otherwise exhaust that pool immediately.
UPDATE "UsageEvent"
SET quantity = 1
WHERE kind = 'agent_message'
  AND quantity <> 1;
