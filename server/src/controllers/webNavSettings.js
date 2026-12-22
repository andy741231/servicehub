import prisma from '../db/client.js';
import { sanitizeNavSettings } from 'shared/webNav.js';
import { forwardsOf } from './webForwards.js';

const parse = (value) => {
  if (!value) return null;
  try { return typeof value === 'string' ? JSON.parse(value) : value; } catch { return null; }
};

export const getNavSettings = async (req, res) => {
  try {
    const style = await prisma.webSiteStyle.findFirst();
    res.json({ navSettings: sanitizeNavSettings(parse(style?.navSettings)) });
  } catch (error) {
    console.error('getNavSettings error:', error);
    res.status(500).json({ error: 'Failed to get navigation settings' });
  }
};

export const updateNavSettings = async (req, res) => {
  try {
    const navSettings = sanitizeNavSettings(req.body?.navSettings ?? req.body);
    const existing = await prisma.webSiteStyle.findFirst();
    // Old page addresses are stored alongside (see webForwards.js): keep them.
    const data = { navSettings: JSON.stringify({ ...navSettings, forwards: forwardsOf(existing) }) };
    if (existing) await prisma.webSiteStyle.update({ where: { id: existing.id }, data });
    else await prisma.webSiteStyle.create({ data: { tokens: JSON.stringify({ colors: {}, fonts: {}, spacing: {} }), ...data } });
    res.json({ navSettings });
  } catch (error) {
    console.error('updateNavSettings error:', error);
    res.status(500).json({ error: 'Failed to update navigation settings' });
  }
};
