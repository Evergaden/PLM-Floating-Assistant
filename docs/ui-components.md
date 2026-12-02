# 浮绒组件库

用浏览器打开 [交互目录](previews/components.html)。目录可搜索，支持浅色和黑夜主题，宽度可以调到 260 px。选择「重置示例」即可恢复每个演示的初始状态。SKU、统计和上传数据均为本地示例。

## 目录

| 类别 | 收录内容 | 代码入口 |
| --- | --- | --- |
| 设计基础 | 主题色、图标 | 面板的 `--pfh-theme-*` 变量、`iconHtml()` |
| 基础控件 | 按钮、输入框、下拉选择、开关、分段切换栏、尺寸输入框 | 设置样式、`installCustomSelectController()`、公共控件模块 |
| 反馈与浮层 | 问号提示、Free／Pro 弹窗、消息提示 | `uiHintHtml()`、`ensureProUpgradeDialog()`、`showToast()` |
| 业务组件 | SKU 卡片、任务数量卡、终审点阵图、上传队列 | `workspaceSkuRowHtml()`、`homePlmTaskCountsHtml()`、`homeFinalAuditDayHtml()`、`magicToyLabelViewHtml()` |

交互目录直接加载产品的渲染函数和样式。按钮状态及输入校验是独立示例，业务数据由 [预览示例](previews/components-fixtures.js) 提供。新增示例时，在 [目录入口](previews/components.js) 中加入标题、说明和渲染函数，搜索和侧栏会自动收录。

## 公共控件接口

| 控件 | 调用方式 | 现有入口 |
| --- | --- | --- |
| 问号提示 | `uiHintHtml(id, label, description)` 生成带文字说明的按钮。`id` 在页面内必须唯一。在容器初始化时调用一次 `bindUiHints(root)`，后续加入的提示也可使用。 | Free／Pro 方案卡、设置中的条码保存位置 |
| 分段切换栏 | `uiSegmentsHtml(label, items, selected)` 接收含 `value`、`label` 和可选 `action` 的选项。挂载后调用 `bindUiSegments(element)`，移除控件时调用返回值的 `disconnect()` 释放监听。业务页通过按钮点击处理内容切换。 | 今日工作台的待定稿／已定稿 |
| 厘米输入框 | `uiDimensionInputHtml(label, value, dataKey, field)` 显示一个维度和 cm 单位。`uiParseDimension(value)` 返回正数，无效时返回 NaN。`uiDimensionText(values)` 将一组有效尺寸格式化为如 `15x3cm` 的字符串，无效时返回 null。清空全部输入的含义由业务页决定。 | SKU 详情中的纸盒、标签和产品尺寸 |

公共实现位于 [ui-components.module.js](../src/ui-components.module.js)，公共样式位于 [ui-components.css](../cloudflare/plm-cloud-backup/ui-src/modules/ui-components.css)。组件挂在带有 `data-pfh-theme` 的 `#plm-floating-helper` 下，使用现有主题变量。工作台保留原有标签节点和指示器，只替换标签下方的业务内容。
