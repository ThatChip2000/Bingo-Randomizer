/**
 * High-resolution (2x) native HTML5 Canvas PNG exporter for Bingo Randomizer.
 * Renders both the official The Game Awards 5x5 template and Custom Templates.
 */
(function (global) {
  'use strict';

  const BASE_W = 742;
  const BASE_H = 1024;
  const SCALE = 2;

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

    const scale = mode === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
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
    const minFontSize = Math.round(size * 0.06);
    let lines = [];

    while (fontSize >= minFontSize) {
      ctx.font = `700 ${fontSize}px ${fontFamily}`;
      lines = wrapLines(ctx, text, maxW);
      const lineHeight = fontSize * 1.24;
      if (lines.length * lineHeight <= maxH) {
        break;
      }
      fontSize -= 2;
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
    ctx.shadowBlur = 6;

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
      Math.max(14, Math.round(size * 0.095 * scaleFactor))
    );
    ctx.font = `700 ${fontSize}px ${fontFamily}`;

    const padX = size * 0.07;
    const maxW = size - padX * 2;
    const lines = wrapLines(ctx, text, maxW).slice(0, 2);
    const lineHeight = fontSize * 1.2;
    const boxH = Math.min(size * 0.42, lines.length * lineHeight + size * 0.12);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();

    const grad = ctx.createLinearGradient(0, y + size - boxH - 14, 0, y + size);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.9)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y + size - boxH - 14, size, boxH + 14);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 4;

    let textY = y + size - lines.length * lineHeight + lineHeight * 0.5 - size * 0.04;
    lines.forEach((line) => {
      ctx.fillText(line, x + size / 2, textY);
      textY += lineHeight;
    });

    ctx.restore();
  }

  function drawPlayedStamp(ctx, x, y, size, accentStart, accentEnd, isWin) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, size, size);
    ctx.clip();

    // Translucent color tint
    const tint = ctx.createLinearGradient(x, y, x + size, y + size);
    tint.addColorStop(0, isWin ? 'rgba(36, 168, 176, 0.42)' : 'rgba(36, 168, 176, 0.30)');
    tint.addColorStop(1, isWin ? 'rgba(242, 147, 75, 0.42)' : 'rgba(242, 147, 75, 0.30)');
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, size, size);

    // Inner ring
    ctx.strokeStyle = isWin ? accentEnd : 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = isWin ? 6 : 4;
    ctx.strokeRect(x + 3, y + 3, size - 6, size - 6);

    // Checkmark badge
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
    ctx.shadowBlur = 12;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.36);
    ctx.lineTo(cx + r * 0.48, cy - r * 0.32);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(4, size * 0.045);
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

  async function renderCustomTemplateChrome(ctx, options) {
    const custom = options.customTemplate || {};
    const accentStart = custom.accentStart || '#24a8b0';
    const accentEnd = custom.accentEnd || '#f2934b';
    const bgDim = typeof custom.bgDim === 'number' ? custom.bgDim : 0.45;
    const title = (custom.title || 'BINGO').trim() || 'BINGO';

    // 1. Background
    if (options.customBgUrl) {
      try {
        const bgImg = await loadImage(options.customBgUrl);
        drawImageFitted(ctx, bgImg, 0, 0, BASE_W * SCALE, BASE_H * SCALE, 'cover');
        ctx.fillStyle = `rgba(0, 0, 0, ${bgDim})`;
        ctx.fillRect(0, 0, BASE_W * SCALE, BASE_H * SCALE);
      } catch (_err) {
        drawDefaultBackdrop(ctx, accentStart, accentEnd);
      }
    } else {
      drawDefaultBackdrop(ctx, accentStart, accentEnd);
    }

    // 2. Header Panel
    const hx = HEADER_X * SCALE;
    const hy = HEADER_Y * SCALE;
    const hw = HEADER_W * SCALE;
    const hh = HEADER_H * SCALE;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
    ctx.fillRect(hx, hy, hw, hh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(hx, hy, hw, hh);
    ctx.restore();

    let logoImg = null;
    if (options.customLogoUrl) {
      try {
        logoImg = await loadImage(options.customLogoUrl);
      } catch (_err) {
        logoImg = null;
      }
    }

    const fontFamily = '"Montserrat", "Segoe UI", system-ui, -apple-system, sans-serif';
    const titleScale = (Number(custom.titleScale) || 100) / 100;
    const logoSide = custom.logoSide === 'right' ? 'right' : 'left';
    const logoOffsetPx = (Number(custom.logoOffsetX) || 0) * 0.01 * (BASE_W * SCALE);
    const logoScale = (Number(custom.logoSize) || 100) / 100;

    if (logoImg) {
      const logoPadX = 26 * SCALE;
      const logoPadY = 20 * SCALE;
      const logoBoxW = 220 * SCALE;
      const logoBoxH = hh - logoPadY * 2;
      const gap = 24 * SCALE;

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

      drawHeaderTitleAndBar(ctx, title, titleX, hy, titleW, hh, accentStart, accentEnd, fontFamily, titleScale);

      ctx.save();
      ctx.beginPath();
      ctx.rect(hx, hy, hw, hh);
      ctx.clip();
      drawImageFitted(ctx, logoImg, logoCenterX - scaledW / 2, logoCenterY - scaledH / 2, scaledW, scaledH, 'contain');
      ctx.restore();
    } else {
      // Centered title + gradient bar
      const innerPad = 40 * SCALE;
      drawHeaderTitleAndBar(ctx, title, hx + innerPad, hy, hw - innerPad * 2, hh, accentStart, accentEnd, fontFamily, titleScale);
    }

    // 3. Outer Grid Gradient Border
    const bx = GRID_OUTER_X * SCALE;
    const by = GRID_OUTER_Y * SCALE;
    const bSize = GRID_OUTER_SIZE * SCALE;

    const borderGrad = ctx.createLinearGradient(bx, by, bx + bSize, by);
    borderGrad.addColorStop(0, accentStart);
    borderGrad.addColorStop(1, accentEnd);
    ctx.fillStyle = borderGrad;
    ctx.fillRect(bx, by, bSize, bSize);
  }

  function drawDefaultBackdrop(ctx, accentStart, accentEnd) {
    const w = BASE_W * SCALE;
    const h = BASE_H * SCALE;

    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#070b10');
    baseGrad.addColorStop(0.5, '#0c1118');
    baseGrad.addColorStop(1, '#090b10');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle corner glows
    ctx.save();
    ctx.globalAlpha = 0.24;
    const leftGlow = ctx.createRadialGradient(w * 0.12, h * 0.35, 20, w * 0.12, h * 0.35, w * 0.65);
    leftGlow.addColorStop(0, accentStart);
    leftGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = leftGlow;
    ctx.fillRect(0, 0, w, h);

    const rightGlow = ctx.createRadialGradient(w * 0.88, h * 0.72, 20, w * 0.88, h * 0.72, w * 0.65);
    rightGlow.addColorStop(0, accentEnd);
    rightGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = rightGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawHeaderTitleAndBar(ctx, title, areaX, areaY, areaW, areaH, accentStart, accentEnd, fontFamily, titleScale) {
    const upperTitle = title.toUpperCase();
    const scaleFactor = Math.min(1.5, Math.max(0.4, Number(titleScale) || 1));
    let fontSize = Math.round(71 * SCALE * scaleFactor);
    const minFontSize = 20 * SCALE;

    while (fontSize > minFontSize) {
      ctx.font = `900 ${fontSize}px ${fontFamily}`;
      if (ctx.measureText(upperTitle).width <= areaW) break;
      fontSize -= 4;
    }

    const barH = 14 * SCALE;
    const gapBetween = 16 * SCALE;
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
    drawRoundedRect(ctx, barX, barY, barW, barH, 3 * SCALE);
    ctx.fill();
    ctx.restore();
  }

  async function exportToPng(options) {
    const canvas = document.createElement('canvas');
    canvas.width = BASE_W * SCALE;
    canvas.height = BASE_H * SCALE;
    const ctx = canvas.getContext('2d');

    const isTga = options.templateMode === 'tga';
    const gridSize = isTga ? 5 : (options.gridSize || 5);
    const custom = options.customTemplate || {};
    const accentStart = isTga ? '#24a8b0' : (custom.accentStart || '#24a8b0');
    const accentEnd = isTga ? '#f2934b' : (custom.accentEnd || '#f2934b');
    const winningSet = new Set(options.winningCellIndices || []);

    // Draw background & chrome
    if (isTga) {
      const tplImg = await loadImage(global.DEFAULT_TGA_TEMPLATE_DATA_URL);
      ctx.drawImage(tplImg, 0, 0, BASE_W * SCALE, BASE_H * SCALE);
    } else {
      await renderCustomTemplateChrome(ctx, options);
    }

    // Load all cell images in parallel
    const imageMap = new Map();
    const cells = options.cells || [];
    const loadPromises = [];

    cells.forEach((cell) => {
      if (cell && cell.imageId && options.imageUrls && options.imageUrls[cell.imageId]) {
        const url = options.imageUrls[cell.imageId];
        if (!imageMap.has(cell.imageId)) {
          imageMap.set(cell.imageId, null);
          loadPromises.push(
            loadImage(url)
              .then((img) => imageMap.set(cell.imageId, img))
              .catch(() => imageMap.set(cell.imageId, null))
          );
        }
      }
    });

    await Promise.all(loadPromises);

    // Draw each cell
    const innerX = GRID_INNER_X * SCALE;
    const innerY = GRID_INNER_Y * SCALE;
    const innerSize = GRID_INNER_SIZE * SCALE;
    const gap = GRID_GAP * SCALE;
    const cellSize = (innerSize - (gridSize - 1) * gap) / gridSize;

    for (let r = 0; r < gridSize; r += 1) {
      for (let c = 0; c < gridSize; c += 1) {
        const idx = r * gridSize + c;
        const cell = cells[idx] || { imageId: null, text: '', marked: false, fit: 'inherit' };
        const x = innerX + c * (cellSize + gap);
        const y = innerY + r * (cellSize + gap);

        // In custom mode, always fill pure black cell interior so grid lines show cleanly
        if (!isTga) {
          ctx.fillStyle = '#030508';
          ctx.fillRect(x, y, cellSize, cellSize);
        }

        const img = cell.imageId ? imageMap.get(cell.imageId) : null;
        const fitMode = cell.fit && cell.fit !== 'inherit' ? cell.fit : (options.defaultFit || 'cover');
        const text = (cell.text || '').trim();

        if (img) {
          // Ensure dark cell background behind contain-mode images
          ctx.fillStyle = '#030508';
          ctx.fillRect(x, y, cellSize, cellSize);
          drawImageFitted(ctx, img, x, y, cellSize, cellSize, fitMode);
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
          drawPlayedStamp(ctx, x, y, cellSize, accentStart, accentEnd, winningSet.has(idx));
        }
      }
    }

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      throw new Error('No se pudo generar el archivo PNG');
    }

    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = options.filename || (isTga ? 'bingo-the-game-awards.png' : 'mi-bingo-personalizado.png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);
  }

  global.BingoExporter = {
    exportToPng
  };
})(window);
