-- Every funnel event carries the deployment's fixed Shipsite project id, so
-- events of different projects in one database can be told apart. Nullable:
-- rows written before this column existed are left untouched (their origin is
-- not re-stamped without independent server evidence). The value is set by the
-- Worker from its SHIPSITE_PROJECT_ID var at the moment each event happens;
-- it is never accepted from a request or page props.
ALTER TABLE shipsite_events ADD COLUMN shipsite_project_id TEXT;
