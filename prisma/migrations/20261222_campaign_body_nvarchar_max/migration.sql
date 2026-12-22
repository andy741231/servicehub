-- EmailCampaign.bodyHtml was a plain `String` in schema.prisma, which Prisma maps
-- to NVARCHAR(1000) on SQL Server: a campaign email over 1,000 characters,
-- formatting included, could not be saved. (Templates already use MAX.)
-- Widening to NVARCHAR(MAX) keeps every existing value; re-running is harmless.
ALTER TABLE [dbo].[EmailCampaign] ALTER COLUMN [bodyHtml] NVARCHAR(MAX) NOT NULL;
