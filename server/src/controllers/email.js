import prisma from '../db/client.js';
import { sendTestEmail } from '../services/emailService.js';
import { deliverCampaign, LOCKED, pauseInterrupted } from '../services/campaignSender.js';
import { scheduledSendingOn } from '../jobs/scheduledCampaigns.js';

const SCHEDULE_OFF = 'Scheduled sending is turned off on this server, so this campaign would never go out. Use Send Now, or save it as a draft.';

export const getEmailTemplates = async (req, res) => {
  try {
    const templates = await prisma.emailTemplate.findMany({ orderBy: { updatedAt: 'desc' } });
    res.json(templates);
  } catch (error) {
    console.error('Error fetching email templates:', error);
    res.status(500).json({ error: 'Failed to fetch email templates' });
  }
};

export const getEmailTemplateById = async (req, res) => {
  try {
    const template = await prisma.emailTemplate.findUnique({ where: { id: req.params.id } });
    if (!template) return res.status(404).json({ error: 'Email template not found' });
    res.json(template);
  } catch (error) {
    console.error('Error fetching email template:', error);
    res.status(500).json({ error: 'Failed to fetch email template' });
  }
};

export const createEmailTemplate = async (req, res) => {
  try {
    const { name, subject = '', document, bodyHtml, status = 'draft' } = req.body;
    if (!name?.trim() || !document || !bodyHtml) return res.status(400).json({ error: 'Name, document, and rendered HTML are required' });
    const template = await prisma.emailTemplate.create({ data: { name: name.trim(), subject, document, bodyHtml, status } });
    res.status(201).json(template);
  } catch (error) {
    console.error('Error creating email template:', error);
    res.status(500).json({ error: 'Failed to create email template' });
  }
};

export const updateEmailTemplate = async (req, res) => {
  try {
    const { name, subject = '', document, bodyHtml, status = 'draft' } = req.body;
    if (!name?.trim() || !document || !bodyHtml) return res.status(400).json({ error: 'Name, document, and rendered HTML are required' });
    const template = await prisma.emailTemplate.update({
      where: { id: req.params.id },
      data: { name: name.trim(), subject, document, bodyHtml, status },
    });
    res.json(template);
  } catch (error) {
    console.error('Error updating email template:', error);
    res.status(500).json({ error: 'Failed to update email template' });
  }
};

export const deleteEmailTemplate = async (req, res) => {
  try {
    await prisma.emailTemplate.delete({ where: { id: req.params.id } });
    res.json({ message: 'Email template deleted successfully' });
  } catch (error) {
    console.error('Error deleting email template:', error);
    res.status(500).json({ error: 'Failed to delete email template' });
  }
};

// Campaign Controllers
export const getCampaigns = async (req, res) => {
  try {
    const campaigns = await prisma.emailCampaign.findMany({
      where: { deletedAt: null },
      include: {
        metrics: true,
        mailingList: true
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json(campaigns);
  } catch (error) {
    console.error('Error fetching campaigns:', error);
    res.status(500).json({ error: 'Failed to fetch campaigns' });
  }
};

export const getCampaignById = async (req, res) => {
  try {
    const { id } = req.params;
    const campaign = await prisma.emailCampaign.findUnique({
      where: { id },
      include: {
        metrics: true,
        mailingList: true,
        logs: {
          orderBy: { sentAt: 'desc' },
          take: 100
        }
      }
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    res.json(campaign);
  } catch (error) {
    console.error('Error fetching campaign:', error);
    res.status(500).json({ error: 'Failed to fetch campaign' });
  }
};

export const createCampaign = async (req, res) => {
  try {
    const { name, subject, bodyHtml, mailingListId, scheduledAt } = req.body;
    if (scheduledAt && !scheduledSendingOn()) return res.status(409).json({ error: SCHEDULE_OFF });

    const campaign = await prisma.emailCampaign.create({
      data: {
        name,
        subject,
        bodyHtml,
        mailingListId,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        status: scheduledAt ? 'scheduled' : 'draft'
      },
      include: {
        mailingList: true
      }
    });

    // Initialize metrics
    await prisma.campaignMetrics.create({
      data: {
        campaignId: campaign.id
      }
    });

    res.status(201).json(campaign);
  } catch (error) {
    console.error('Error creating campaign:', error);
    res.status(500).json({ error: 'Failed to create campaign' });
  }
};

export const updateCampaign = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, subject, bodyHtml, mailingListId, scheduledAt } = req.body;

    const before = await prisma.emailCampaign.findFirst({ where: { id, deletedAt: null }, select: { status: true, scheduledAt: true } });
    if (!before) return res.status(404).json({ error: 'Campaign not found' });
    const time = scheduledAt ? new Date(scheduledAt) : null;
    if (time && time.getTime() !== before.scheduledAt?.getTime() && !scheduledSendingOn()) {
      return res.status(409).json({ error: SCHEDULE_OFF });
    }

    // Not once it's going out: a page left open must not put a sent campaign back in line.
    const { count } = await prisma.emailCampaign.updateMany({
      where: { id, deletedAt: null, status: { notIn: Object.keys(LOCKED) } },
      data: {
        name,
        subject,
        bodyHtml,
        mailingListId,
        scheduledAt: time,
        status: time ? 'scheduled' : before.status === 'paused' ? 'paused' : 'draft'
      }
    });
    if (!count) return res.status(409).json({ error: LOCKED[before.status] || LOCKED.sending });

    const campaign = await prisma.emailCampaign.findUnique({
      where: { id },
      include: {
        mailingList: true,
        metrics: true
      }
    });

    res.json(campaign);
  } catch (error) {
    console.error('Error updating campaign:', error);
    res.status(500).json({ error: 'Failed to update campaign' });
  }
};

export const deleteCampaign = async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.emailCampaign.update({
      where: { id },
      data: { deletedAt: new Date() }
    });

    res.json({ message: 'Campaign deleted successfully' });
  } catch (error) {
    console.error('Error deleting campaign:', error);
    res.status(500).json({ error: 'Failed to delete campaign' });
  }
};

export const sendCampaign = async (req, res) => {
  try {
    const { id } = req.params;

    await pauseInterrupted();
    const result = await deliverCampaign(id);
    const updated = await prisma.emailCampaign.findUnique({
      where: { id },
      include: { metrics: true, mailingList: true },
    });

    res.json({ ...updated, sendResult: result });
  } catch (error) {
    console.error('Error sending campaign:', error);
    if (error.status) return res.status(error.status).json({ error: error.message });
    res.status(500).json({ error: 'Failed to send campaign: ' + error.message });
  }
};

// Test Email Controller
export const sendTestEmailController = async (req, res) => {
  try {
    const { to, subject, html } = req.body;

    if (!to) {
      return res.status(400).json({ error: 'Recipient email ("to") is required' });
    }

    await sendTestEmail(to, subject, html);
    res.json({ message: `Test email sent to ${to}` });
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(500).json({ error: 'Failed to send test email: ' + error.message });
  }
};

// Mailing List Controllers
export const getMailingLists = async (req, res) => {
  try {
    const lists = await prisma.mailingList.findMany({
      include: {
        _count: {
          select: { recipients: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const listWithCounts = lists.map(list => ({
      ...list,
      count: list._count.recipients
    }));

    res.json(listWithCounts);
  } catch (error) {
    console.error('Error fetching mailing lists:', error);
    res.status(500).json({ error: 'Failed to fetch mailing lists' });
  }
};

export const createMailingList = async (req, res) => {
  try {
    const { name, description } = req.body;

    const list = await prisma.mailingList.create({
      data: {
        name,
        description
      }
    });

    res.status(201).json(list);
  } catch (error) {
    console.error('Error creating mailing list:', error);
    res.status(500).json({ error: 'Failed to create mailing list' });
  }
};

export const updateMailingList = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    const list = await prisma.mailingList.update({
      where: { id },
      data: {
        name,
        description
      }
    });

    res.json(list);
  } catch (error) {
    console.error('Error updating mailing list:', error);
    res.status(500).json({ error: 'Failed to update mailing list' });
  }
};

export const deleteMailingList = async (req, res) => {
  try {
    const { id } = req.params;

    // Delete all recipients in the list first
    await prisma.recipient.deleteMany({
      where: { mailingListId: id }
    });

    // Then delete the list
    await prisma.mailingList.delete({
      where: { id }
    });

    res.json({ message: 'Mailing list deleted successfully' });
  } catch (error) {
    console.error('Error deleting mailing list:', error);
    res.status(500).json({ error: 'Failed to delete mailing list' });
  }
};

// Recipient Controllers
export const getRecipients = async (req, res) => {
  try {
    const { listId } = req.params;

    const recipients = await prisma.recipient.findMany({
      where: { mailingListId: listId },
      orderBy: { createdAt: 'desc' }
    });

    res.json(recipients);
  } catch (error) {
    console.error('Error fetching recipients:', error);
    res.status(500).json({ error: 'Failed to fetch recipients' });
  }
};

export const importRecipients = async (req, res) => {
  try {
    const { listId } = req.params;
    const { recipients } = req.body; // Array of { email, firstName, lastName, customFields }
    if (!Array.isArray(recipients)) return res.status(400).json({ error: 'recipients array required' });

    // SQL Server has no skipDuplicates, so leave out who is on the list already.
    // They keep their status: importing never signs up someone who unsubscribed.
    const current = await prisma.recipient.findMany({ where: { mailingListId: listId }, select: { email: true } });
    const known = new Set(current.map((r) => r.email.toLowerCase()));
    const data = [];
    for (const r of recipients) {
      const email = String(r?.email || '').trim();
      if (!email || known.has(email.toLowerCase())) continue;
      known.add(email.toLowerCase());
      data.push({
        email,
        firstName: r.firstName || null,
        lastName: r.lastName || null,
        customFields: r.customFields ? JSON.stringify(r.customFields) : null,
        mailingListId: listId
      });
    }
    const { count } = data.length ? await prisma.recipient.createMany({ data }) : { count: 0 };

    res.status(201).json({ message: `Successfully imported ${count} recipients`, count });
  } catch (error) {
    console.error('Error importing recipients:', error);
    res.status(500).json({ error: 'Failed to import recipients' });
  }
};

export const createRecipient = async (req, res) => {
  try {
    const { listId } = req.params;
    const { email, firstName, lastName, customFields } = req.body;

    const recipient = await prisma.recipient.create({
      data: {
        email,
        firstName,
        lastName,
        mailingListId: listId,
        customFields: customFields ? JSON.stringify(customFields) : null
      }
    });

    res.status(201).json(recipient);
  } catch (error) {
    console.error('Error creating recipient:', error);
    res.status(500).json({ error: 'Failed to create recipient' });
  }
};

export const deleteRecipient = async (req, res) => {
  try {
    const { id } = req.params;

    await prisma.recipient.delete({
      where: { id }
    });

    res.json({ message: 'Recipient deleted successfully' });
  } catch (error) {
    console.error('Error deleting recipient:', error);
    res.status(500).json({ error: 'Failed to delete recipient' });
  }
};

// Analytics Controllers
export const getCampaignAnalytics = async (req, res) => {
  try {
    const { id } = req.params;

    const campaign = await prisma.emailCampaign.findUnique({
      where: { id },
      include: {
        metrics: true,
        logs: {
          orderBy: { sentAt: 'desc' }
        }
      }
    });

    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    res.json(campaign);
  } catch (error) {
    console.error('Error fetching campaign analytics:', error);
    res.status(500).json({ error: 'Failed to fetch campaign analytics' });
  }
};
