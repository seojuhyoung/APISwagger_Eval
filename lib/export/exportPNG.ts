/**
 * 결과 화면을 PNG로 내보낸다. html2canvas는 초기 번들 부담을 줄이기 위해 동적 로드한다.
 */
type Html2CanvasModule = {
  default: (el: HTMLElement) => Promise<HTMLCanvasElement>;
};

export async function exportNodeAsPNG(
  node: HTMLElement,
  filename: string
): Promise<void> {
  let mod: Html2CanvasModule | null = null;
  try {
    mod = (await import("html2canvas")) as Html2CanvasModule;
  } catch {
    mod = null;
  }
  if (!mod) {
    alert(
      "PNG 익스포트는 html2canvas가 필요합니다.\n`npm i html2canvas` 후 다시 시도하세요."
    );
    return;
  }
  const canvas = await mod.default(node);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, filename);
    URL.revokeObjectURL(url);
  }, "image/png");
}

function triggerDownload(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
