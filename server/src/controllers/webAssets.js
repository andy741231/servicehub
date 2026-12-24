import prisma from '../db/client.js';
import { uploadBlob, deleteBlob } from '../services/blobStorage.js';
import { usedElsewhere, usedOn } from '../services/webFileUse.js';

// GET /api/web/assets: the newest first. With ?use=1 each says where the website shows it.
export const listAssets = async (req, res) => {
  try {
    const assets = await prisma.webAsset.findMany({ orderBy: { createdAt: 'desc' } });
    const uses = req.query.use ? await usedOn(assets) : null;
    res.json(uses ? assets.map((asset) => ({ ...asset, usedOn: uses.get(asset.id) })) : assets);
  } catch (e) {
    console.error('Asset list error:', e);
    res.status(500).json({ error: 'Failed to list assets' });
  }
};

// POST /api/web/assets — handled after multer middleware (memoryStorage)
export const uploadAsset = async (req, res) => {
  try {
    if (!req.file) return res.status(415).json({ code: 'FILE_KIND', error: 'The website can’t use this kind of file.' });

    const { blobName, url } = await uploadBlob(
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );

    const asset = await prisma.webAsset.create({
      data: {
        filename: blobName,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        url,
      }
    });
    res.status(201).json(asset);
  } catch (e) {
    console.error('Asset upload error:', e);
    res.status(500).json({ error: 'Failed to save asset' });
  }
};

// PATCH /api/web/assets/:id { name }: what it is called here. Its address stays, so nothing that shows it changes.
export const renameAsset = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim().slice(0, 200) : '';
    if (!name) return res.status(400).json({ error: 'A file needs a name.' });
    const { count } = await prisma.webAsset.updateMany({ where: { id: req.params.id }, data: { originalName: name } });
    if (!count) return res.status(404).json({ error: 'Asset not found' });
    res.json({ id: req.params.id, originalName: name });
  } catch (e) {
    console.error('Asset rename error:', e);
    res.status(500).json({ error: 'Failed to rename asset' });
  }
};

/** Everything that would miss it: { usedOn, emails, forms } */
const usersOf = async (asset) => {
  const [uses, elsewhere] = await Promise.all([usedOn([asset]), usedElsewhere(asset)]);
  return { usedOn: uses.get(asset.id), ...elsewhere };
};

// GET /api/web/assets/:id/use
export const getAssetUse = async (req, res) => {
  try {
    const asset = await prisma.webAsset.findUnique({ where: { id: req.params.id } });
    if (!asset) return res.status(404).json({ error: 'Asset not found' });
    res.json(await usersOf(asset));
  } catch (e) {
    console.error('Asset use error:', e);
    res.status(500).json({ error: 'Failed to look up where the asset is used' });
  }
};

// DELETE /api/web/assets/:id: one that is in use only with ?used=ok, from somebody who was told where.
export const deleteAsset = async (req, res) => {
  try {
    const { id } = req.params;
    const asset = await prisma.webAsset.findUnique({ where: { id } });
    if (!asset) return res.status(404).json({ error: 'Asset not found' });

    if (req.query.used !== 'ok') {
      const users = await usersOf(asset);
      if (users.usedOn.length || users.emails || users.forms) return res.status(409).json({ code: 'IN_USE', error: 'This file is in use.', ...users });
    }
    await deleteBlob(asset.filename);
    await prisma.webAsset.delete({ where: { id } });
    res.json({ ok: true });
  } catch (e) {
    console.error('Asset delete error:', e);
    res.status(500).json({ error: 'Failed to delete asset' });
  }
};
