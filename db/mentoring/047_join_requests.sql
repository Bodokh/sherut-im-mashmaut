-- A request is neither a participant nor a subscription. Review consumes it.
CREATE TABLE mentoring.join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES mentoring.organizations (id),
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 2 AND 160),
  phone text NOT NULL CHECK (phone ~ '^[+][1-9][0-9]{1,14}$'),
  service_type text CHECK (service_type IN ('national', 'military')),
  service_stage text CHECK (service_stage IN ('before', 'during', 'after')),
  service_place text CHECK (length(service_place) <= 240),
  service_role text CHECK (length(service_role) <= 240),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, phone)
);

CREATE INDEX join_requests_queue_idx ON mentoring.join_requests (organization_id, created_at, id);

-- Short-lived, shared across server instances. No link to individual requests.
CREATE TABLE mentoring.join_request_limits (
  source_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '10 minutes'
);
CREATE INDEX join_request_limits_expiry_idx ON mentoring.join_request_limits (expires_at);
