// The two system templates (the web builder's Templates screen): what visitors see
// while the home page isn't published, and for an address without a page.
import prisma from '../db/client.js';
import { parseJsonField } from './webPageContent.js';

const DEFAULT = {
  homeDraft: {
    title: 'Website Under Maintenance',
    heading: 'We\'ll be back soon',
    message: 'Our website is currently undergoing scheduled maintenance. We should be back shortly. Thank you for your patience.',
    bgColor: '#1e293b',
    textColor: '#f1f5f9',
    accentColor: '#3b82f6',
    showLogo: true,
    logoText: '',
    showContactEmail: false,
    contactEmail: '',
  },
  pageDraft: {
    title: 'Page Not Found',
    heading: 'Page Not Found',
    message: 'The page you\'re looking for doesn\'t exist or is not yet available.',
    bgColor: '#f9fafb',
    textColor: '#111827',
    accentColor: '#2563eb',
    showBackLink: true,
    backLinkLabel: 'Go back home',
    backLinkHref: '/',
  },
};

const withChanges = (current, changes) => ({
  homeDraft: { ...current.homeDraft, ...changes?.homeDraft },
  pageDraft: { ...current.pageDraft, ...changes?.pageDraft },
});
const stored = (record) => withChanges(DEFAULT, parseJsonField(record?.draftTemplates));

// GET /api/web/draft-templates
export const getDraftTemplates = async (req, res) => {
  try {
    res.json(stored(await prisma.webSiteStyle.findFirst()));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to get draft templates' });
  }
};

// PUT /api/web/draft-templates: one of them or both. What isn't sent stays as it is.
export const updateDraftTemplates = async (req, res) => {
  try {
    const record = await prisma.webSiteStyle.findFirst();
    const data = withChanges(stored(record), req.body);
    if (record) {
      await prisma.webSiteStyle.update({
        where: { id: record.id },
        data: { draftTemplates: JSON.stringify(data) },
      });
    } else {
      await prisma.webSiteStyle.create({
        data: {
          tokens: JSON.stringify({}),
          draftTemplates: JSON.stringify(data),
        },
      });
    }
    res.json(data);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update draft templates' });
  }
};
