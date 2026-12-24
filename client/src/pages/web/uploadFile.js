/** Adds a file to the website's files. What goes wrong is said in the error, ready to be shown. */
import api from '../../utils/api';
import { whyNot } from './files.js';

/**
 * → the stored file ({ url, … }). `kind`: the one that is wanted; `onProgress`
 * is told how far it is (0 to 1). `again` on the error: trying again can help.
 */
export async function uploadFile(file, { kind, onProgress } = {}) {
  const problem = whyNot(file, kind);
  if (problem) throw new Error(problem);
  const form = new FormData();
  form.append('file', file);
  try {
    const { data } = await api.post('/web/assets', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: ({ loaded, total }) => onProgress?.(total ? loaded / total : 0),
    });
    return data;
  } catch (error) {
    const { status, data } = error.response || {};
    if (status === 413) throw new Error(`“${file.name}” is too big for the server.`);
    if (status === 400 || status === 415) throw new Error(data?.error || `“${file.name}” is a kind of file the website can’t use.`);
    throw Object.assign(new Error(`“${file.name}” wasn’t uploaded. Check your connection and try again.`), { again: true });
  }
}
