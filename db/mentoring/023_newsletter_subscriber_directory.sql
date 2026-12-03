CREATE INDEX newsletter_subscribers_directory ON newsletter.subscribers (organization_id, created_at DESC, id);
