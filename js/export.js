/**
 * High-resolution PNG and Animated GIF exporter for Bingo Randomizer.
 * Renders both the official The Game Awards 5x5 template and Custom Templates
 * at any target scale with identical layout and typography.
 */
(function (global) {
  'use strict';

  const BASE_W = 742;
  const BASE_H = 1024;
  const PNG_SCALE = 2;

  // Exact pixel measurements from assets/tga-template.jpg (742x1024)
  const GRID_OUTER_X = 31;
  const GRID_OUTER_Y = 272;
  const GRID_OUTER_SIZE = 681;
  const GRID_INNER_X = 37;
  const GRID_INNER_Y = 278;
  const GRID_INNER_SIZE = 669;
  const GRID_GAP = 6;

  const HEADER_X = 34;
  const HEADER_Y = 48;
  const HEADER_W = 674;
  const HEADER_H = 195;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      if (!src) {
        reject(new Error('URL de imagen vacía'));
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo cargar la imagen para exportar'));
      img.src = src;
    });
  }

  function drawImageFitted(ctx, img, x, y, w, h, mode) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;

    const ratio = mode === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    const dw = iw * ratio;
    const dh = ih * ratio;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  }

  function breakLongWord(ctx, word, maxWidth) {
    const parts = [];
    let current = '';
    for (let i = 0; i < word.length; i += 1) {
      const candidate = current + word[i];
      if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
        parts.push(current);
        current = word[i];
      } else {
        current = candidate;
      }
    }
    if (current) parts.push(current);
    return parts;
  }

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text).split(/\r?\n/);
    const lines = [];

    paragraphs.forEach((para) => {
      const trimmed = para.trim();
      if (!trimmed) {
        lines.push('');
        return;
      }
      const words = trimmed.split(/\s+/);
      let line = '';

      words.forEach((rawWord) => {
        const chunks = ctx.measureText(rawWord).width > maxWidth
          ? breakLongWord(ctx, rawWord, maxWidth)
          : [rawWord];

        chunks.forEach((chunk) => {
          const test = line ? `${line} ${chunk}` : chunk;
          if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line);
            line = chunk;
          } else {
            line = test;
          }
        });
      });

      if (line) lines.push(line);
    });

    return lines;
  }

  function drawCellTextOnly(ctx, text, x, y, size, textScale) {
    const pad = size * 0.1;
    const maxW = size - pad * 2;
    const maxH = size - pad * 2;
    const fontFamily = '"Montserrat", "Segoe UI", system-ui, -apple-system, sans-serif';
    const scaleFactor = Math.min(1.8, Math.max(0.6, (Number(textScale) || 100) / 100));

    let fontSize = Math.round(
      Math.min(size * 0.34, Math.max(size * 0.06, size * 0.165 * scaleFactor))
    );
    const minFontSize = Math.max(8, Math.round(size * 0.06));
    let lines = [];

    while (fontSize >= minFontSize) {
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
      lines = wrapLines(ctx, text, maxW);
      const lineHeight = fontSize * 1.24;
      if (lines.length * lineHeight <= maxH) {
        break;
      }
      fontSize -= 1;
    }

    ctx.font = `700 ${fontSize}px ${fontFamily}`;
    const lineHeight = fontSize * 1.24;
    const totalH = lines.length * lineHeight;
    let startY = y + (size - totalH) / 2 + lineHeight * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5f7fa';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = Math.max(2, size * 0.025);

    lines.forEach((line) => {
      if (line) {
        ctx.fillText(line, x + size / 2, startY);
      }
      startY += lineHeight;
    });

    ctx.restore();
  }

  function drawCellCaption(ctx, text, x, y, size, textScale) {
    const fontFamily = '"Montserrat", "Segoe UI", system-ui, -apple-system, sans-serif';
    const scaleFactor = Math.min(1.8, Math.max(0.6, (Number(textScale) || 100) / 100));
    const fontSize = Math.min(
      Math.round(size * 0.2),
      Math.max(9, Math.round(size * 0.095 * scaleFactor))
    );
    ctx.font = `700 ${fontSize}px ${fontFamily}`;

    const padX = size * 0.07;
    const maxW = size - padX * 2;
    const lines = wrapLines(ctx, text, maxW).slice(0, 2);
    const lineHeight = fontSize * 1.2;
    const boxH = Math.min(size * 0.44, lines.length * lineHeight + size * 0.12);
    const fadePad = size * 0.06;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, y + size - boxH - fadePad, 0, y + size);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.9)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y + size - boxH - fadePad, size, boxH + fadePad);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = Math.max(2, size * 0.02);

    let textY = y + size - lines.length * lineHeight + lineHeight * 0.5 - size * 0.04;
    lines.forEach((line) => {
      ctx.fillText(line, x + size / 2, textY);
      textY += lineHeight;
    });

    ctx.restore();
  }

  function drawPlayedStamp(ctx, x, y, size, accentStart, accentEnd, isWin, scale) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();

    const tint = ctx.createLinearGradient(x, y, x + size, y + size);
    tint.addColorStop(0, isWin ? 'rgba(36, 168, 176, 0.42)' : 'rgba(36, 168, 176, 0.30)');
    tint.addColorStop(1, isWin ? 'rgba(242, 147, 75, 0.42)' : 'rgba(242, 147, 75, 0.30)');
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, size, size);

    const ringWidth = Math.max(2, Math.round((isWin ? 3 : 2) * scale));
    ctx.strokeStyle = isWin ? accentEnd : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = ringWidth;
    ctx.strokeRect(x + ringWidth / 2, y + ringWidth / 2, size - ringWidth, size - ringWidth);

    const cx = x + size / 2;
    const cy = y + size / 2;
    const r = size * 0.22;

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    const badgeGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    badgeGrad.addColorStop(0, accentStart);
    badgeGrad.addColorStop(1, accentEnd);
    ctx.fillStyle = badgeGrad;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = Math.max(4, 6 * scale);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.36);
    ctx.lineTo(cx + r * 0.48, cy - r * 0.32);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, size * 0.045);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.restore();
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawDefaultBackdrop(ctx, scale, accentStart, accentEnd) {
    const w = BASE_W * scale;
    const h = BASE_H * scale;

    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#070b10');
    baseGrad.addColorStop(0.5, '#0c1118');
    baseGrad.addColorStop(1, '#090b10');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.24;
    const leftGlow = ctx.createRadialGradient(w * 0.12, h * 0.35, 10 * scale, w * 0.12, h * 0.35, w * 0.65);
    leftGlow.addColorStop(0, accentStart);
    leftGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(0, 0, w, h);

    const rightGlow = ctx.createRadialGradient(w * 0.88, h * 0.72, 10 * scale, w * 0.88, h * 0.72, w * 0.65);
    rightGlow.addColorStop(0, accentEnd);
    rightGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = rightGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawHeaderTitleAndBar(ctx, scale, title, areaX, areaY, areaW, areaH, accentStart, accentEnd, fontFamily, titleScale) {
    const upperTitle = title.toUpperCase();
    const scaleFactor = Math.min(1.5, Math.max(0.4, Number(titleScale) || 1));
    let fontSize = Math.round(71 * scale * scaleFactor);
    const minFontSize = Math.max(10, Math.round(20 * scale));

    while (fontSize > minFontSize) {
      ctx.font = `900 ${fontSize}px ${fontFamily}`;
      if (ctx.measureText(upperTitle).width <= areaW) break;
      fontSize -= Math.max(1, Math.round(2 * scale));
    }

    const barH = Math.max(4, Math.round(14 * scale));
    const gapBetween = Math.max(4, Math.round(16 * scale));
    const blockH = fontSize * 0.92 + gapBetween + barH;
    const topY = areaY + (areaH - blockH) / 2;

    ctx.save();
    ctx.font = `900 ${fontSize}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(upperTitle, areaX + areaW / 2, topY);

    const barW = Math.min(areaW, Math.max(areaW * 0.65, ctx.measureText(upperTitle).width));
    const barX = areaX + (areaW - barW) / 2;
    const barY = topY + fontSize * 0.92 + gapBetween;

    const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    barGrad.addColorStop(0, accentStart);
    barGrad.addColorStop(1, accentEnd);
    ctx.fillStyle = barGrad;
    drawRoundedRect(ctx, barX, barY, barW, barH, Math.max(2, 3 * scale));
    ctx.fill();
    ctx.restore();
  }

  function renderCustomTemplateChrome(ctx, scale, options, bgDrawable, logoDrawable) {
    const custom = options.customTemplate || {};
    const accentStart = custom.accentStart || '#24a8b0';
    const accentEnd = custom.accentEnd || '#f2934b';
    const bgDim = typeof custom.bgDim === 'number' ? custom.bgDim : 0.45;
    const title = (custom.title || 'BINGO').trim() || 'BINGO';

    const w = Math.round(BASE_W * scale);
    const h = Math.round(BASE_H * scale);

    if (bgDrawable) {
      drawImageFitted(ctx, bgDrawable, 0, 0, w, h, 'cover');
      ctx.fillStyle = `rgba(0, 0, 0, ${bgDim / 100 > 1 ? bgDim / 100 : (bgDim > 1 ? bgDim / 100 : bgDim)})`;
      ctx.fillRect(0, 0, w, h);
    } else {
      drawDefaultBackdrop(ctx, scale, accentStart, accentEnd);
    }

    const hx = HEADER_X * scale;
    const hy = HEADER_Y * scale;
    const hw = HEADER_W * scale;
    const hh = HEADER_H * scale;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
    ctx.fillRect(hx, hy, hw, hh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.strokeRect(hx, hy, hw, hh);
    ctx.restore();

    const fontFamily = '"Montserrat", "Segoe UI", system-ui, -apple-system, sans-serif';
    const titleScale = (Number(custom.titleScale) || 100) / 100;
    const logoSide = custom.logoSide === 'right' ? 'right' : 'left';
    const logoOffsetPx = (Number(custom.logoOffsetX) || 0) * 0.01 * w;
    const logoScale = (Number(custom.logoSize) || 100) / 100;

    if (logoDrawable) {
      const logoPadX = 26 * scale;
      const logoPadY = 20 * scale;
      const logoBoxW = 220 * scale;
      const logoBoxH = hh - logoPadY * 2;
      const gap = 24 * scale;

      const baseLogoX = logoSide === 'right'
        ? hx + hw - logoPadX - logoBoxW
        : hx + logoPadX;
      const logoCenterX = baseLogoX + logoBoxW / 2 + logoOffsetPx;
      const logoCenterY = hy + hh / 2;
      const scaledW = logoBoxW * logoScale;
      const scaledH = logoBoxH * logoScale;

      const titleX = logoSide === 'right'
        ? hx + logoPadX
        : hx + logoPadX + logoBoxW + gap;
      const titleW = hw - logoPadX * 2 - logoBoxW - gap;

      drawHeaderTitleAndBar(ctx, scale, title, titleX, hy, titleW, hh, accentStart, accentEnd, fontFamily, titleScale);

      ctx.save();
      ctx.beginPath();
      ctx.rect(hx, hy, hw, hh);
      ctx.clip();
      drawImageFitted(ctx, logoDrawable, logoCenterX - scaledW / 2, logoCenterY - scaledH / 2, scaledW, scaledH, 'contain');
      ctx.restore();
    } else {
      const innerPad = 40 * scale;
      drawHeaderTitleAndBar(ctx, scale, title, hx + innerPad, hy, hw - innerPad * 2, hh, accentStart, accentEnd, fontFamily, titleScale);
    }

    const bx = GRID_OUTER_X * scale;
    const by = GRID_OUTER_Y * scale;
    const bSize = GRID_OUTER_SIZE * scale;

    const borderGrad = ctx.createLinearGradient(bx, by, bx + bSize, by);
    borderGrad.addColorStop(0, accentStart);
    borderGrad.addColorStop(1, accentEnd);
    ctx.fillStyle = borderGrad;
    ctx.fillRect(bx, by, bSize, bSize);
  }

  function renderCardFrame(ctx, scale, options, media) {
    const isTga = options.templateMode === 'tga';
    const gridSize = isTga ? 5 : (options.gridSize || 5);
    const custom = options.customTemplate || {};
    const accentStart = isTga ? '#24a8b0' : (custom.accentStart || '#24a8b0');
    const accentEnd = isTga ? '#f2934b' : (custom.accentEnd || '#f2934b');
    const winningSet = new Set(options.winningCellIndices || []);

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    if (isTga) {
      ctx.drawImage(media.tgaImg, 0, 0, w, h);
    } else {
      renderCustomTemplateChrome(ctx, scale, options, media.bgDrawable, media.logoDrawable);
    }

    const innerX = GRID_INNER_X * scale;
    const innerY = GRID_INNER_Y * scale;
    const innerSize = GRID_INNER_SIZE * scale;
    const gap = GRID_GAP * scale;
    const cellSize = (innerSize - (gridSize - 1) * gap) / gridSize;
    const cells = options.cells || [];

    for (let r = 0; r < gridSize; r += 1) {
      for (let c = 0; c < gridSize; c += 1) {
        const idx = r * gridSize + c;
        const cell = cells[idx] || { imageId: null, text: '', marked: false, fit: 'inherit' };
        const x = innerX + c * (cellSize + gap);
        const y = innerY + r * (cellSize + gap);

        if (!isTga) {
          ctx.fillStyle = '#030508';
          ctx.fillRect(x, y, cellSize, cellSize);
        }

        const drawable = cell.imageId ? media.getCellDrawable(cell.imageId) : null;
        const fitMode = cell.fit && cell.fit !== 'inherit' ? cell.fit : (options.defaultFit || 'cover');
        const text = (cell.text || '').trim();

        if (drawable) {
          ctx.fillStyle = '#030508';
          ctx.fillRect(x, y, cellSize, cellSize);
          drawImageFitted(ctx, drawable, x, y, cellSize, cellSize, fitMode);
          if (text) {
            if (cell.textPos === 'center') {
              ctx.save();
              ctx.beginPath();
              ctx.rect(x, y, cellSize, cellSize);
              ctx.clip();
              ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
              ctx.fillRect(x, y, cellSize, cellSize);
              ctx.restore();
              drawCellTextOnly(ctx, text, x, y, cellSize, cell.textScale);
            } else {
              drawCellCaption(ctx, text, x, y, cellSize, cell.textScale);
            }
          }
        } else if (text) {
          ctx.fillStyle = '#030508';
          ctx.fillRect(x, y, cellSize, cellSize);
          drawCellTextOnly(ctx, text, x, y, cellSize, cell.textScale);
        }

        if (options.includeMarks && cell.marked) {
          drawPlayedStamp(ctx, x, y, cellSize, accentStart, accentEnd, winningSet.has(idx), scale);
        }
      }
    }
  }

  function triggerBlobDownload(blob, filename) {
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
  }

  async function loadStaticImageMap(options) {
    const imageMap = new Map();
    const cells = options.cells || [];
    const promises = [];

    cells.forEach((cell) => {
      if (cell && cell.imageId && options.imageUrls && options.imageUrls[cell.imageId]) {
        const url = options.imageUrls[cell.imageId];
        if (!imageMap.has(cell.imageId)) {
          imageMap.set(cell.imageId, null);
          promises.push(
            loadImage(url)
              .then((img) => imageMap.set(cell.imageId, img))
              .catch(() => imageMap.set(cell.imageId, null))
          );
        }
      }
    });

    await Promise.all(promises);
    return imageMap;
  }

  async function exportToPng(options) {
    const canvas = document.createElement('canvas');
    canvas.width = BASE_W * PNG_SCALE;
    canvas.height = BASE_H * PNG_SCALE;
    const ctx = canvas.getContext('2d');
    const isTga = options.templateMode === 'tga';

    const [tgaImg, bgDrawable, logoDrawable, imageMap] = await Promise.all([
      isTga ? loadImage(global.DEFAULT_TGA_TEMPLATE_DATA_URL) : Promise.resolve(null),
      !isTga && options.customBgUrl ? loadImage(options.customBgUrl).catch(() => null) : Promise.resolve(null),
      !isTga && options.customLogoUrl ? loadImage(options.customLogoUrl).catch(() => null) : Promise.resolve(null),
      loadStaticImageMap(options)
    ]);

    renderCardFrame(ctx, PNG_SCALE, options, {
      tgaImg,
      bgDrawable,
      logoDrawable,
      getCellDrawable: (id) => imageMap.get(id) || null
    });

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      throw new Error('No se pudo generar el archivo PNG');
    }

    const filename = options.filename || (isTga ? 'bingo-the-game-awards.png' : 'mi-bingo-personalizado.png');
    triggerBlobDownload(blob, filename);
  }

  function getGifFrameAtTime(decodedGif, timeMs) {
    const frames = decodedGif.frames;
    if (!frames || frames.length === 0) return null;
    if (frames.length === 1) return frames[0].canvas;
    const t = timeMs % decodedGif.totalDurationMs;
    for (let i = 0; i < frames.length; i += 1) {
      if (t < frames[i].endMs) {
        return frames[i].canvas;
      }
    }
    return frames[frames.length - 1].canvas;
  }

  async function resolveMediaAsset(blob, fallbackUrl, codec) {
    if (blob && codec) {
      try {
        const isAnim = await codec.isAnimatedGifBlob(blob);
        if (isAnim) {
          const decoded = await codec.decodeGifBlob(blob);
          if (decoded && decoded.isAnimated && decoded.frames.length > 1) {
            return { type: 'gif', decoded };
          }
        }
      } catch (_err) {
        // Fallback to static image below
      }
    }
    if (fallbackUrl) {
      try {
        const img = await loadImage(fallbackUrl);
        return { type: 'static', img };
      } catch (_err) {
        return null;
      }
    }
    return null;
  }

  async function exportToGif(options) {
    const codec = global.BingoGifCodec;
    if (!codec) {
      throw new Error('Gif codec no disponible');
    }

    const report = (payload) => {
      if (typeof options.onProgress === 'function') {
        options.onProgress(payload);
      }
    };

    const isCancelled = () => Boolean(options.signal && options.signal.cancelled);

    report({ stage: 'decoding', percent: 4 });

    const isTga = options.templateMode === 'tga';
    const targetW = options.quality === 'hd' ? 742 : 540;
    const scale = targetW / BASE_W;
    const targetH = Math.round(BASE_H * scale);
    const fps = Number(options.fps) === 15 ? 15 : 12;

    const cells = options.cells || [];
    const uniqueIds = new Set();
    cells.forEach((cell) => {
      if (cell && cell.imageId) uniqueIds.add(cell.imageId);
    });

    const assetMap = new Map();
    const tasks = [];

    const tgaPromise = isTga ? loadImage(global.DEFAULT_TGA_TEMPLATE_DATA_URL) : Promise.resolve(null);
    const bgPromise = !isTga
      ? resolveMediaAsset(options.customBgBlob, options.customBgUrl, codec)
      : Promise.resolve(null);
    const logoPromise = !isTga
      ? resolveMediaAsset(options.customLogoBlob, options.customLogoUrl, codec)
      : Promise.resolve(null);

    uniqueIds.forEach((id) => {
      const blob = options.imageBlobs ? options.imageBlobs[id] : null;
      const url = options.imageUrls ? options.imageUrls[id] : null;
      tasks.push(
        resolveMediaAsset(blob, url, codec).then((res) => {
          if (res) assetMap.set(id, res);
        })
      );
    });

    const [tgaImg, bgAsset, logoAsset] = await Promise.all([tgaPromise, bgPromise, logoPromise, ...tasks]);
    if (isCancelled()) return { cancelled: true };

    const animatedGifs = [];
    if (bgAsset && bgAsset.type === 'gif') animatedGifs.push(bgAsset.decoded);
    if (logoAsset && logoAsset.type === 'gif') animatedGifs.push(logoAsset.decoded);
    assetMap.forEach((asset) => {
      if (asset.type === 'gif') animatedGifs.push(asset.decoded);
    });

    let loopDurationMs = 1000;
    if (options.durationMode === '3') {
      loopDurationMs = 3000;
    } else if (options.durationMode === '5') {
      loopDurationMs = 5000;
    } else if (animatedGifs.length > 0) {
      const maxDur = animatedGifs.reduce((m, g) => Math.max(m, g.totalDurationMs), 0);
      if (maxDur < 1200) {
        const repeatCount = Math.min(4, Math.ceil(1200 / maxDur));
        loopDurationMs = Math.min(2400, maxDur * repeatCount);
      } else {
        loopDurationMs = Math.min(4500, maxDur);
      }
    } else {
      loopDurationMs = 500;
    }

    const frameDelayMs = Math.round(1000 / fps);
    const totalFrames = animatedGifs.length > 0
      ? Math.max(2, Math.round(loopDurationMs / frameDelayMs))
      : 2;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const encoder = codec.createGifEncoder(targetW, targetH);

    for (let f = 0; f < totalFrames; f += 1) {
      if (isCancelled()) return { cancelled: true };

      const timeMs = f * frameDelayMs;

      const bgDrawable = bgAsset
        ? (bgAsset.type === 'gif' ? getGifFrameAtTime(bgAsset.decoded, timeMs) : bgAsset.img)
        : null;
      const logoDrawable = logoAsset
        ? (logoAsset.type === 'gif' ? getGifFrameAtTime(logoAsset.decoded, timeMs) : logoAsset.img)
        : null;

      renderCardFrame(ctx, scale, options, {
        tgaImg,
        bgDrawable,
        logoDrawable,
        getCellDrawable: (id) => {
          const asset = assetMap.get(id);
          if (!asset) return null;
          return asset.type === 'gif' ? getGifFrameAtTime(asset.decoded, timeMs) : asset.img;
        }
      });

      const rgba = ctx.getImageData(0, 0, targetW, targetH).data;
      encoder.addFrame(rgba, animatedGifs.length > 0 ? frameDelayMs : 500);

      const percent = Math.round(10 + ((f + 1) / totalFrames) * 86);
      report({
        stage: 'encoding',
        percent,
        currentFrame: f + 1,
        totalFrames
      });

      // Yield to event loop so progress bar renders smoothly and Cancel stays responsive
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    if (isCancelled()) return { cancelled: true };

    report({ stage: 'finishing', percent: 98 });
    const gifBlob = encoder.finish();

    const filename = options.filename || (isTga ? 'bingo-the-game-awards.gif' : 'mi-bingo-personalizado.gif');
    triggerBlobDownload(gifBlob, filename);
    report({ stage: 'done', percent: 100, currentFrame: totalFrames, totalFrames });
    return { cancelled: false, sizeBytes: gifBlob.size, totalFrames };
  }

  global.BingoExporter = {
    exportToPng,
    exportToGif
  };
})(window);
