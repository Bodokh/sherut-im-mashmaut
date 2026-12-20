-- Keep the operational role for existing assignments. A head appointment
-- grants mentoring oversight only and never changes organization ownership.
ALTER TABLE mentoring.memberships
  ADD COLUMN department_head text,
  ADD CONSTRAINT memberships_department_head CHECK (
    department_head IS NULL OR (
      department_head IN ('national', 'military') AND role <> 'ceo'
      AND active AND auth_user_id IS NOT NULL
    )
  ),
  -- The original unnamed SMS mute check in 001_initial.sql.
  DROP CONSTRAINT memberships_check1,
  ADD CONSTRAINT memberships_sms_mute CHECK (
    NOT sms_muted OR role = 'ceo' OR department_head IS NOT NULL
  );

CREATE UNIQUE INDEX memberships_department_head_unique
  ON mentoring.memberships (organization_id, department_head)
  WHERE department_head IS NOT NULL;
