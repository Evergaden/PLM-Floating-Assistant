# 11 月成稿分析与包装校样

原稿目录是 `D:\工作\11月`。分析只读取原稿，逐文件数据和生成校样保存在忽略提交的 `work/packaging-corpus/`。工具按相对路径识别文件。同名稿、同料号的尺寸改版和不同归档状态分别保留。

## 分析结果

| 类别 | PSD、PSB、AI 源文件 | 归档 JPG、PNG |
| --- | ---: | ---: |
| 纸盒 | 258 | 244 |
| 标签 | 190 | 152 |
| 印刷 | 136 | 55 |
| 效果图、尺寸图及待归类 | 280 | 7 |
| 合计 | 864 | 458 |

- 255 份可从文件名和原稿分辨率计算常规尺寸的纸盒中，223 份同时满足画布公式和七条盒身分界参考线。其余 32 份需要独立核对结构。参考线只能确认盒身和折线位置，开窗、插舌和实际切线仍需核对轮廓。
- 256 份纸盒 PSD、PSB 中有 255 份是 CMYK。正文中已识别字段的图层字号中位数约 4.58 pt，标签约 4.21 pt。字号统计用于建议起点，每种结构和文案长度另行检查。
- 标签的文件名尺寸和原稿画布可能不同。例如同一料号的圆弧标签文件名为 10 × 6 cm，归档原稿的实测画布为 9 × 5.8 cm。匹配时需同时留存这两个尺寸及原稿轮廓。
- 100 份 AI 都可读取其 PDF 表现层，可以定位页面、文字、矢量线段。部分文字已转轮廓，PSD 还有转像素和智能对象内文案，需要进一步核查。归档 JPG、PNG 保留输出像素、渠道和分辨率等信息，用来核对最后交给流程的尺寸和格式。
- 图层数据保留位置、参考线、字号、字体、段落、图层树、显示状态和分框文案候选。欧英美代可以由地区标记、REP 和下方地址等单独图层组合。源图层编号保留在候选记录里，组合关系还需抽样复查。
- `sku-packages.json` 按 SKU 保留纸盒、标签、印刷和归档图片的组合，记录文件页数和可核对的面板数。本轮关联 268 个 SKU，其中 200 个有至少两类稿件、59 个有印刷稿。多件同类稿保留各自料号和尺寸，可用来推荐全套文件。

## 桌面工作台校样

在「包装生成」选择定稿 SKU 和文件类型，给正面图，纸盒侧面图可省略。工作台按 SKU、料号、实测尺寸匹配已核对的结构，结构有多个选择时会显示候选。模板索引默认从工作台应用数据目录读取，也可以在界面导入。它只存放结构与图层映射，当前文案从工作台本地定稿数据读取。生成在后台线程执行，保存到产品目录下独立的「包装校样」，也可以选另一个文件夹。每次输出 CMYK 分层 PSD、版面预览 PNG、3000 × 3000 的标注 JPG 和校样记录。

当前索引有 69 份纸盒结构记录、25 份标签结构记录。在桌面工作台使用 SKU00064102 的真实旧稿正面分别验证纸盒和标签。纸盒画布为 5220 × 6810 px、耗时约 6.0 秒，标签为 2700 × 1740 px、耗时约 2.7 秒，两者都是 762 ppi。Photoshop 回读及另存验证保留了纸盒 3 个和标签 4 个段落文字层。标签以归档画布实测 9 × 5.8 cm 构建，文案按原标签出现的字段和三个 REP 分区生成。

版式修订使用每份旧稿中已识别的文字层位置、字号、行距、对齐和同排标题。英文小标题用大写粗体，正文仍取当前定稿。正文与 EU、UK、US REP 按已识别的原位置分层排版，未提供的多语言用法及图标区留空。新版索引可作为 `packaging-template-catalog-layout.json` 放在工作台本地应用数据目录，或导入重新扫描得到的索引。SKU00064102 修订稿经 Photoshop 打开，纸盒与标签分别有 7 个文字层。

这个入口只出校样。量产前还需对照真实稿件检查异形轮廓、切线、出血、印刷色和固定图标、条码、日期批次框，以及对应 SKU 的定稿文案与归档格式。该样例的正面自带 1.7 FL.OZ，PLM 定稿为 1.69 FL.OZ，两处写法需要人工确认。独立印刷稿与 AI 交付仍待生成和回读验证。

## 复现

从仓库根目录在 PowerShell 运行以下命令。Illustrator 分析依赖 PyMuPDF。本地校样另需 `ag-psd@34.2.8` 和 `@napi-rs/canvas`，可放入独立的本地运行目录。

```powershell
New-Item -ItemType Directory -Force 'work/packaging-corpus' | Out-Null
python scripts/packaging/illustrator-layout.py 'D:/工作/11月' 'work/packaging-corpus/illustrator-layouts.jsonl'
node scripts/analyze-packaging-corpus.cjs 'D:/工作/11月' 'work/packaging-corpus' 'work/packaging-corpus/illustrator-layouts.jsonl'
node --test scripts/packaging/packaging-layout.test.cjs

npm.cmd install --prefix work/packaging-corpus/runtime --save-exact ag-psd@34.2.8 @napi-rs/canvas
$env:PLM_PACKAGING_DEPS = (Resolve-Path 'work/packaging-corpus/runtime').Path
$snapshot = Join-Path $env:APPDATA 'com.violet.plm-asset-workbench/finalized-products.json'
node scripts/create-packaging-proof.cjs 'work/packaging-corpus/packaging-template-catalog.json' $snapshot 'SKU00064102' 'front.png' 'work/packaging-corpus'
```

`front.png` 是该纸盒的实际正面设计。供侧面使用的设计图路径可以附在命令最后。
