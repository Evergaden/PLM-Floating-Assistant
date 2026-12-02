# 文案解析器维护

浮绒在浏览器内读取产品文案 Word，解析代码集中在 `src/copywriting-parser.module.js`。产品文案的下载、缓存与界面交互由 `src/core-detail-copywriting.module.js` 负责。

## 更新 Word 模板识别规则

1. 在 `cloudflare/plm-cloud-backup/static/assets/v1/copywriting-parser-rules/` 复制最新版 JSON。将文件名和 `version` 同时加一，保留已经发布的文件。
2. 在 `rowLabels` 中维护 Word 第一列的字段名，在 `headings` 中维护英文内容栏的标题匹配。规则采用以 `^` 开头、不区分大小写的正则。匹配第一列前，浮绒会合并单元格内的多行并去除空白。
3. 在 `cloudflare/plm-cloud-backup` 运行 `npm.cmd run assets:manifest -- <新资源版本>` 和 `npm.cmd run assets:check`，检查通过后运行 `npm.cmd run deploy`。
4. 核对线上 `/assets/manifest.json` 的 `assets.copywritingParserRules` 和对应 JSON。在浮绒设置的「云端规则版本」点「刷新全部版本」可立即检查并查看当前版本。

浮绒 3.1.72 起可读取新版模板规则。打开文案时每五分钟最多自动检查一次。网络或新版规则出错时，继续使用已缓存的有效规则，首次使用可回退至脚本内置的 17 版。恢复上一套识别规则时，将其发布为一个更高版本。

模板规则发布只更新云端资源。Word 解压、字段输出或规则格式变化时，在解析器模块中维护并按用户脚本流程发布。
