import { EmailClient } from '@azure/communication-email';
import prisma from '../db/client.js';

const connectionString = process.env.AZURE_COMMUNICATION_CONNECTION_STRING;
const senderAddress = process.env.AZURE_COMMUNICATION_SENDER_EMAIL;

let client = null;

function getClient() {
  if (!connectionString) {
    throw new Error('AZURE_COMMUNICATION_CONNECTION_STRING is not set. Configure it in .env');
  }
  if (!client) {
    client = new EmailClient(connectionString);
  }
  return client;
}

function getSender() {
  if (!senderAddress) {
    throw new Error('AZURE_COMMUNICATION_SENDER_EMAIL is not set. Configure it in .env');
  }
  return senderAddress;
}

export async function sendEmail(to, subject, html, { plainText } = {}) {
  const emailClient = getClient();
  const from = getSender();

  const message = {
    senderAddress: from,
    recipients: { to: [{ address: to }] },
    content: { subject, html, ...(plainText ? { plainText } : {}) },
  };

  const poller = await emailClient.beginSend(message);
  // Wait for ACS to accept/reject the message (bounded — a slow poll means
  // the message was queued, not that it failed).
  const result = await Promise.race([
    poller.pollUntilDone(),
    new Promise((resolve) => setTimeout(() => resolve(null), 15000)),
  ]);
  if (result && result.status && result.status !== 'Succeeded') {
    throw new Error(`Email send failed with status: ${result.status}`);
  }
  return result;
}

export async function sendTestEmail(to, subject, html) {
  return sendEmail(to, subject || 'ServiceHub Test Email', html || '<p>This is a test email from ServiceHub.</p>');
}

// Fills in {{name}}, {{firstName}}, {{lastName}} and {{email}}, in small or
// capital letters. Blank for what isn't known about someone. The campaign
// screen lists these: keep them the same.
function personalize(text, { firstName, lastName, email }, clean) {
  const values = { firstname: firstName, lastname: lastName, name: [firstName, lastName].filter(Boolean).join(' '), email };
  return text.replace(/{{\s*(name|firstName|lastName|email)\s*}}/gi, (_, field) => clean(values[field.toLowerCase()] || ''));
}
const asHtml = (value) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const asLine = (value) => value.replace(/\s+/g, ' ');

export async function sendCampaignEmail(recipient, campaign) {
  const emailClient = getClient();
  const from = getSender();

  const message = {
    senderAddress: from,
    recipients: { to: [{ address: recipient.email }] },
    content: {
      subject: personalize(campaign.subject, recipient, asLine),
      html: personalize(campaign.bodyHtml, recipient, asHtml),
    },
  };

  const result = await emailClient.beginSend(message);
  return result;
}

export async function sendCampaignToMailingList(campaign, recipients) {
  let sent = 0;
  let bounced = 0;
  let lastError = null;

  try {
    for (const recipient of recipients) {
      let error = null;
      try {
        await sendCampaignEmail(recipient, campaign);
        sent++;
      } catch (err) {
        console.error(`Failed to send to ${recipient.email}:`, err.message);
        error = String(err.message).slice(0, 400); // the column holds 1000 characters, escaped
        lastError = error;
        bounced++;
      }
      // Written one by one: if sending is interrupted, this says who has had it.
      // If it can't be written, stop here rather than lose track.
      await prisma.emailLog.create({
        data: {
          campaignId: campaign.id,
          recipient: recipient.email,
          status: error === null ? 'sent' : 'bounced',
          metadata: error === null ? null : JSON.stringify({ error }),
        },
      });
    }
  } finally {
    // Only figures: a fault here doesn't undo what was sent.
    await prisma.campaignMetrics.upsert({
      where: { campaignId: campaign.id },
      create: { campaignId: campaign.id, sent, bounced },
      update: { sent: { increment: sent }, bounced: { increment: bounced } },
    }).catch((err) => console.error('Failed to update campaign figures:', err.message));
  }

  return { sent, bounced, total: recipients.length, lastError };
}
