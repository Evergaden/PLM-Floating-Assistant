const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/core-download-utils.module.js'), 'utf8');
const start = source.indexOf('  async function detectParameterImageType(');
const end = source.indexOf('  function getImageSize(', start);
assert(start >= 0 && end > start);

const api = 'https://api.westmonth.com/ai/chat/api/v1/admin/image/';
const effect = 'https://oss-pro.plm.westmonth.cn/design.png';
const uploaded = 'https://ai-obj.westmonth.com/images/upload.png';
const result = 'https://ai-obj.westmonth.com/images/result.png';
const data = { sku: 'SKU00000001', skuImageSource: 'productListImage', skuImageUrl: 'https://plm.westmonth.com/thumbnail.png' };
const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const blob = new Blob([pngBytes], { type: 'image/png' });
const downloads = [];
let projectImageLookups = 0;
let skuImageLookups = 0;
let storedData = data;
let time = 0;
const context = vm.createContext({
  URL, File, FormData,
  Date: { now: () => time },
  wait: async (ms) => { time += ms; },
  loadData: () => storedData,
  fetchManualSkuProjectImage: async () => { projectImageLookups += 1; return { imageUrl: effect + '?x-oss-process=image/resize,w_400' }; },
  fetchLedgerAiImageSkuPreflight: async () => { skuImageLookups += 1; return { source: 'plm-picture', url: data.skuImageUrl }; },
  stripOssResizeParams: (url) => url.split('?')[0],
  fetchLedgerAiImageBlob: async (url) => { downloads.push(url); return blob; },
  waitForPlmBearerToken: async () => 'mock-token',
});
vm.runInContext(source.slice(start, end), context);

function reply(status, data) {
  return new Response(JSON.stringify({ code: 0, data }), { status });
}

async function run() {
  const detectedPng = await context.detectParameterImageType(new Blob([pngBytes], { type: 'image/jpeg' }));
  assert.equal(detectedPng.mimeType, 'image/png');
  assert.equal(detectedPng.extension, 'png');
  assert.equal(await context.detectParameterImageType(new Blob(['<html>not an image</html>'], { type: 'image/png' })), null);
  const file = await context.loadParameterEffectImage(data);
  assert.equal(file.name, `${data.sku}.png`);
  assert.deepEqual(downloads, ['https://plm.westmonth.com/thumbnail.png']);
  assert.equal(projectImageLookups, 0, 'a cached product-list thumbnail should be reused before querying PLM');
  assert.equal(skuImageLookups, 0, 'a cached product-list thumbnail should skip SKU-image preflight');

  data.skuImageSource = 'effectImage';
  data.skuImageUrl = effect;
  assert.equal((await context.loadParameterEffectImage(data)).name, file.name);
  assert.deepEqual(downloads, ['https://plm.westmonth.com/thumbnail.png', effect]);

  const uncached = { sku: data.sku };
  storedData = null;
  context.fetchManualSkuProjectImage = async () => ({ imageUrl: '' });
  context.fetchLedgerAiImageSkuPreflight = async () => ({ status: 'missing' });
  await assert.rejects(context.loadParameterEffectImage(uncached), /未找到当前 SKU 的效果图/);
  context.fetchLedgerAiImageSkuPreflight = async () => ({ source: 'plm-sku-pic', url: effect });
  assert.equal((await context.loadParameterEffectImage(uncached)).name, file.name);
  assert.deepEqual(downloads, ['https://plm.westmonth.com/thumbnail.png', effect, effect]);

  const originalBlobLoader = context.fetchLedgerAiImageBlob;
  context.fetchLedgerAiImageBlob = async () => new Blob(['<html>expired image URL</html>'], { type: 'image/png' });
  await assert.rejects(context.loadParameterEffectImage(data), /不是有效的 PNG、JPG 或 WebP 图片/);
  context.fetchLedgerAiImageBlob = originalBlobLoader;

  const requestPaths = [];
  context.fetchWithTimeout = async (url, timeout, options) => {
    assert(url.startsWith(api));
    assert.equal(options.headers.Authorization, 'Bearer mock-token');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    const route = url.slice(api.length);
    requestPaths.push(route);
    if (route === 'upload') {
      assert.equal(options.method, 'POST');
      assert.equal(options.body.get('type'), '1');
      assert.equal(options.body.get('file').name, file.name);
      assert.equal(options.headers['Content-Type'], undefined);
      return reply(200, { url: uploaded });
    }
    if (route === 'cutout') {
      assert.equal(options.method, 'POST');
      assert.deepEqual(JSON.parse(options.body), { color: '', image_urls: [uploaded], strategy: 'product' });
      return reply(200, { job_id: 'mock/job' });
    }
    assert.equal(route, 'get-job?job_id=mock%2Fjob');
    assert(timeout <= 15000);
    return reply(200, time < 6000 ? { status: 2, result: [] } : { status: 3, result: [[result]] });
  };
  const cutout = await context.cutoutParameterEffectImage(file);
  assert.equal(cutout.file.name, `${data.sku}-透明.png`);
  assert.equal(cutout.file.type, 'image/png');
  assert.deepEqual(requestPaths, ['upload', 'cutout', 'get-job?job_id=mock%2Fjob', 'get-job?job_id=mock%2Fjob']);
  assert.deepEqual(downloads, ['https://plm.westmonth.com/thumbnail.png', effect, effect, result]);
  context.fetchLedgerAiImageBlob = async () => new Blob(['<html>invalid cutout result</html>'], { type: 'image/png' });
  await assert.rejects(context.cutoutParameterEffectImage(file), /AI 抠图结果下载后不是有效的 PNG、JPG 或 WebP 图片/);
  context.fetchLedgerAiImageBlob = originalBlobLoader;

  context.fetchWithTimeout = async (url) => {
    assert.equal(url, api + 'upload');
    return reply(401, {});
  };
  await assert.rejects(context.cutoutParameterEffectImage(file), /未接受当前 PLM 登录授权/);
  for (const status of [2, 4]) {
    context.fetchWithTimeout = async (url) => {
      if (url === api + 'upload') return reply(200, { url: uploaded });
      if (url === api + 'cutout') return reply(200, { job_id: 'mock' });
      return reply(200, { status });
    };
    await assert.rejects(context.cutoutParameterEffectImage(file), status === 4 ? /任务失败/ : /超时/);
  }
  assert.throws(() => context.getParameterCutoutImageUrl('https://ai-obj.westmonth.com.example.org/result.png'), /图片地址/);
  console.log('Parameter effect lookup, authenticated cutout, polling and failure handling passed');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
