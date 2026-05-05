/**
 * 결과 화면을 PNG로 내보낸다. html2canvas는 선택 의존성으로 동적 로드.
 * 미설치 환경에서는 친화적 안내만 보여준다.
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
    // @ts-expect-error optional dep at runtime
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
