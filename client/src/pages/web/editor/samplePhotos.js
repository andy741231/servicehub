/**
 * Drawn stand-ins for what isn't there yet, in the editor only: the photo
 * nobody has chosen (on the page and in the section list), and a map and a
 * video in the section list, which would otherwise load real ones. The site
 * never shows them.
 */
const drawing = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`;

const MOUNTAINS = '<rect width="400" height="260" fill="#bfd3ea"/><circle cx="318" cy="62" r="24" fill="#e6c98d"/><path d="M0 158 84 98l44 30L232 46l168 104v110H0z" fill="#7f9bbb"/><path d="M0 200l104-34 108 26 188-62v130H0z" fill="#4d6d95"/>';
const HILLS = '<rect width="400" height="260" fill="#d6e4ec"/><circle cx="92" cy="70" r="22" fill="#edd9ab"/><path d="M0 178c70-60 150-62 214-22s118 28 186-20v124H0z" fill="#9dbcae"/><path d="M0 214c90-44 170-30 236-6s110 20 164 0v52H0z" fill="#6f9685"/>';
const SEA = '<rect width="400" height="260" fill="#f0dfc6"/><circle cx="206" cy="128" r="34" fill="#e7b877"/><path d="M0 142h400v118H0z" fill="#8fb0c6"/><path d="M0 188c60-16 120-16 190 0s140 14 210-2v74H0z" fill="#5f87a6"/>';

/** A photo that hasn't been chosen yet. */
export const SAMPLE_PHOTO = drawing(MOUNTAINS);
/** The same as a CSS background, darkened (0–1) like the real one will be. */
export const samplePhotoBackground = (dark = 0) => `linear-gradient(rgba(0,0,0,${dark}), rgba(0,0,0,${dark})), url("${SAMPLE_PHOTO}") center / cover`;
/** The same for several photos next to each other: the n-th, from 0. */
const SAMPLE_PHOTOS = [SAMPLE_PHOTO, drawing(HILLS), drawing(SEA)];
export const samplePhoto = (n = 0) => SAMPLE_PHOTOS[n % SAMPLE_PHOTOS.length];

export const SAMPLE_MAP = drawing('<rect width="400" height="260" fill="#e9eee6"/><path d="M262 0c-14 46 26 74 18 128s-46 78-34 132h154V0z" fill="#c5dbe8"/><path d="M24 26h74v54H24zM126 26h72v54h-72zM24 112h74v60H24zM126 200h84v40h-84z" fill="#d5dfcf"/><path d="M0 96h286M0 186h262M112 0v260M212 0v260" stroke="#fff" stroke-width="11"/><path d="M0 40l330 220" stroke="#f3dfae" stroke-width="9"/><path d="M200 172s-34-34-34-58a34 34 0 0 1 68 0c0 24-34 58-34 58z" fill="#c4523f"/><circle cx="200" cy="114" r="12" fill="#fff"/>');
export const SAMPLE_VIDEO = drawing(`${MOUNTAINS}<rect width="400" height="260" fill="#0d1a2b" opacity=".5"/><circle cx="200" cy="130" r="38" fill="#fff" opacity=".94"/><path d="M188 110l34 20-34 20z" fill="#1d3450"/>`);
