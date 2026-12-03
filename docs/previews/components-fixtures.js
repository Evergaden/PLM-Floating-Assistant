// Local adapter for the renderers. Business actions run against these fixtures.
const PANEL_ID = 'plm-floating-helper';
const ASSIGNED_DESIGN_TASK_ENDPOINT = '/preview/design';
const CLOUD_BACKUP_API_BASE = '../../cloudflare/plm-cloud-backup/static';
const TOOLTIP = { pin: '置顶 SKU', unpin: '取消置顶' };
const state = { toastToken: 0, userPlanStatus: { tier: 'free', name: 'preview' }, userPlanStatusName: 'preview' };
const previewSkus = [
  { sku: 'SKU00008152', name: '神经酰胺保湿霜', developerName: '开发一组', projectStatus: '待定稿' },
  { sku: 'SKU00009317', name: '清爽防晒乳', developerName: '开发二组', projectStatus: '已定稿' },
];
const previewWaterfallSkus = [
  { id: 'gum-gel', name: '牙龈养护凝胶', image: 'assets/sku-waterfall-gum-gel.png' },
  { id: 'eye-patch', name: '眼周护理贴', image: 'assets/sku-waterfall-eye-patch.png' },
  { id: 'wipes', name: '男士私处湿巾', image: 'assets/sku-waterfall-wipes.png' },
  { id: 'lip-balm', name: '保湿滋养变色唇膏', image: 'assets/sku-waterfall-lip-balm.png' },
  { id: 'foundation', name: '二合一变色粉底液', image: 'assets/sku-waterfall-foundation.png' },
  { id: 'unnamed', name: '未命名产品' },
];
const previewQueue = [
  { id: 'ready', sku: previewSkus[0].sku, name: '标签说明图', status: 'success', progress: 1 },
  { id: 'running', sku: previewSkus[1].sku, name: '标签说明图', status: 'processing', step: '正在准备图片', progress: .52 },
  { id: 'error', sku: 'SKU00008349', name: '标签说明图', status: 'error', error: '效果图未找到', progress: 0 },
];

function loadData(sku) { return previewSkus.find((item) => item.sku === sku); }
function getSkuListImageUrl() { return ''; }
function neutralizeTechnicalTerms(value) { return String(value ?? ''); }
function hasCurrentPrivacyConsent() { return true; }
function applyThemeToPortal(layer) {
  layer.classList.add('pfh-theme-portal');
  layer.dataset.pfhTheme = document.documentElement.dataset.pfhTheme;
}
