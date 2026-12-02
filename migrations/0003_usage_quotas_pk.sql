-- shipsite_usage_quotas was created in 0001 without the unique constraint its
-- ON CONFLICT upsert addresses, so quotaBump's prepared statement failed and
-- every route that bumps a quota (client events, Pro separations) returned
-- 500 after its first insert. Rebuild it with the key the helpers use:
-- visitor_id carries the quota key (a 32-hex visitor hash, or "acct:<email>"
-- for account-scoped quotas), with account_email kept for reference only.
CREATE TABLE shipsite_usage_quotas_rebuilt (
  visitor_id TEXT NOT NULL,
  account_email TEXT NOT NULL DEFAULT '',
  route TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor_id, route, period)
);
INSERT OR IGNORE INTO shipsite_usage_quotas_rebuilt (visitor_id, account_email, route, period, count)
  SELECT visitor_id, account_email, route, period, count FROM shipsite_usage_quotas;
DROP TABLE shipsite_usage_quotas;
ALTER TABLE shipsite_usage_quotas_rebuilt RENAME TO shipsite_usage_quotas;
