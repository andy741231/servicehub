// Sends a campaign to its list, to each person at most once. Send Now and the
// scheduler both come through here, perhaps at the same moment.
//
// Status: draft or scheduled → sending → sent. "paused" is a campaign that
// stopped before everyone had it: Send Now then goes on with the others.
import prisma from '../db/client.js';
import { sendCampaignToMailingList } from './emailService.js';

const problem = (status, message) => Object.assign(new Error(message), { status });

// Campaigns in these states can't be changed or sent, and why.
export const LOCKED = {
  sending: 'This campaign is being sent right now.',
  sent: 'This campaign was already sent, so it can’t be changed or sent again. Create a new campaign instead.',
};

// `dueBy`: sent by the scheduler, so only if its time has come by then.
export async function deliverCampaign(id, { dueBy } = {}) {
  const before = await prisma.emailCampaign.findFirst({ where: { id, deletedAt: null }, select: { status: true } });
  if (!before) throw problem(404, 'Campaign not found');
  if (LOCKED[before.status]) throw problem(409, LOCKED[before.status]);

  // One UPDATE that only finds the campaign in its old state, so only one sender gets it.
  const { count } = await prisma.emailCampaign.updateMany({
    where: { id, deletedAt: null, status: before.status, ...(dueBy && { scheduledAt: { lte: dueBy } }) },
    data: { status: 'sending' },
  });
  if (!count) throw problem(409, 'This campaign was just changed or sent somewhere else. Reload the page to see it.');
  const setStatus = (status, more) => prisma.emailCampaign.update({ where: { id }, data: { status, ...more } });

  let campaign;
  let waiting;
  try {
    campaign = await prisma.emailCampaign.findUnique({ where: { id } }); // read now, so it's the last saved version
    if (!campaign.mailingListId) throw problem(400, 'Campaign has no mailing list assigned');
    const active = await prisma.recipient.findMany({ where: { mailingListId: campaign.mailingListId, status: 'active' } });
    const received = await prisma.emailLog.findMany({ where: { campaignId: id, status: 'sent' }, select: { recipient: true } });
    if (!active.length && !received.length) throw problem(400, 'Mailing list has no active recipients');
    const had = new Set(received.map((log) => log.recipient.toLowerCase()));
    waiting = active.filter(({ email }) => !had.has(email.toLowerCase()) && had.add(email.toLowerCase()));
  } catch (error) {
    // Nothing went out. A scheduled campaign that can't be sent waits for someone
    // to look at it; after a passing fault it's tried again a minute later.
    await setStatus(dueBy && error.status ? 'paused' : before.status).catch(() => {});
    throw error;
  }

  let result;
  try {
    result = await sendCampaignToMailingList(campaign, waiting);
  } catch (error) {
    await setStatus('paused').catch(() => {});
    throw error;
  }
  if (waiting.length && !result.sent) {
    await setStatus(dueBy ? 'paused' : before.status);
    throw problem(502, `None of the emails could be sent. ${result.lastError}`);
  }
  await setStatus('sent', { sentAt: new Date() });
  return result;
}

// A restart in the middle of sending leaves a campaign on "sending". Once
// nothing has gone out for half an hour, let someone go on with it.
export async function pauseInterrupted(now = new Date()) {
  const quietSince = new Date(now.getTime() - 30 * 60 * 1000);
  await prisma.emailCampaign.updateMany({
    where: { status: 'sending', updatedAt: { lt: quietSince }, logs: { none: { sentAt: { gte: quietSince } } } },
    data: { status: 'paused' },
  });
}
