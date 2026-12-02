-- Existing staff-only deliveries keep their original meaning and remain dispatchable.
ALTER TABLE mentoring.staff_sms_deliveries
  ADD COLUMN recipient_participant_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN has_manual_recipient boolean NOT NULL DEFAULT false,
  DROP CONSTRAINT staff_sms_deliveries_recipient_staff_ids_check,
  ADD CONSTRAINT staff_sms_deliveries_recipient_count_check CHECK (
    cardinality(recipient_staff_ids) + cardinality(recipient_participant_ids)
      + CASE WHEN has_manual_recipient THEN 1 ELSE 0 END BETWEEN 1 AND 500
  );

CREATE INDEX staff_sms_deliveries_participants_idx
  ON mentoring.staff_sms_deliveries USING gin(recipient_participant_ids);
