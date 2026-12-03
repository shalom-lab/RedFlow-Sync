/**
 * 多图白缝平铺首图：合成图插到第 1 张，原图仍跟在后面。
 *
 * - 1 张：不拼
 * - 2 竖/混向：左右平铺，每格≈3:4（整图自然横版，避免瘦条裁切）
 * - 2 横：上下平铺，画布 3:4
 * - 3：上 1 下 2（品字），画布 3:4
 * - ≥4：取前 4 张 2×2，画布 3:4；单格 contain 等比完整显示（竖图不裁切）
 *   四宫格：上下/左右内缝等宽且更窄，多出来的留白放到外侧边距
 *
 * 一律平铺、不旋转、不叠放遮挡。
 * 2/3 张仍 cover 填格（可能裁切）；仅 4 张保证等比全显。
 */

const PORTRAIT_W = 1080;
const PORTRAIT_H = 1440;
/** 单格目标比例（竖海报） */
const CELL_W = 810;
const CELL_H = 1080;
const GAP_RATIO = 0.022;
/** 四宫格内缝（相对画布宽）；比普通缝更窄 */
const GRID4_GAP_RATIO = 0.01;
const COVER_MIME = "image/jpeg";
const COVER_QUALITY = 0.92;
const MAX_UPLOAD_IMAGES = 9;

export type StitchCell = { x: number; y: number; w: number; h: number };

export type StitchLayout = {
  width: number;
  height: number;
  cells: StitchCell[];
};

function gapPx(basis: number): number {
  return Math.max(8, Math.round(basis * GAP_RATIO));
}

function isLandscape(width: number, height: number): boolean {
  return width > height;
}

/** 按张数与方向规划平铺格子 */
export function planStitchLayout(
  count: number,
  landscapeFlags: boolean[],
): StitchLayout | null {
  const n = Math.min(Math.max(count, 0), 4);
  if (n < 2) return null;

  if (n === 2) {
    const bothLandscape =
      landscapeFlags.slice(0, 2).filter(Boolean).length === 2;
    if (bothLandscape) {
      const g = gapPx(PORTRAIT_W);
      const cellH = Math.floor((PORTRAIT_H - g) / 2);
      return {
        width: PORTRAIT_W,
        height: PORTRAIT_H,
        cells: [
          { x: 0, y: 0, w: PORTRAIT_W, h: cellH },
          { x: 0, y: cellH + g, w: PORTRAIT_W, h: PORTRAIT_H - cellH - g },
        ],
      };
    }
    const g = gapPx(CELL_W);
    const width = CELL_W * 2 + g;
    return {
      width,
      height: CELL_H,
      cells: [
        { x: 0, y: 0, w: CELL_W, h: CELL_H },
        { x: CELL_W + g, y: 0, w: CELL_W, h: CELL_H },
      ],
    };
  }

  if (n === 3) {
    const g = gapPx(PORTRAIT_W);
    const rowH = Math.floor((PORTRAIT_H - g) / 2);
    const bottomH = PORTRAIT_H - rowH - g;
    const cellW = Math.floor((PORTRAIT_W - g) / 2);
    const rightW = PORTRAIT_W - cellW - g;
    return {
      width: PORTRAIT_W,
      height: PORTRAIT_H,
      cells: [
        { x: 0, y: 0, w: PORTRAIT_W, h: rowH },
        { x: 0, y: rowH + g, w: cellW, h: bottomH },
        { x: cellW + g, y: rowH + g, w: rightW, h: bottomH },
      ],
    };
  }

  // n === 4 的几何兜底（无单图尺寸时）；真实拼图走 planGrid4FromSizes
  const g = Math.max(6, Math.round(PORTRAIT_W * GRID4_GAP_RATIO));
  const maxCellW = Math.floor((PORTRAIT_W - g) / 2);
  const maxCellH = Math.floor((PORTRAIT_H - g) / 2);
  return planGrid4FromSizes([
    { w: maxCellW, h: maxCellH },
    { w: maxCellW, h: maxCellH },
    { w: maxCellW, h: maxCellH },
    { w: maxCellW, h: maxCellH },
  ]);
}

function containSize(
  bw: number,
  bh: number,
  maxW: number,
  maxH: number,
): { w: number; h: number } {
  const br = bw / bh;
  const tr = maxW / maxH;
  if (br > tr) {
    return { w: maxW, h: Math.max(1, Math.round(maxW / br)) };
  }
  return { h: maxH, w: Math.max(1, Math.round(maxH * br)) };
}

/**
 * 四宫格：按各图 contain 后的实际尺寸收紧等大格子；
 * 上下/左右内缝相同且更窄，画布多出来的空白均分到外侧。
 */
export function planGrid4FromSizes(
  sizes: Array<{ w: number; h: number }>,
): StitchLayout {
  const g = Math.max(6, Math.round(PORTRAIT_W * GRID4_GAP_RATIO));
  const maxCellW = Math.floor((PORTRAIT_W - g) / 2);
  const maxCellH = Math.floor((PORTRAIT_H - g) / 2);

  const fitted = [0, 1, 2, 3].map((i) => {
    const s = sizes[i];
    if (!s || s.w < 1 || s.h < 1) return { w: maxCellW, h: maxCellH };
    return containSize(s.w, s.h, maxCellW, maxCellH);
  });

  const cellW = Math.min(
    maxCellW,
    Math.max(fitted[0]!.w, fitted[1]!.w, fitted[2]!.w, fitted[3]!.w),
  );
  const cellH = Math.min(
    maxCellH,
    Math.max(fitted[0]!.h, fitted[1]!.h, fitted[2]!.h, fitted[3]!.h),
  );

  const contentW = cellW * 2 + g;
  const contentH = cellH * 2 + g;
  const ox = Math.floor((PORTRAIT_W - contentW) / 2);
  const oy = Math.floor((PORTRAIT_H - contentH) / 2);

  return {
    width: PORTRAIT_W,
    height: PORTRAIT_H,
    cells: [
      { x: ox, y: oy, w: cellW, h: cellH },
      { x: ox + cellW + g, y: oy, w: cellW, h: cellH },
      { x: ox, y: oy + cellH + g, w: cellW, h: cellH },
      { x: ox + cellW + g, y: oy + cellH + g, w: cellW, h: cellH },
    ],
  };
}

/** cover：裁切填满格子（2/3 张） */
function drawImageCover(
  ctx: OffscreenCanvasRenderingContext2D,
  bmp: ImageBitmap,
  cell: StitchCell,
): void {
  const br = bmp.width / bmp.height;
  const tr = cell.w / cell.h;
  let sx: number;
  let sy: number;
  let sw: number;
  let sh: number;
  if (br > tr) {
    sh = bmp.height;
    sw = bmp.height * tr;
    sx = (bmp.width - sw) / 2;
    sy = 0;
  } else {
    sw = bmp.width;
    sh = bmp.width / tr;
    sx = 0;
    sy = (bmp.height - sh) / 2;
  }
  ctx.drawImage(bmp, sx, sy, sw, sh, cell.x, cell.y, cell.w, cell.h);
}

/** contain：等比缩放入格、居中，留白用画布底色（4 张，竖图不裁切） */
function drawImageContain(
  ctx: OffscreenCanvasRenderingContext2D,
  bmp: ImageBitmap,
  cell: StitchCell,
): void {
  const br = bmp.width / bmp.height;
  const tr = cell.w / cell.h;
  let dw: number;
  let dh: number;
  if (br > tr) {
    dw = cell.w;
    dh = cell.w / br;
  } else {
    dh = cell.h;
    dw = cell.h * br;
  }
  const dx = cell.x + (cell.w - dw) / 2;
  const dy = cell.y + (cell.h - dh) / 2;
  ctx.drawImage(bmp, 0, 0, bmp.width, bmp.height, dx, dy, dw, dh);
}

/** 将多图拼成一张封面；不足 2 张返回 null */
export async function stitchCoverBlob(sources: Blob[]): Promise<Blob | null> {
  if (sources.length < 2) return null;

  const useCount = Math.min(sources.length, 4);
  const bitmaps: ImageBitmap[] = [];
  try {
    for (let i = 0; i < useCount; i++) {
      bitmaps.push(await createImageBitmap(sources[i]!));
    }

    const flags = bitmaps.map((b) => isLandscape(b.width, b.height));
    const layout =
      useCount === 4
        ? planGrid4FromSizes(
            bitmaps.map((b) => ({ w: b.width, h: b.height })),
          )
        : planStitchLayout(useCount, flags);
    if (!layout) return null;

    const canvas = new OffscreenCanvas(layout.width, layout.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("OffscreenCanvas 2d 不可用");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, layout.width, layout.height);

    const draw = useCount === 4 ? drawImageContain : drawImageCover;
    for (let i = 0; i < layout.cells.length; i++) {
      draw(ctx, bitmaps[i]!, layout.cells[i]!);
    }

    return await canvas.convertToBlob({
      type: COVER_MIME,
      quality: COVER_QUALITY,
    });
  } finally {
    for (const b of bitmaps) b.close();
  }
}

/**
 * 拼贴首图 + 原图列表，总数压到小红书上限 9。
 * 拼贴失败时原样返回。
 */
export async function withStitchedCover(blobs: Blob[]): Promise<Blob[]> {
  if (blobs.length < 2) return blobs;
  try {
    const cover = await stitchCoverBlob(blobs);
    if (!cover || cover.size < 100) return blobs;
    return [cover, ...blobs].slice(0, MAX_UPLOAD_IMAGES);
  } catch {
    return blobs;
  }
}
