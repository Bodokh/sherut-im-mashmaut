-- Existing profiles keep their revision and both channels' permissions.
ALTER TABLE newsletter.contacts ADD COLUMN custom_fields jsonb NOT NULL DEFAULT '{}'
  CHECK (jsonb_typeof(custom_fields) = 'object' AND
         NOT jsonb_path_exists(custom_fields, 'strict $.* ? (@.type() != "string")'));

-- Append the column to retain existing grants and dependent views.
CREATE OR REPLACE VIEW newsletter.contact_directory AS
 SELECT c.organization_id,c.id,c.phone,s.email,
   coalesce(s.name,c.name) AS name, coalesce(s.language,c.language) AS language,
   coalesce(s.tags,c.tags) AS tags, coalesce(s.topics,'{}') AS topics,
   coalesce(s.source,c.source) AS source,c.created_at,c.archived,
   coalesce(p.status,'unknown') AS sms_status,
   CASE WHEN s.archived OR s.suppression IS NOT NULL THEN 'suppressed'
        ELSE coalesce(s.status,'none') END AS email_status,
   concat_ws(':',c.xmin::text,s.xmin::text,p.xmin::text) AS revision,c.custom_fields
 FROM newsletter.contacts c
 LEFT JOIN newsletter.subscribers s USING (organization_id,id)
 LEFT JOIN newsletter.sms_permissions p USING (organization_id,phone);
