# 浮绒组件库

用浏览器打开 [交互预览](previews/components.html)。预览页直接加载公共 JS 与 CSS，可离线使用。切换浅色或黑夜、调整预览宽度、用 Tab 键操作控件，或修改尺寸查看规范化结果。

| 控件 | 调用方式 | 现有入口 |
| --- | --- | --- |
| 问号提示 | `uiHintHtml(id, label, description)` 生成带文字说明的按钮。`id` 在页面内必须唯一。在容器初始化时调用一次 `bindUiHints(root)`，后续加入的提示也可使用。 | Free／Pro 方案卡、设置中的条码保存位置 |
| 分段切换栏 | `uiSegmentsHtml(label, items, selected)` 接收含 `value`、`label` 和可选 `action` 的选项。挂载后调用 `bindUiSegments(element)`，移除控件时调用返回值的 `disconnect()` 释放监听。业务页通过按钮点击处理内容切换。 | 今日工作台的待定稿／已定稿 |
| 厘米输入框 | `uiDimensionInputHtml(label, value, dataKey, field)` 显示一个维度和 cm 单位。`uiParseDimension(value)` 返回正数，无效时返回 NaN。`uiDimensionText(values)` 将一组有效尺寸格式化为如 `15x3cm` 的字符串，无效时返回 null。清空全部输入的含义由业务页决定。 | SKU 详情中的纸盒、标签和产品尺寸 |

公共实现位于 [ui-components.module.js](../src/ui-components.module.js)，公共样式位于 [ui-components.css](../cloudflare/plm-cloud-backup/ui-src/modules/ui-components.css)。组件挂在带有 `data-pfh-theme` 的 `#plm-floating-helper` 下，使用现有主题变量。工作台保留原有标签节点和指示器，只替换标签下方的业务内容。
