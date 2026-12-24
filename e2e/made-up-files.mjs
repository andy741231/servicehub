/**
 * Made-up files of the website (the Assets screen), with an API that only exists
 * in the test: nothing real is uploaded, renamed or deleted.
 */
const svg = (w, h, inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside}</svg>`;
const sky = (id, a, b) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#${id})"/>`;
export const PICTURES = {
  easter: svg(1600, 900, `${sky('e', '#f6a45c', '#fbe0b0')}<circle cx="800" cy="560" r="150" fill="#fff3cf"/><path fill="#7a4a52" d="M0 640q300-150 620-20t560-60 420 40v300H0z"/><path fill="#4b2f3f" d="M0 760q420-110 860-20t740-50v210H0z"/><path fill="#3a2330" d="M1190 490h26v36h40v24h-40v90h-26v-90h-40v-24h40z"/>`),
  lake: svg(1200, 1500, `${sky('l', '#9cc7dd', '#e8f1ee')}<path fill="#5d7f92" d="M0 760 340 300l260 330 220-250 380 460v660H0z"/><path fill="#fff" d="m340 300-90 122 62 30 40-34 58 40 28-32zM820 380l-72 82 54 26 36-30 62 30z"/><rect y="900" width="1200" height="600" fill="#7fb0bd"/><path fill="#6a9dab" d="M0 1010h1200v24H0zM140 1160h820v20H140z"/>`),
  choir: svg(1800, 1200, `${sky('c', '#2d3a5c', '#58618d')}${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${300 + i * 200}" cy="${620 - (i % 2) * 70}" r="66" fill="${['#e6b48f', '#8d5a3c', '#f0c9a8', '#6e4530'][i % 4]}"/><path fill="${i % 2 ? '#a03a4a' : '#c9a24b'}" d="M${190 + i * 200} 1200v-${440 + (i % 2) * 70}q110-90 220 0v${440 + (i % 2) * 70}z"/>`).join('')}`),
  logo: svg(900, 360, '<g fill="none" stroke="#fff" stroke-width="22"><circle cx="180" cy="180" r="130"/><path d="M180 90v180M115 150h130"/></g><g fill="#fff"><rect x="380" y="110" width="430" height="44" rx="10"/><rect x="380" y="196" width="300" height="32" rx="10"/></g>'),
};
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const page = (title, slug, more = {}) => ({ kind: 'page', title, slug, draft: true, live: true, ...more });
const made = (id, originalName, mimeType, size, day, usedOn = []) => {
  const filename = `17000000000${id.replace(/\D/g, '').padStart(2, '0')}-7-${originalName}`; // as blobStorage.js names them
  return { id, originalName, filename, mimeType, size, url: `https://files.example/${encodeURIComponent(filename)}`, createdAt: new Date(2026, 10, day, 12).toISOString(), usedOn };
};
/** The newest first. */
export const FILES = () => [
  made('f1', 'Easter sunrise.jpg', 'image/jpeg', 1_843_200, 28, [page('Home', 'home'), page('Plan a visit', 'visit', { live: false })]),
  made('f2', 'Sunday sermon.mp3', 'audio/mpeg', 21_495_808, 26, [page('Sermons', 'sermons')]),
  made('f3', 'Logo white.png', 'image/png', 48_128, 24, [{ kind: 'headerFooter', draft: true, live: true }]),
  made('f4', 'Summer camp 2026.pdf', 'application/pdf', 3_355_443, 21),
  made('f5', 'Lake retreat.jpg', 'image/jpeg', 2_411_724, 18, [page('Retreat', 'retreat', { draft: false }), { kind: 'menu', draft: true, live: true }, { kind: 'template', title: 'Event', draft: true, live: true }]),
  made('f6', 'Welcome.webm', 'video/webm', 8_703_180, 15, [page('Home', 'home')]),
  made('f7', 'Choir at Christmas.jpg', 'image/jpeg', 3_984_588, 12),
  made('f8', 'Volunteer form.docx', DOCX, 92_160, 9, [page('Serve', 'serve')]),
];
/** Their pictures and the video, for whoever asks. */
export const serveFiles = (page, video) => page.route('https://files.example/**', (route) => {
  const name = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/\d+-\d+-/, '');
  if (DRAWN[name]) return route.fulfill({ contentType: 'image/svg+xml', body: PICTURES[DRAWN[name]] });
  if (name.endsWith('.webm') && video) return route.fulfill({ contentType: 'video/webm', body: video });
  return route.fulfill({ status: 404, body: '' });
});
const DRAWN = { 'Easter sunrise.jpg': 'easter', 'Lake retreat.jpg': 'lake', 'Choir at Christmas.jpg': 'choir', 'Logo white.png': 'logo' };

/**
 * `state.files` is what the API has now, `state.sent` what was asked of it
 * besides reading. `onUpload(name)`, `onList()` and `onDelete(id)` can answer
 * themselves: return [data, status], or 'lost' (no connection).
 */
export async function mockFiles(page, { files = FILES(), elsewhere = {}, video, onUpload, onList, onDelete } = {}) {
  const state = { files, sent: [], uploads: 0 };
  await serveFiles(page, video);
  await page.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const req = route.request();
    const { pathname: path, search } = new URL(req.url());
    const answer = (given) => (given === 'lost' ? route.abort() : route.fulfill({ json: given[0], status: given[1] || 200 }));
    if (path === '/api/auth/me') return answer([{ user: { id: 'u', username: 'admin', email: 'a@example.test', name: 'Admin', roles: ['admin'], permissions: ['web'], preferences: {} } }]);
    if (path === '/api/web/assets' && req.method() === 'GET') return answer(onList?.() || [state.files]);
    const [, id, use] = /^\/api\/web\/assets\/([^/]+)(\/use)?$/.exec(path) || [];
    const file = state.files.find((f) => f.id === id);
    if (use) return answer([{ usedOn: file.usedOn, emails: 0, forms: 0, ...elsewhere[id] }]);
    if (req.method() !== 'GET') state.sent.push(`${req.method()} ${path}${search}`);
    if (path === '/api/web/assets') {
      const name = /filename="([^"]*)"/.exec(req.postDataBuffer().toString('utf8'))[1];
      const type = /Content-Type: (\S+)\r\n\r\n/.exec(req.postDataBuffer().toString('latin1'))[1];
      const own = await onUpload?.(name);
      if (own) return answer(own);
      const { usedOn, ...stored } = { ...made(`u${state.uploads += 1}`, name, type, 20_480, 1), createdAt: new Date().toISOString() };
      state.files = [{ ...stored, usedOn: [] }, ...state.files];
      return answer([stored, 201]);
    }
    if (file && req.method() === 'PATCH') { file.originalName = req.postDataJSON().name; return answer([{ id, originalName: file.originalName }]); }
    if (file && req.method() === 'DELETE') {
      const own = onDelete?.(id, search);
      if (own) return answer(own);
      const users = { usedOn: file.usedOn, emails: 0, forms: 0, ...elsewhere[id] };
      if (search !== '?used=ok' && (users.usedOn.length || users.emails || users.forms)) return answer([{ code: 'IN_USE', error: 'This file is in use.', ...users }, 409]);
      state.files = state.files.filter((f) => f !== file);
      return answer([{ ok: true }]);
    }
    return answer([{ error: 'not part of this' }, 404]);
  });
  return state;
}

/** A second of video, made by the browser itself. */
export const makeVideo = async (page) => Buffer.from(await page.evaluate(async () => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
  const pen = canvas.getContext('2d');
  const draw = (t) => {
    const sky = pen.createLinearGradient(0, 0, 0, 360); sky.addColorStop(0, '#26415e'); sky.addColorStop(1, '#d99a6c');
    pen.fillStyle = sky; pen.fillRect(0, 0, 640, 360);
    pen.fillStyle = '#fbe3bd'; pen.beginPath(); pen.arc(430 + t * 20, 210, 46, 0, 7); pen.fill();
    pen.fillStyle = '#22303f'; pen.fillRect(0, 270, 640, 90); pen.fillRect(150, 160, 120, 120); pen.beginPath(); pen.moveTo(136, 164); pen.lineTo(210, 90); pen.lineTo(284, 164); pen.fill();
  };
  draw(0);
  const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: 'video/webm;codecs=vp8' });
  const parts = []; recorder.ondataavailable = (e) => parts.push(e.data);
  const done = new Promise((resolve) => { recorder.onstop = resolve; });
  recorder.start();
  for (let i = 0; i < 12; i += 1) { draw(i / 12); await new Promise((resolve) => { setTimeout(resolve, 60); }); }
  recorder.stop(); await done;
  return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
}));
