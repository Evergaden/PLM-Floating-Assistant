const tutorials = new Map([
  ['size-image', '尺寸图'],
  ['parameter-image', '参数图'],
  ['batch-excel', '批量生成 Excel'],
  ['single-excel', '单个 SKU 导出 Excel'],
]);

const controlScript = `
const video = document.querySelector('video');
const play = document.querySelector('#play');
const status = document.querySelector('#play-status');
play.hidden = false;
play.addEventListener('click', async () => {
  status.textContent = '';
  try {
    await video.play();
    if (document.activeElement === play) video.focus();
    play.hidden = true;
  } catch {
    status.textContent = '视频暂时无法播放，请重试。';
  }
});
`;

function playerPage(slug, title, headOnly) {
  const html = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · 浮绒教程</title>
<style>
  :root { font: 16px/1.5 system-ui, sans-serif; color: #28203f; background: #f6f4fc; }
  body { margin: 0; }
  main { max-width: 64rem; margin: 0 auto; padding: clamp(1rem, 5vw, 3rem); }
  h1 { margin: 0 0 1rem; font-size: clamp(1.35rem, 4vw, 2rem); }
  button { margin: 0 0 1rem; border: 0; border-radius: .55rem; padding: .6rem 1rem; background: #6334ca; color: #fff; font: inherit; cursor: pointer; }
  video { display: block; width: 100%; aspect-ratio: 16 / 9; background: #181329; border-radius: .75rem; }
</style>
<script defer src="./player.js"></script>
<main>
  <h1 id="title">${title}</h1>
  <button type="button" id="play" hidden>播放教程</button>
  <span id="play-status" role="status"></span>
  <video controls playsinline preload="none" aria-labelledby="title" src="./${slug}.mp4">
    <a href="./${slug}.mp4">打开 MP4</a>
  </video>
</main>
</html>`;
  return new Response(headOnly ? null : html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; media-src 'self'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
    },
  });
}

async function serveVideo(request, bucket, key) {
  const headOnly = request.method === 'HEAD';
  const rangeHeader = request.headers.get('Range') || '';
  let ranged = !headOnly && /^bytes=(?:\d+-\d*|-\d+)$/i.test(rangeHeader.trim());
  const ifRange = request.headers.get('If-Range');
  if (ranged && ifRange) {
    const meta = await bucket.head(key);
    if (!meta) return new Response(null, { status: 404 });
    ranged = ifRange === meta.httpEtag;
  }
  let object;
  try {
    object = headOnly
      ? await bucket.head(key)
      : await bucket.get(key, { range: ranged ? request.headers : undefined });
  } catch (error) {
    if (!String(error?.message).endsWith('(10039)')) throw error;
    const meta = await bucket.head(key);
    return meta ? new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${meta.size}`, 'Accept-Ranges': 'bytes' },
    }) : new Response(null, { status: 404 });
  }
  if (!object) return new Response(null, { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('Content-Type', 'video/mp4');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  const { offset, length } = object.range || {};
  if (ranged && typeof offset === 'number' && length > 0) {
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('Content-Length', String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set('Content-Length', String(object.size));
  return new Response(headOnly ? null : object.body, { headers });
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const pathname = new URL(request.url).pathname.replace(/^\/tutorials\//, '/');
    if (pathname === '/health') {
      return new Response(request.method === 'HEAD' ? null : 'ok', {
        status: env.TUTORIALS ? 200 : 503,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (pathname === '/v1/player.js') {
      return new Response(request.method === 'HEAD' ? null : controlScript, {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
      });
    }
    const match = /^\/v1\/([a-z-]+)\.(html|mp4)$/.exec(pathname);
    if (!match || !tutorials.has(match[1])) return new Response(null, { status: 404 });
    const [, slug, type] = match;
    return type === 'html'
      ? playerPage(slug, tutorials.get(slug), request.method === 'HEAD')
      : serveVideo(request, env.TUTORIALS, `v1/${slug}.mp4`);
  },
};
