-- Service stage is independent of service type. Existing profiles stay unknown.
SET LOCAL lock_timeout = '5s';
ALTER TABLE mentoring.participants
  ADD COLUMN service_stage text CHECK (service_stage IN ('before', 'during', 'after'));
