-- Per-page navigation display config and site-wide navigation behavior settings.
-- Idempotent: guarded with IF NOT EXISTS so this migration is safe to run on
-- databases where the columns were already added by `prisma db push`.
IF NOT EXISTS (
  SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_NAME = 'WebPage' AND COLUMN_NAME = 'navConfig'
)
BEGIN
  ALTER TABLE [WebPage] ADD [navConfig] NVARCHAR(MAX) NULL;
END

IF NOT EXISTS (
  SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_NAME = 'WebSiteStyle' AND COLUMN_NAME = 'navSettings'
)
BEGIN
  ALTER TABLE [WebSiteStyle] ADD [navSettings] NVARCHAR(MAX) NULL;
END
