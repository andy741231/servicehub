/**
 * Files of the website (Assets): what the server takes is what the browser offers.
 */

/** The most one file may hold. Production lets that much through in web.config. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const FILE_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif', 'image/svg+xml'],
  video: ['video/mp4', 'video/webm', 'video/ogg'],
  audio: ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/x-wav', 'audio/ogg'],
  document: [
    'application/pdf',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ],
};
export const ALL_FILE_TYPES = Object.values(FILE_TYPES).flat();

/** 'image', 'video', 'audio' or 'document' */
export const kindOfFile = (mimeType) => /^(image|video|audio)\//.exec(mimeType || '')?.[1] || 'document';
