  // Scaled preview of the supplied artwork with its alpha channel preserved.
  const SIZE_IMAGE_ARTWORK_EXAMPLE_URL = CLOUD_ASSET_FALLBACK_API_BASE + "/assets/remote/userscript/size-image-artwork-example-v1.webp";

  function sizeImageArtworkExampleHtml() {
    return '<figure class="pfh-size-image-artwork-example"><figcaption>' +
      '<span class="pfh-effect-intro-cache-title">先导出包装平面展开图</span>' +
      '<p>像示例一样从设计软件导出完整的包装展开图，再上传、拖入或粘贴。确认尺寸后即可导出带标注的 JPG。</p>' +
      '<p>纸盒刀模用透明 PNG，棋盘格表示透明区域。标签和印刷稿可用 PNG 或 JPG。</p>' +
      '</figcaption><img src="' + SIZE_IMAGE_ARTWORK_EXAMPLE_URL + '" width="291" height="464" decoding="async" alt="唇油包装展开图，顶部和底部的棋盘格标出透明区域"></figure>';
  }
