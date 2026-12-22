// Sends scheduled campaigns when their time comes: looks once a minute.
//
// Off unless EMAIL_SCHEDULE_ENABLED=true. Staging and local copies can hold the
// same email account and copies of the same lists, so only production may send
// by itself. In Azure, make it a slot setting so that it stays there in a swap.
import prisma from '../db/client.js';
import { deliverCampaign, pauseInterrupted } from '../services/campaignSender.js';

const TOO_LATE_MS = 24 * 60 * 60 * 1000;

export const scheduledSendingOn = () => process.env.EMAIL_SCHEDULE_ENABLED === 'true';

export async function sendDueCampaigns(now = new Date()) {
  await pauseInterrupted(now);
  // More than a day late (the server was down, or this was off): old news, so
  // someone should decide. Also keeps a backlog from going out all at once.
  const tooLate = new Date(now.getTime() - TOO_LATE_MS);
  await prisma.emailCampaign.updateMany({
    where: { status: 'scheduled', deletedAt: null, OR: [{ scheduledAt: null }, { scheduledAt: { lt: tooLate } }] },
    data: { status: 'paused' },
  });
  const due = await prisma.emailCampaign.findMany({
    where: { status: 'scheduled', deletedAt: null, scheduledAt: { lte: now } },
    orderBy: { scheduledAt: 'asc' },
    select: { id: true },
  });
  for (const { id } of due) {
    try {
      const { sent, bounced } = await deliverCampaign(id, { dueBy: now });
      console.log(`[campaigns] ${id} sent to ${sent}, failed for ${bounced}`);
    } catch (error) {
      console.error(`[campaigns] ${id} not sent:`, error.message);
    }
  }
}

let timer = null;
let busy = false; // a long list can take more than a minute

export function startScheduledCampaigns() {
  if (timer || !scheduledSendingOn()) return;
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await sendDueCampaigns();
    } catch (error) {
      console.error('[campaigns] could not look for scheduled campaigns:', error.message);
    } finally {
      busy = false;
    }
  }, 60_000);
  timer.unref();
}
