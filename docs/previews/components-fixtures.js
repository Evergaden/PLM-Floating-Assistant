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
