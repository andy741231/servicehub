import express from 'express';
import { extname } from 'path';

/**
 * Files people uploaded (/uploads). They come from the website's own address,
 * so a web page or script among them would run as part of the site, with the
 * rights of whoever is signed in. Pictures, sound, video and PDFs open as
 * usual; anything else is only offered as a download.
 */
const OPENS_IN_BROWSER = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.bmp', '.ico',
  '.mp4', '.m4v', '.mov', '.webm', '.ogv', '.ogg', '.mp3', '.m4a', '.wav',
  '.pdf',
]);

export const uploadedFiles = (folder) => express.static(folder, {
  index: false,
  setHeaders: (res, path) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (OPENS_IN_BROWSER.has(extname(path).toLowerCase())) return;
    res.setHeader('Content-Disposition', 'attachment');
    // A drawing (.svg) still shows, with its own styles, where a page uses it as a picture.
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  },
});
