/**
 * Main application logic for Bingo Randomizer.
 * Handles puzzle drag-and-drop, text cells (alone or over images), Fisher-Yates randomizer,
 * Play mode with BINGO detection, Custom Template builder, ES/EN i18n, and IndexedDB sync.
 */
(function (global) {
  'use strict';

  const STORAGE = global.BingoStorage;
  const EXPORTER = global.BingoExporter;
  const I18N = global.BingoI18n;

  const LOGO_BLOB_ID = 'custom_logo';
  const BG_BLOB_ID = 'custom_bg';

  function t(key, params) {
    return I18N ? I18N.t(state.lang, key, params) : key;
  }

  function createEmptyCell() {
    return {
      imageId: null,
      text: '',
      textPos: 'bottom', // 'bottom' | 'center'
      textScale: 100,    // 60..180 percentage
      locked: false,
      marked: false,
      fit: 'inherit'
    };
  }

  function clampTextScale(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 100;
    return Math.min(180, Math.max(60, Math.round(num)));
  }

  function createDefaultState() {
    return {
      lang: 'es',          // 'es' | 'en'
      templateMode: 'tga', // 'tga' | 'custom'
      mode: 'edit',        // 'edit' | 'play'
      gridSize: 5,         // 3 | 4 | 5
      defaultFit: 'cover', // 'cover' | 'contain'
      includeTrayOnRandomize: true,
      includeMarksOnExport: true,
      cells: Array.from({ length: 25 }, createEmptyCell),
      trayOrder: [],
      customTemplate: {
        title: 'BINGO',
        titleScale: 100,
        logoSide: 'left',
        logoOffsetX: 0,
        logoSize: 100,
        accentStart: '#24a8b0',
        accentEnd: '#f2934b',
        bgDim: 45,
        hasLogo: false,
        hasBg: false
      }
    };
  }

  let state = createDefaultState();
  const imageUrls = Object.create(null);
  const imageBlobs = Object.create(null);
  let selectedTrayImageId = null;
  let dragState = null; // { type: 'tray', imageId } | { type: 'cell', cellIndex }
  let editingCellIndex = null;
  let modalTextPos = 'bottom';
  let modalTextScale = 100;
  let modalOrigTextScale = 100;
  let modalOrigTextPos = 'bottom';
  let gifQuality = 'standard';
  let gifFps = 12;
  let gifDurationMode = 'auto';
  let gifExportSignal = null;
  let saveTimer = null;
  let lastBingoCount = 0;

  // DOM References
  const dom = {};

  function cacheDom() {
    dom.btnModeEdit = document.getElementById('btnModeEdit');
    dom.btnModePlay = document.getElementById('btnModePlay');
    dom.btnTplTga = document.getElementById('btnTplTga');
    dom.btnTplCustom = document.getElementById('btnTplCustom');
    dom.langControl = document.getElementById('langControl');
    dom.btnLangEs = document.getElementById('btnLangEs');
    dom.btnLangEn = document.getElementById('btnLangEn');
    dom.btnRandomize = document.getElementById('btnRandomize');
    dom.btnExportPng = document.getElementById('btnExportPng');
    dom.btnExportGif = document.getElementById('btnExportGif');

    dom.stageHint = document.getElementById('stageHint');
    dom.playBingoBadge = document.getElementById('playBingoBadge');
    dom.playStatsText = document.getElementById('playStatsText');
    dom.bingoLinesPill = document.getElementById('bingoLinesPill');

    dom.bingoCard = document.getElementById('bingoCard');
    dom.tgaTemplateImg = document.getElementById('tgaTemplateImg');
    dom.customChrome = document.getElementById('customChrome');
    dom.customHeaderBox = document.getElementById('customHeaderBox');
    dom.customBgLayer = document.getElementById('customBgLayer');
    dom.customBgDim = document.getElementById('customBgDim');
    dom.customLogoWrap = document.getElementById('customLogoWrap');
    dom.customLogoImg = document.getElementById('customLogoImg');
    dom.customTitlePreview = document.getElementById('customTitlePreview');
    dom.bingoGrid = document.getElementById('bingoGrid');

    dom.panelPlayMode = document.getElementById('panelPlayMode');
    dom.metricMarked = document.getElementById('metricMarked');
    dom.metricLines = document.getElementById('metricLines');
    dom.chkIncludeMarksExport = document.getElementById('chkIncludeMarksExport');
    dom.btnClearMarks = document.getElementById('btnClearMarks');

    dom.panelCustomTemplate = document.getElementById('panelCustomTemplate');
    dom.inputCustomTitle = document.getElementById('inputCustomTitle');
    dom.inputCustomTitleScale = document.getElementById('inputCustomTitleScale');
    dom.customTitleScaleVal = document.getElementById('customTitleScaleVal');
    dom.btnUploadLogo = document.getElementById('btnUploadLogo');
    dom.btnRemoveLogo = document.getElementById('btnRemoveLogo');
    dom.inputLogoFile = document.getElementById('inputLogoFile');
    dom.customLogoControls = document.getElementById('customLogoControls');
    dom.logoSideControl = document.getElementById('logoSideControl');
    dom.inputLogoOffsetX = document.getElementById('inputLogoOffsetX');
    dom.logoOffsetXVal = document.getElementById('logoOffsetXVal');
    dom.btnResetLogoPos = document.getElementById('btnResetLogoPos');
    dom.inputLogoSize = document.getElementById('inputLogoSize');
    dom.logoSizeVal = document.getElementById('logoSizeVal');
    dom.btnUploadBg = document.getElementById('btnUploadBg');
    dom.btnRemoveBg = document.getElementById('btnRemoveBg');
    dom.inputBgFile = document.getElementById('inputBgFile');
    dom.inputBgDim = document.getElementById('inputBgDim');
    dom.bgDimValue = document.getElementById('bgDimValue');
    dom.gridSizeControl = document.getElementById('gridSizeControl');
    dom.inputAccentStart = document.getElementById('inputAccentStart');
    dom.inputAccentEnd = document.getElementById('inputAccentEnd');

    dom.panelTray = document.getElementById('panelTray');
    dom.imageCounter = document.getElementById('imageCounter');
    dom.capacityFill = document.getElementById('capacityFill');
    dom.trayDropzone = document.getElementById('trayDropzone');
    dom.maxImagesHint = document.getElementById('maxImagesHint');
    dom.inputTrayImages = document.getElementById('inputTrayImages');
    dom.btnAutoFill = document.getElementById('btnAutoFill');
    dom.btnReturnAllTray = document.getElementById('btnReturnAllTray');
    dom.chkIncludeTrayRandomize = document.getElementById('chkIncludeTrayRandomize');
    dom.defaultFitControl = document.getElementById('defaultFitControl');
    dom.trayGridWrap = document.getElementById('trayGridWrap');
    dom.trayEmptyMsg = document.getElementById('trayEmptyMsg');
    dom.trayGrid = document.getElementById('trayGrid');

    dom.btnClearTexts = document.getElementById('btnClearTexts');
    dom.btnResetAll = document.getElementById('btnResetAll');

    dom.textModal = document.getElementById('textModal');
    dom.cellTextInput = document.getElementById('cellTextInput');
    dom.modalTextPosControl = document.getElementById('modalTextPosControl');
    dom.inputCellFontSize = document.getElementById('inputCellFontSize');
    dom.modalFontSizeVal = document.getElementById('modalFontSizeVal');
    dom.btnResetFontSize = document.getElementById('btnResetFontSize');
    dom.modalImageThumb = document.getElementById('modalImageThumb');
    dom.modalImageEmptyText = document.getElementById('modalImageEmptyText');
    dom.btnModalUploadImage = document.getElementById('btnModalUploadImage');
    dom.btnModalRemoveImage = document.getElementById('btnModalRemoveImage');
    dom.inputModalCellImage = document.getElementById('inputModalCellImage');
    dom.btnCloseTextModal = document.getElementById('btnCloseTextModal');
    dom.btnCancelTextModal = document.getElementById('btnCancelTextModal');
    dom.btnClearCellText = document.getElementById('btnClearCellText');
    dom.btnSaveCellText = document.getElementById('btnSaveCellText');

    dom.confirmModal = document.getElementById('confirmModal');
    dom.btnCloseConfirmModal = document.getElementById('btnCloseConfirmModal');
    dom.btnCancelReset = document.getElementById('btnCancelReset');
    dom.btnConfirmReset = document.getElementById('btnConfirmReset');

    dom.gifModal = document.getElementById('gifModal');
    dom.gifDetectedInfo = document.getElementById('gifDetectedInfo');
    dom.gifQualityControl = document.getElementById('gifQualityControl');
    dom.gifFpsControl = document.getElementById('gifFpsControl');
    dom.gifDurationControl = document.getElementById('gifDurationControl');
    dom.gifProgressWrap = document.getElementById('gifProgressWrap');
    dom.gifProgressFill = document.getElementById('gifProgressFill');
    dom.gifProgressText = document.getElementById('gifProgressText');
    dom.btnCloseGifModal = document.getElementById('btnCloseGifModal');
    dom.btnCancelGifModal = document.getElementById('btnCancelGifModal');
    dom.btnStartGifExport = document.getElementById('btnStartGifExport');

    dom.confettiCanvas = document.getElementById('confettiCanvas');
    dom.toastContainer = document.getElementById('toastContainer');
  }

  function getActiveGridSize() {
    return state.templateMode === 'tga' ? 5 : state.gridSize;
  }

  function getMaxCells() {
    const n = getActiveGridSize();
    return n * n;
  }

  function getTotalImagesCount() {
    const ids = new Set(state.trayOrder);
    state.cells.forEach((cell) => {
      if (cell && cell.imageId) ids.add(cell.imageId);
    });
    return ids.size;
  }

  function generateId(prefix) {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `${prefix}_${global.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function scheduleSave() {
    if (!STORAGE) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      STORAGE.saveState(state);
    }, 120);
  }

  function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = `toast${type ? ` ${type}` : ''}`;
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  function computeWinningLines() {
    const n = getActiveGridSize();
    const total = n * n;
    const marked = (idx) => idx < total && Boolean(state.cells[idx] && state.cells[idx].marked);
    const winningIndices = new Set();
    let linesCount = 0;

    for (let r = 0; r < n; r += 1) {
      let ok = true;
      for (let c = 0; c < n; c += 1) {
        if (!marked(r * n + c)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        linesCount += 1;
        for (let c = 0; c < n; c += 1) winningIndices.add(r * n + c);
      }
    }

    for (let c = 0; c < n; c += 1) {
      let ok = true;
      for (let r = 0; r < n; r += 1) {
        if (!marked(r * n + c)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        linesCount += 1;
        for (let r = 0; r < n; r += 1) winningIndices.add(r * n + c);
      }
    }

    let diag1 = true;
    for (let i = 0; i < n; i += 1) {
      if (!marked(i * n + i)) {
        diag1 = false;
        break;
      }
    }
    if (diag1) {
      linesCount += 1;
      for (let i = 0; i < n; i += 1) winningIndices.add(i * n + i);
    }

    let diag2 = true;
    for (let i = 0; i < n; i += 1) {
      if (!marked(i * n + (n - 1 - i))) {
        diag2 = false;
        break;
      }
    }
    if (diag2) {
      linesCount += 1;
      for (let i = 0; i < n; i += 1) winningIndices.add(i * n + (n - 1 - i));
    }

    return { linesCount, winningIndices };
  }

  function normalizeCellsLength(newTotal) {
    if (state.cells.length < newTotal) {
      while (state.cells.length < newTotal) {
        state.cells.push(createEmptyCell());
      }
    } else if (state.cells.length > newTotal) {
      const removed = state.cells.slice(newTotal);
      removed.forEach((cell) => {
        if (cell && cell.imageId && !state.trayOrder.includes(cell.imageId)) {
          state.trayOrder.push(cell.imageId);
        }
      });
      state.cells = state.cells.slice(0, newTotal);
    }
  }

  function applyThemeVariables() {
    const isTga = state.templateMode === 'tga';
    const start = isTga ? '#24a8b0' : state.customTemplate.accentStart;
    const end = isTga ? '#f2934b' : state.customTemplate.accentEnd;
    document.documentElement.style.setProperty('--accent-start', start);
    document.documentElement.style.setProperty('--accent-end', end);
  }

  function computeTextFontSize(text, gridSize, textScale) {
    const trimmed = text.trim();
    const len = trimmed.length;
    const words = trimmed ? trimmed.split(/\s+/) : [''];
    const maxWordLen = words.reduce((max, w) => Math.max(max, w.length), 0);
    const baseScale = gridSize === 3 ? 1.4 : gridSize === 4 ? 1.12 : 1;
    let rem = 0.82;
    if (len <= 6 && maxWordLen <= 6) rem = 1.0;
    else if (len <= 14 && maxWordLen <= 9) rem = 0.82;
    else if (len <= 28 && maxWordLen <= 11) rem = 0.74;
    else if (len <= 52) rem = 0.66;
    else rem = 0.58;
    const userScale = clampTextScale(textScale) / 100;
    return `${(rem * baseScale * userScale).toFixed(2)}rem`;
  }

  function computeCaptionFontSize(gridSize, textScale) {
    const baseScale = gridSize === 3 ? 1.3 : gridSize === 4 ? 1.1 : 1;
    const userScale = clampTextScale(textScale) / 100;
    return `${(0.68 * baseScale * userScale).toFixed(2)}rem`;
  }

  function fitCustomTitle() {
    if (state.templateMode !== 'custom' || !dom.customTitlePreview) return;
    const scale = (Number(state.customTemplate.titleScale) || 100) / 100;
    const targetCqw = 9.6 * scale;
    dom.customTitlePreview.style.fontSize = `${targetCqw.toFixed(2)}cqw`;

    const wrap = dom.customTitlePreview.parentElement;
    if (wrap && wrap.clientWidth > 0 && dom.customTitlePreview.scrollWidth > wrap.clientWidth) {
      const ratio = wrap.clientWidth / dom.customTitlePreview.scrollWidth;
      const fitted = Math.max(2.6, targetCqw * ratio * 0.96);
      dom.customTitlePreview.style.fontSize = `${fitted.toFixed(2)}cqw`;
    }
  }

  function renderCardChrome() {
    const isTga = state.templateMode === 'tga';
    const gridSize = getActiveGridSize();

    dom.bingoCard.dataset.template = state.templateMode;
    dom.bingoCard.dataset.mode = state.mode;
    dom.bingoGrid.style.setProperty('--grid-size', String(gridSize));

    dom.tgaTemplateImg.classList.toggle('hidden', !isTga);
    dom.customChrome.classList.toggle('hidden', isTga);

    if (!isTga) {
      const custom = state.customTemplate;
      const bgUrl = imageUrls[BG_BLOB_ID];
      const logoUrl = imageUrls[LOGO_BLOB_ID];

      dom.customBgLayer.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : 'none';
      dom.customBgDim.style.background = `rgba(0, 0, 0, ${(custom.bgDim / 100).toFixed(2)})`;
      dom.customTitlePreview.textContent = (custom.title || 'BINGO').trim() || 'BINGO';

      dom.customHeaderBox.classList.toggle('logo-right', custom.logoSide === 'right');
      dom.customHeaderBox.style.setProperty('--logo-offset-x', String(custom.logoOffsetX || 0));
      dom.customHeaderBox.style.setProperty('--logo-scale', String((Number(custom.logoSize) || 100) / 100));

      if (logoUrl) {
        dom.customLogoImg.src = logoUrl;
        dom.customLogoWrap.classList.remove('hidden');
      } else {
        dom.customLogoImg.removeAttribute('src');
        dom.customLogoWrap.classList.add('hidden');
      }

      fitCustomTitle();
      requestAnimationFrame(fitCustomTitle);
    }
  }

  function renderGrid(animatedIndices, shuffleAnimate) {
    const n = getActiveGridSize();
    const total = n * n;
    const isEdit = state.mode === 'edit';
    const { linesCount, winningIndices } = computeWinningLines();

    dom.bingoGrid.innerHTML = '';

    for (let i = 0; i < total; i += 1) {
      const cell = state.cells[i] || createEmptyCell();
      const hasImg = Boolean(cell.imageId && imageUrls[cell.imageId]);
      const text = (cell.text || '').trim();
      const hasContent = hasImg || Boolean(text);

      const cellEl = document.createElement('div');
      cellEl.className = 'bingo-cell';
      cellEl.dataset.index = String(i);
      cellEl.setAttribute('role', 'gridcell');

      if (hasContent) cellEl.classList.add('has-content');
      if (cell.locked) cellEl.classList.add('is-locked');
      if (cell.marked) cellEl.classList.add('is-marked');
      if (winningIndices.has(i)) cellEl.classList.add('is-winning');
      if (selectedTrayImageId && isEdit && !cell.locked) cellEl.classList.add('target-ready');
      if (animatedIndices && animatedIndices.has(i)) cellEl.classList.add('just-placed');
      if (shuffleAnimate && !cell.locked) cellEl.classList.add('shuffling');

      cellEl.draggable = isEdit && hasContent && !cell.locked;

      if (hasImg) {
        const img = document.createElement('img');
        img.className = 'cell-img';
        const effectiveFit = cell.fit && cell.fit !== 'inherit' ? cell.fit : state.defaultFit;
        if (effectiveFit === 'contain') img.classList.add('fit-contain');
        img.src = imageUrls[cell.imageId];
        img.alt = text || t('cellAlt', { num: i + 1 });
        img.draggable = false;
        cellEl.appendChild(img);

        if (text) {
          const cap = document.createElement('div');
          const isCenter = cell.textPos === 'center';
          cap.className = `cell-caption${isCenter ? ' pos-center' : ''}`;
          cap.style.fontSize = isCenter
            ? computeTextFontSize(text, n, cell.textScale)
            : computeCaptionFontSize(n, cell.textScale);
          cap.textContent = text;
          cellEl.appendChild(cap);
        }
      } else if (text) {
        const textBox = document.createElement('div');
        textBox.className = 'cell-text-only';
        textBox.style.fontSize = computeTextFontSize(text, n, cell.textScale);
        textBox.textContent = text;
        cellEl.appendChild(textBox);
      } else {
        const hint = document.createElement('div');
        hint.className = 'cell-empty-hint';
        hint.textContent = '+';
        cellEl.appendChild(hint);
      }

      if (isEdit) {
        const tools = document.createElement('div');
        tools.className = 'cell-tools';

        if (!cell.locked) {
          const btnEdit = document.createElement('button');
          btnEdit.type = 'button';
          btnEdit.className = 'cell-tool-btn';
          btnEdit.title = t('toolEditText');
          btnEdit.innerHTML = '&#9998;';
          btnEdit.addEventListener('click', (e) => {
            e.stopPropagation();
            openTextModal(i);
          });
          tools.appendChild(btnEdit);

          if (hasImg) {
            const btnFit = document.createElement('button');
            btnFit.type = 'button';
            btnFit.className = 'cell-tool-btn';
            btnFit.title = t('toolFit');
            btnFit.textContent = '⊡';
            btnFit.addEventListener('click', (e) => {
              e.stopPropagation();
              const curr = cell.fit && cell.fit !== 'inherit' ? cell.fit : state.defaultFit;
              cell.fit = curr === 'cover' ? 'contain' : 'cover';
              scheduleSave();
              renderGrid();
            });
            tools.appendChild(btnFit);
          }
        }

        const btnLock = document.createElement('button');
        btnLock.type = 'button';
        btnLock.className = `cell-tool-btn${cell.locked ? ' locked-active' : ''}`;
        btnLock.title = cell.locked ? t('toolUnlock') : t('toolLock');
        btnLock.innerHTML = cell.locked ? '&#128274;' : '&#128275;';
        btnLock.addEventListener('click', (e) => {
          e.stopPropagation();
          cell.locked = !cell.locked;
          scheduleSave();
          renderGrid();
        });
        tools.appendChild(btnLock);

        if (hasContent && !cell.locked) {
          const btnRemove = document.createElement('button');
          btnRemove.type = 'button';
          btnRemove.className = 'cell-tool-btn danger';
          btnRemove.title = hasImg ? t('toolReturnImg') : t('toolClearCell');
          btnRemove.innerHTML = '&times;';
          btnRemove.addEventListener('click', (e) => {
            e.stopPropagation();
            clearOrReturnCell(i);
          });
          tools.appendChild(btnRemove);
        }

        cellEl.appendChild(tools);
      }

      if (!isEdit && cell.marked) {
        const stamp = document.createElement('div');
        stamp.className = 'cell-stamp';
        stamp.innerHTML = `
          <div class="stamp-circle">
            <svg viewBox="0 0 24 24" width="58%" height="58%" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          </div>
        `;
        cellEl.appendChild(stamp);
      }

      attachCellListeners(cellEl, i);
      dom.bingoGrid.appendChild(cellEl);
    }

    updatePlayStats(linesCount);
  }

  function attachCellListeners(cellEl, index) {
    cellEl.addEventListener('click', () => {
      if (state.mode === 'play') {
        toggleCellMark(index);
        return;
      }

      if (state.cells[index] && state.cells[index].locked) {
        showToast(t('toastCellLocked'), 'warn');
        return;
      }

      if (selectedTrayImageId) {
        placeTrayImageOnCell(selectedTrayImageId, index);
        selectedTrayImageId = null;
        syncUiControls();
        renderTray();
        renderGrid(new Set([index]));
        return;
      }

      openTextModal(index);
    });

    cellEl.addEventListener('dragstart', (e) => {
      if (state.mode !== 'edit') {
        e.preventDefault();
        return;
      }
      const cell = state.cells[index];
      const hasContent = Boolean((cell && cell.imageId) || (cell && cell.text && cell.text.trim()));
      if (!hasContent || (cell && cell.locked)) {
        e.preventDefault();
        return;
      }
      dragState = { type: 'cell', cellIndex: index };
      cellEl.classList.add('dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `cell:${index}`);
      }
    });

    cellEl.addEventListener('dragend', () => {
      cellEl.classList.remove('dragging');
      dragState = null;
      clearAllDragOver();
    });

    cellEl.addEventListener('dragover', (e) => {
      if (state.mode !== 'edit') return;
      if (state.cells[index] && state.cells[index].locked) {
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      cellEl.classList.add('drag-over');
    });

    cellEl.addEventListener('dragleave', () => {
      cellEl.classList.remove('drag-over');
    });

    cellEl.addEventListener('drop', (e) => {
      if (state.mode !== 'edit') return;
      e.preventDefault();
      e.stopPropagation();
      cellEl.classList.remove('drag-over');

      if (state.cells[index] && state.cells[index].locked) {
        dragState = null;
        showToast(t('toastCellLocked'), 'warn');
        return;
      }

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFilesUpload(e.dataTransfer.files, index);
        return;
      }

      if (!dragState) return;

      if (dragState.type === 'tray') {
        placeTrayImageOnCell(dragState.imageId, index);
        dragState = null;
        selectedTrayImageId = null;
        syncUiControls();
        renderTray();
        renderGrid(new Set([index]));
      } else if (dragState.type === 'cell') {
        const fromIdx = dragState.cellIndex;
        dragState = null;
        if (fromIdx === index) return;
        if (state.cells[fromIdx] && state.cells[fromIdx].locked) {
          showToast(t('toastCellLocked'), 'warn');
          return;
        }
        swapCells(fromIdx, index);
        renderGrid(new Set([fromIdx, index]));
      }
    });
  }

  function clearAllDragOver() {
    document.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
  }

  function placeTrayImageOnCell(imageId, cellIndex) {
    const targetCell = state.cells[cellIndex];
    if (!targetCell || targetCell.locked) {
      showToast(t('toastCellLocked'), 'warn');
      return;
    }

    const trayIdx = state.trayOrder.indexOf(imageId);
    if (trayIdx === -1) return;

    const previousImg = targetCell.imageId;

    state.trayOrder.splice(trayIdx, 1);
    targetCell.imageId = imageId;
    targetCell.fit = 'inherit';

    if (previousImg) {
      state.trayOrder.push(previousImg);
    }

    scheduleSave();
  }

  function swapCells(idxA, idxB) {
    const a = state.cells[idxA];
    const b = state.cells[idxB];
    if (!a || !b || a.locked || b.locked) {
      showToast(t('toastCellLocked'), 'warn');
      return;
    }

    const fields = ['imageId', 'text', 'textPos', 'textScale', 'fit', 'marked'];

    fields.forEach((key) => {
      const tmp = a[key];
      a[key] = b[key];
      b[key] = tmp;
    });

    scheduleSave();
  }

  function clearOrReturnCell(index) {
    const cell = state.cells[index];
    if (!cell || cell.locked) {
      if (cell && cell.locked) showToast(t('toastCellLocked'), 'warn');
      return;
    }

    if (cell.imageId) {
      if (!state.trayOrder.includes(cell.imageId)) {
        state.trayOrder.push(cell.imageId);
      }
      cell.imageId = null;
      cell.fit = 'inherit';
    } else {
      cell.text = '';
    }

    scheduleSave();
    renderTray();
    renderGrid();
  }

  function returnCellImageToTray(index) {
    const cell = state.cells[index];
    if (!cell || !cell.imageId) return;
    if (!state.trayOrder.includes(cell.imageId)) {
      state.trayOrder.push(cell.imageId);
    }
    cell.imageId = null;
    cell.fit = 'inherit';
    scheduleSave();
    renderTray();
    renderGrid();
  }

  function toggleCellMark(index) {
    const cell = state.cells[index];
    if (!cell) return;
    cell.marked = !cell.marked;
    scheduleSave();

    const { linesCount } = computeWinningLines();
    if (linesCount > lastBingoCount) {
      triggerConfetti();
      showToast(linesCount === 1 ? t('toastBingoOne') : t('toastBingoMany', { count: linesCount }));
    }
    lastBingoCount = linesCount;
    renderGrid();
  }

  function renderTray() {
    const maxCells = getMaxCells();
    const totalImages = getTotalImagesCount();
    const pct = Math.min(100, Math.round((totalImages / maxCells) * 100));

    dom.imageCounter.textContent = `${totalImages} / ${maxCells}`;
    dom.imageCounter.classList.toggle('is-full', totalImages >= maxCells);
    dom.capacityFill.style.width = `${pct}%`;
    dom.maxImagesHint.textContent = String(maxCells);

    dom.trayGrid.innerHTML = '';
    dom.trayEmptyMsg.classList.toggle('hidden', state.trayOrder.length > 0);

    state.trayOrder.forEach((imageId) => {
      const url = imageUrls[imageId];
      if (!url) return;

      const item = document.createElement('div');
      item.className = `tray-item${selectedTrayImageId === imageId ? ' selected' : ''}`;
      item.draggable = state.mode === 'edit';
      item.title = t('trayPieceTitle');

      const img = document.createElement('img');
      img.src = url;
      img.alt = t('trayPieceAlt');
      img.draggable = false;
      item.appendChild(img);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tray-item-del';
      delBtn.title = t('trayPieceDeleteTitle');
      delBtn.innerHTML = '&times;';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteTrayImage(imageId);
      });
      item.appendChild(delBtn);

      item.addEventListener('click', () => {
        if (state.mode !== 'edit') return;
        selectedTrayImageId = selectedTrayImageId === imageId ? null : imageId;
        syncUiControls();
        renderTray();
        renderGrid();
      });

      item.addEventListener('dragstart', (e) => {
        if (state.mode !== 'edit') {
          e.preventDefault();
          return;
        }
        dragState = { type: 'tray', imageId };
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', `tray:${imageId}`);
        }
      });

      item.addEventListener('dragend', () => {
        dragState = null;
        clearAllDragOver();
      });

      dom.trayGrid.appendChild(item);
    });
  }

  async function deleteTrayImage(imageId) {
    state.trayOrder = state.trayOrder.filter((id) => id !== imageId);
    if (selectedTrayImageId === imageId) selectedTrayImageId = null;

    if (imageUrls[imageId]) {
      URL.revokeObjectURL(imageUrls[imageId]);
      delete imageUrls[imageId];
    }
    delete imageBlobs[imageId];
    if (STORAGE) {
      await STORAGE.deleteBlob(imageId);
    }
    scheduleSave();
    syncUiControls();
    renderTray();
    renderGrid();
  }

  async function handleFilesUpload(fileList, targetCellIndex = null) {
    const files = Array.from(fileList || []).filter((f) => f.type && f.type.startsWith('image/'));
    if (files.length === 0) {
      showToast(t('toastOnlyImages'), 'warn');
      return false;
    }

    if (targetCellIndex !== null && state.cells[targetCellIndex] && state.cells[targetCellIndex].locked) {
      showToast(t('toastCellLocked'), 'warn');
      return false;
    }

    const maxCells = getMaxCells();
    const currentTotal = getTotalImagesCount();
    const remaining = maxCells - currentTotal;

    if (remaining <= 0) {
      showToast(t('toastLimitReached', { max: maxCells }), 'warn');
      return false;
    }

    const accepted = files.slice(0, remaining);
    const skipped = files.length - accepted.length;
    const placedIndices = new Set();

    for (let i = 0; i < accepted.length; i += 1) {
      const file = accepted[i];
      const id = generateId('img');
      if (STORAGE) {
        await STORAGE.saveBlob(id, file);
      }
      imageBlobs[id] = file;
      imageUrls[id] = URL.createObjectURL(file);

      if (i === 0 && targetCellIndex !== null && targetCellIndex < maxCells) {
        const cell = state.cells[targetCellIndex];
        if (cell.imageId) {
          state.trayOrder.push(cell.imageId);
        }
        cell.imageId = id;
        cell.fit = 'inherit';
        placedIndices.add(targetCellIndex);
      } else {
        state.trayOrder.push(id);
      }
    }

    scheduleSave();
    renderTray();
    renderGrid(placedIndices);

    if (skipped > 0) {
      showToast(t('toastImagesPartial', { added: accepted.length, skipped, max: maxCells }), 'warn');
    } else if (accepted.length === 1) {
      showToast(t('toastImagesLoadedOne'));
    } else if (accepted.length > 1) {
      showToast(t('toastImagesLoadedMany', { count: accepted.length }));
    }

    return true;
  }

  function autoFillEmptyCells() {
    if (state.trayOrder.length === 0) {
      showToast(t('toastTrayEmpty'), 'warn');
      return;
    }

    const total = getMaxCells();
    const placed = new Set();

    for (let i = 0; i < total && state.trayOrder.length > 0; i += 1) {
      const cell = state.cells[i];
      if (!cell.locked && !cell.imageId && !cell.text.trim()) {
        cell.imageId = state.trayOrder.shift();
        cell.fit = 'inherit';
        placed.add(i);
      }
    }

    if (placed.size === 0) {
      showToast(t('toastNoEmptyUnlocked'), 'warn');
      return;
    }

    selectedTrayImageId = null;
    scheduleSave();
    syncUiControls();
    renderTray();
    renderGrid(placed);
  }

  function returnAllBoardImagesToTray() {
    const total = getMaxCells();
    let moved = 0;

    for (let i = 0; i < total; i += 1) {
      const cell = state.cells[i];
      if (cell && cell.imageId && !cell.locked) {
        if (!state.trayOrder.includes(cell.imageId)) {
          state.trayOrder.push(cell.imageId);
        }
        cell.imageId = null;
        cell.fit = 'inherit';
        moved += 1;
      }
    }

    if (moved === 0) {
      showToast(t('toastNoBoardImages'), 'warn');
      return;
    }

    scheduleSave();
    renderTray();
    renderGrid();
    showToast(moved === 1 ? t('toastReturnedOne') : t('toastReturnedMany', { count: moved }));
  }

  function randomizeBoard() {
    const total = getMaxCells();
    const unlockedIndices = [];

    for (let i = 0; i < total; i += 1) {
      if (!state.cells[i].locked) {
        unlockedIndices.push(i);
      }
    }

    const boardHasAnyContent = state.cells.slice(0, total).some(
      (c) => Boolean(c.imageId || (c.text && c.text.trim()))
    );

    if ((state.includeTrayOnRandomize || !boardHasAnyContent) && state.trayOrder.length > 0) {
      unlockedIndices.forEach((idx) => {
        if (state.trayOrder.length === 0) return;
        const c = state.cells[idx];
        if (!c.imageId && !(c.text && c.text.trim())) {
          c.imageId = state.trayOrder.shift();
          c.fit = 'inherit';
        }
      });
    }

    if (unlockedIndices.length < 2) {
      showToast(t('toastNeedTwoUnlocked'), 'warn');
      return;
    }

    const snapshots = unlockedIndices.map((idx) => ({
      imageId: state.cells[idx].imageId,
      text: state.cells[idx].text,
      textPos: state.cells[idx].textPos || 'bottom',
      textScale: clampTextScale(state.cells[idx].textScale),
      fit: state.cells[idx].fit,
      marked: state.cells[idx].marked
    }));

    for (let i = snapshots.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = snapshots[i];
      snapshots[i] = snapshots[j];
      snapshots[j] = tmp;
    }

    unlockedIndices.forEach((cellIdx, pos) => {
      Object.assign(state.cells[cellIdx], snapshots[pos]);
    });

    lastBingoCount = computeWinningLines().linesCount;
    selectedTrayImageId = null;
    scheduleSave();
    syncUiControls();
    renderTray();
    renderGrid(null, true);
  }

  function updatePlayStats(linesCount) {
    const total = getMaxCells();
    let markedCount = 0;
    for (let i = 0; i < total; i += 1) {
      if (state.cells[i] && state.cells[i].marked) markedCount += 1;
    }

    dom.playStatsText.textContent = t('playStats', { marked: markedCount, total });
    dom.metricMarked.textContent = String(markedCount);
    dom.metricLines.textContent = String(linesCount);

    if (linesCount > 0) {
      dom.bingoLinesPill.textContent = t('bingoBadge', { count: linesCount });
      dom.bingoLinesPill.classList.remove('hidden');
    } else {
      dom.bingoLinesPill.classList.add('hidden');
    }
  }

  function syncUiControls() {
    const isEdit = state.mode === 'edit';
    const isCustom = state.templateMode === 'custom';

    dom.btnModeEdit.classList.toggle('active', isEdit);
    dom.btnModePlay.classList.toggle('active', !isEdit);
    dom.btnTplTga.classList.toggle('active', !isCustom);
    dom.btnTplCustom.classList.toggle('active', isCustom);

    dom.btnLangEs.classList.toggle('active', state.lang !== 'en');
    dom.btnLangEn.classList.toggle('active', state.lang === 'en');

    dom.panelTray.classList.toggle('hidden', !isEdit);
    dom.panelPlayMode.classList.toggle('hidden', isEdit);
    dom.panelCustomTemplate.classList.toggle('hidden', !isCustom);

    dom.playBingoBadge.classList.toggle('hidden', isEdit);
    dom.stageHint.textContent = isEdit
      ? (selectedTrayImageId ? t('hintEditTarget') : t('hintEditDefault'))
      : t('hintPlay');

    const custom = state.customTemplate;
    dom.inputCustomTitle.value = custom.title;
    dom.inputCustomTitleScale.value = String(custom.titleScale || 100);
    dom.customTitleScaleVal.textContent = `${custom.titleScale || 100}%`;
    dom.inputBgDim.value = String(custom.bgDim);
    dom.bgDimValue.textContent = `${custom.bgDim}%`;
    dom.inputAccentStart.value = custom.accentStart;
    dom.inputAccentEnd.value = custom.accentEnd;

    const hasLogo = Boolean(imageUrls[LOGO_BLOB_ID]);
    dom.btnRemoveLogo.classList.toggle('hidden', !hasLogo);
    dom.customLogoControls.classList.toggle('hidden', !hasLogo);
    dom.btnRemoveBg.classList.toggle('hidden', !imageUrls[BG_BLOB_ID]);

    dom.logoSideControl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.side === (custom.logoSide || 'left'));
    });
    const offsetX = Number(custom.logoOffsetX) || 0;
    dom.inputLogoOffsetX.value = String(offsetX);
    dom.logoOffsetXVal.textContent = offsetX > 0 ? `+${offsetX}` : String(offsetX);
    const logoSize = Number(custom.logoSize) || 100;
    dom.inputLogoSize.value = String(logoSize);
    dom.logoSizeVal.textContent = `${logoSize}%`;

    dom.gridSizeControl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.size) === state.gridSize);
    });

    dom.defaultFitControl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fit === state.defaultFit);
    });

    dom.chkIncludeTrayRandomize.checked = Boolean(state.includeTrayOnRandomize);
    dom.chkIncludeMarksExport.checked = Boolean(state.includeMarksOnExport);
  }

  function refreshModalPreview(cellIndex) {
    const cell = state.cells[cellIndex];
    const hasImg = Boolean(cell && cell.imageId && imageUrls[cell.imageId]);

    if (hasImg) {
      dom.modalImageThumb.src = imageUrls[cell.imageId];
      dom.modalImageThumb.classList.remove('hidden');
      dom.modalImageEmptyText.classList.add('hidden');
      dom.btnModalRemoveImage.classList.remove('hidden');
    } else {
      dom.modalImageThumb.removeAttribute('src');
      dom.modalImageThumb.classList.add('hidden');
      dom.modalImageEmptyText.classList.remove('hidden');
      dom.btnModalRemoveImage.classList.add('hidden');
    }

    dom.modalTextPosControl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pos === modalTextPos);
    });

    dom.inputCellFontSize.value = String(modalTextScale);
    dom.modalFontSizeVal.textContent = `${modalTextScale}%`;
  }

  function openTextModal(cellIndex) {
    const cell = state.cells[cellIndex];
    if (cell && cell.locked) {
      showToast(t('toastCellLocked'), 'warn');
      return;
    }
    editingCellIndex = cellIndex;
    dom.cellTextInput.value = cell ? cell.text : '';
    modalTextPos = cell && cell.textPos === 'center' ? 'center' : 'bottom';
    modalTextScale = clampTextScale(cell ? cell.textScale : 100);
    modalOrigTextPos = modalTextPos;
    modalOrigTextScale = modalTextScale;
    refreshModalPreview(cellIndex);
    dom.textModal.classList.remove('hidden');
    setTimeout(() => {
      dom.cellTextInput.focus();
      dom.cellTextInput.setSelectionRange(dom.cellTextInput.value.length, dom.cellTextInput.value.length);
    }, 20);
  }

  function closeTextModal(discardPreview) {
    if (discardPreview !== false && editingCellIndex !== null && state.cells[editingCellIndex]) {
      state.cells[editingCellIndex].textPos = modalOrigTextPos;
      state.cells[editingCellIndex].textScale = modalOrigTextScale;
      renderGrid();
    }
    dom.textModal.classList.add('hidden');
    editingCellIndex = null;
  }

  function saveCellText() {
    if (editingCellIndex === null) return;
    const targetIdx = editingCellIndex;
    const cell = state.cells[targetIdx];
    if (cell) {
      cell.text = dom.cellTextInput.value.trim();
      cell.textPos = modalTextPos;
      cell.textScale = modalTextScale;
      scheduleSave();
      renderGrid(new Set([targetIdx]));
    }
    closeTextModal(false);
  }

  async function uploadCustomAsset(file, blobId, stateFlagKey) {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      showToast(t('toastValidPngJpg'), 'warn');
      return;
    }
    if (imageUrls[blobId]) {
      URL.revokeObjectURL(imageUrls[blobId]);
    }
    if (STORAGE) {
      await STORAGE.saveBlob(blobId, file);
    }
    imageBlobs[blobId] = file;
    imageUrls[blobId] = URL.createObjectURL(file);
    state.customTemplate[stateFlagKey] = true;
    scheduleSave();
    syncUiControls();
    renderCardChrome();
  }

  async function removeCustomAsset(blobId, stateFlagKey) {
    if (imageUrls[blobId]) {
      URL.revokeObjectURL(imageUrls[blobId]);
      delete imageUrls[blobId];
    }
    delete imageBlobs[blobId];
    if (STORAGE) {
      await STORAGE.deleteBlob(blobId);
    }
    state.customTemplate[stateFlagKey] = false;
    scheduleSave();
    syncUiControls();
    renderCardChrome();
  }

  async function handleExportPng() {
    dom.btnExportPng.disabled = true;
    const originalHtml = dom.btnExportPng.innerHTML;
    dom.btnExportPng.textContent = t('exporting');

    try {
      const activeSize = getActiveGridSize();
      const { winningIndices } = computeWinningLines();
      const filename = state.templateMode === 'tga' ? t('exportFileTga') : t('exportFileCustom');
      await EXPORTER.exportToPng({
        templateMode: state.templateMode,
        gridSize: activeSize,
        cells: state.cells.slice(0, activeSize * activeSize),
        defaultFit: state.defaultFit,
        includeMarks: state.mode === 'play' && state.includeMarksOnExport,
        imageUrls,
        customTemplate: state.customTemplate,
        customLogoUrl: imageUrls[LOGO_BLOB_ID] || null,
        customBgUrl: imageUrls[BG_BLOB_ID] || null,
        winningCellIndices: Array.from(winningIndices),
        filename
      });
      showToast(t('toastExportOk'));
    } catch (err) {
      console.error(err);
      showToast(t('toastExportErr'), 'error');
    } finally {
      dom.btnExportPng.disabled = false;
      dom.btnExportPng.innerHTML = originalHtml;
    }
  }

  function setGifModalBusy(busy) {
    dom.btnStartGifExport.disabled = busy;
    dom.gifQualityControl.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
    dom.gifFpsControl.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
    dom.gifDurationControl.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
  }

  async function countActiveAnimatedGifs() {
    const codec = global.BingoGifCodec;
    if (!codec) return 0;

    const activeSize = getActiveGridSize();
    const activeCells = state.cells.slice(0, activeSize * activeSize);
    const ids = new Set();
    activeCells.forEach((cell) => {
      if (cell && cell.imageId && imageBlobs[cell.imageId]) {
        ids.add(cell.imageId);
      }
    });
    if (state.templateMode === 'custom') {
      if (imageBlobs[LOGO_BLOB_ID]) ids.add(LOGO_BLOB_ID);
      if (imageBlobs[BG_BLOB_ID]) ids.add(BG_BLOB_ID);
    }

    const checks = await Promise.all(
      Array.from(ids).map((id) => codec.isAnimatedGifBlob(imageBlobs[id]).catch(() => false))
    );
    return checks.filter(Boolean).length;
  }

  async function openGifModal() {
    setGifModalBusy(false);
    dom.gifProgressWrap.classList.add('hidden');
    dom.gifProgressFill.style.width = '0%';
    dom.gifProgressText.textContent = '';
    dom.gifModal.classList.remove('hidden');

    const count = await countActiveAnimatedGifs();
    dom.gifDetectedInfo.classList.toggle('no-gifs', count === 0);
    if (count === 0) {
      dom.gifDetectedInfo.textContent = t('gifDetectedNone');
    } else if (count === 1) {
      dom.gifDetectedInfo.textContent = t('gifDetectedOne');
    } else {
      dom.gifDetectedInfo.textContent = t('gifDetectedMany', { count });
    }
  }

  function closeGifModal() {
    if (gifExportSignal) {
      gifExportSignal.cancelled = true;
      return;
    }
    dom.gifModal.classList.add('hidden');
  }

  async function startGifExport() {
    if (gifExportSignal) return;
    gifExportSignal = { cancelled: false };
    setGifModalBusy(true);
    dom.gifProgressWrap.classList.remove('hidden');
    dom.gifProgressFill.style.width = '4%';
    dom.gifProgressText.textContent = t('gifStageDecoding');

    try {
      const activeSize = getActiveGridSize();
      const { winningIndices } = computeWinningLines();
      const filename = state.templateMode === 'tga' ? t('exportGifFileTga') : t('exportGifFileCustom');

      const result = await EXPORTER.exportToGif({
        templateMode: state.templateMode,
        gridSize: activeSize,
        cells: state.cells.slice(0, activeSize * activeSize),
        defaultFit: state.defaultFit,
        includeMarks: state.mode === 'play' && state.includeMarksOnExport,
        imageUrls,
        imageBlobs,
        customTemplate: state.customTemplate,
        customLogoUrl: imageUrls[LOGO_BLOB_ID] || null,
        customLogoBlob: imageBlobs[LOGO_BLOB_ID] || null,
        customBgUrl: imageUrls[BG_BLOB_ID] || null,
        customBgBlob: imageBlobs[BG_BLOB_ID] || null,
        winningCellIndices: Array.from(winningIndices),
        quality: gifQuality,
        fps: gifFps,
        durationMode: gifDurationMode,
        signal: gifExportSignal,
        filename,
        onProgress: ({ stage, percent, currentFrame, totalFrames }) => {
          dom.gifProgressFill.style.width = `${percent}%`;
          if (stage === 'decoding') {
            dom.gifProgressText.textContent = t('gifStageDecoding');
          } else if (stage === 'encoding') {
            dom.gifProgressText.textContent = t('gifStageEncoding', {
              current: currentFrame,
              total: totalFrames,
              percent
            });
          } else if (stage === 'finishing' || stage === 'done') {
            dom.gifProgressText.textContent = t('gifStageFinishing');
          }
        }
      });

      if (result && result.cancelled) {
        showToast(t('toastGifCancelled'), 'warn');
        dom.gifModal.classList.add('hidden');
      } else {
        showToast(t('toastGifExportOk'));
        dom.gifModal.classList.add('hidden');
      }
    } catch (err) {
      console.error(err);
      showToast(t('toastGifExportErr'), 'error');
    } finally {
      gifExportSignal = null;
      setGifModalBusy(false);
    }
  }

  function triggerConfetti() {
    const canvas = dom.confettiCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = global.innerWidth;
    canvas.height = global.innerHeight;
    canvas.classList.remove('hidden');

    const colors = [
      state.templateMode === 'tga' ? '#24a8b0' : state.customTemplate.accentStart,
      state.templateMode === 'tga' ? '#f2934b' : state.customTemplate.accentEnd,
      '#ffffff',
      '#fde047'
    ];

    const particles = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      vx: (Math.random() - 0.5) * 5,
      vy: 3 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    let frame = 0;
    function step() {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let alive = false;
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.rot += p.vr;
        if (p.y < canvas.height + 30) alive = true;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      if (alive && frame < 150) {
        requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.classList.add('hidden');
      }
    }

    requestAnimationFrame(step);
  }

  async function resetEverything() {
    const keepLang = state.lang;
    Object.keys(imageUrls).forEach((key) => {
      URL.revokeObjectURL(imageUrls[key]);
      delete imageUrls[key];
    });
    Object.keys(imageBlobs).forEach((key) => {
      delete imageBlobs[key];
    });
    if (STORAGE) {
      await STORAGE.clearAll();
    }
    state = createDefaultState();
    state.lang = keepLang;
    selectedTrayImageId = null;
    lastBingoCount = 0;
    applyThemeVariables();
    if (I18N) I18N.applyStaticTranslations(state.lang);
    syncUiControls();
    renderCardChrome();
    renderTray();
    renderGrid();
    dom.confirmModal.classList.add('hidden');
    showToast(t('toastResetDone'));
  }

  function setLanguage(lang) {
    const next = lang === 'en' ? 'en' : 'es';
    if (state.lang === next) return;
    state.lang = next;
    scheduleSave();
    if (I18N) I18N.applyStaticTranslations(state.lang);
    syncUiControls();
    renderTray();
    renderGrid();
  }

  function bindEvents() {
    dom.btnModeEdit.addEventListener('click', () => {
      state.mode = 'edit';
      scheduleSave();
      syncUiControls();
      renderCardChrome();
      renderGrid();
    });

    dom.btnModePlay.addEventListener('click', () => {
      state.mode = 'play';
      selectedTrayImageId = null;
      lastBingoCount = computeWinningLines().linesCount;
      scheduleSave();
      syncUiControls();
      renderCardChrome();
      renderTray();
      renderGrid();
    });

    dom.btnTplTga.addEventListener('click', () => {
      state.templateMode = 'tga';
      normalizeCellsLength(25);
      applyThemeVariables();
      scheduleSave();
      syncUiControls();
      renderCardChrome();
      renderTray();
      renderGrid();
    });

    dom.btnTplCustom.addEventListener('click', () => {
      state.templateMode = 'custom';
      normalizeCellsLength(state.gridSize * state.gridSize);
      applyThemeVariables();
      scheduleSave();
      syncUiControls();
      renderCardChrome();
      renderTray();
      renderGrid();
    });

    dom.langControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.lang) return;
      setLanguage(btn.dataset.lang);
    });

    dom.btnRandomize.addEventListener('click', randomizeBoard);
    dom.btnExportPng.addEventListener('click', handleExportPng);
    dom.btnExportGif.addEventListener('click', openGifModal);

    dom.gifQualityControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.disabled) return;
      gifQuality = btn.dataset.quality === 'hd' ? 'hd' : 'standard';
      dom.gifQualityControl.querySelectorAll('.seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.quality === gifQuality);
      });
    });

    dom.gifFpsControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.disabled) return;
      gifFps = Number(btn.dataset.fps) === 15 ? 15 : 12;
      dom.gifFpsControl.querySelectorAll('.seg-btn').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.fps) === gifFps);
      });
    });

    dom.gifDurationControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || btn.disabled) return;
      gifDurationMode = btn.dataset.dur || 'auto';
      dom.gifDurationControl.querySelectorAll('.seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.dur === gifDurationMode);
      });
    });

    dom.btnCloseGifModal.addEventListener('click', closeGifModal);
    dom.btnCancelGifModal.addEventListener('click', closeGifModal);
    dom.btnStartGifExport.addEventListener('click', startGifExport);
    dom.gifModal.addEventListener('click', (e) => {
      if (e.target === dom.gifModal) closeGifModal();
    });

    dom.trayDropzone.addEventListener('click', () => dom.inputTrayImages.click());
    dom.trayDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dom.inputTrayImages.click();
      }
    });

    dom.inputTrayImages.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFilesUpload(e.target.files);
        e.target.value = '';
      }
    });

    dom.trayDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dom.trayDropzone.classList.add('drag-over');
    });

    dom.trayDropzone.addEventListener('dragleave', () => {
      dom.trayDropzone.classList.remove('drag-over');
    });

    dom.trayDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dom.trayDropzone.classList.remove('drag-over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFilesUpload(e.dataTransfer.files);
      }
    });

    dom.trayGridWrap.addEventListener('dragover', (e) => {
      if (state.mode !== 'edit') return;
      e.preventDefault();
      dom.trayGridWrap.classList.add('drag-over');
    });

    dom.trayGridWrap.addEventListener('dragleave', () => {
      dom.trayGridWrap.classList.remove('drag-over');
    });

    dom.trayGridWrap.addEventListener('drop', (e) => {
      if (state.mode !== 'edit') return;
      e.preventDefault();
      dom.trayGridWrap.classList.remove('drag-over');

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFilesUpload(e.dataTransfer.files);
        return;
      }

      if (dragState && dragState.type === 'cell') {
        const idx = dragState.cellIndex;
        dragState = null;
        returnCellImageToTray(idx);
      }
    });

    document.addEventListener('paste', (e) => {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!e.clipboardData || !e.clipboardData.items) return;

      const pastedFiles = [];
      for (let i = 0; i < e.clipboardData.items.length; i += 1) {
        const item = e.clipboardData.items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        handleFilesUpload(pastedFiles);
      }
    });

    dom.btnAutoFill.addEventListener('click', autoFillEmptyCells);
    dom.btnReturnAllTray.addEventListener('click', returnAllBoardImagesToTray);

    dom.chkIncludeTrayRandomize.addEventListener('change', (e) => {
      state.includeTrayOnRandomize = e.target.checked;
      scheduleSave();
    });

    dom.defaultFitControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.defaultFit = btn.dataset.fit;
      scheduleSave();
      syncUiControls();
      renderGrid();
    });

    dom.chkIncludeMarksExport.addEventListener('change', (e) => {
      state.includeMarksOnExport = e.target.checked;
      scheduleSave();
    });

    dom.btnClearMarks.addEventListener('click', () => {
      state.cells.forEach((c) => {
        c.marked = false;
      });
      lastBingoCount = 0;
      scheduleSave();
      renderGrid();
      showToast(t('toastMarksCleared'));
    });

    dom.inputCustomTitle.addEventListener('input', (e) => {
      state.customTemplate.title = e.target.value;
      scheduleSave();
      renderCardChrome();
    });

    dom.inputCustomTitleScale.addEventListener('input', (e) => {
      state.customTemplate.titleScale = Number(e.target.value);
      dom.customTitleScaleVal.textContent = `${state.customTemplate.titleScale}%`;
      scheduleSave();
      renderCardChrome();
    });

    dom.logoSideControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.side) return;
      state.customTemplate.logoSide = btn.dataset.side === 'right' ? 'right' : 'left';
      scheduleSave();
      syncUiControls();
      renderCardChrome();
    });

    dom.inputLogoOffsetX.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      state.customTemplate.logoOffsetX = val;
      dom.logoOffsetXVal.textContent = val > 0 ? `+${val}` : String(val);
      scheduleSave();
      renderCardChrome();
    });

    dom.btnResetLogoPos.addEventListener('click', () => {
      state.customTemplate.logoOffsetX = 0;
      dom.inputLogoOffsetX.value = '0';
      dom.logoOffsetXVal.textContent = '0';
      scheduleSave();
      renderCardChrome();
    });

    dom.inputLogoSize.addEventListener('input', (e) => {
      state.customTemplate.logoSize = Number(e.target.value);
      dom.logoSizeVal.textContent = `${state.customTemplate.logoSize}%`;
      scheduleSave();
      renderCardChrome();
    });

    global.addEventListener('resize', () => {
      if (state.templateMode === 'custom') fitCustomTitle();
    });

    dom.btnUploadLogo.addEventListener('click', () => dom.inputLogoFile.click());
    dom.inputLogoFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        uploadCustomAsset(e.target.files[0], LOGO_BLOB_ID, 'hasLogo');
        e.target.value = '';
      }
    });
    dom.btnRemoveLogo.addEventListener('click', () => removeCustomAsset(LOGO_BLOB_ID, 'hasLogo'));

    dom.btnUploadBg.addEventListener('click', () => dom.inputBgFile.click());
    dom.inputBgFile.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        uploadCustomAsset(e.target.files[0], BG_BLOB_ID, 'hasBg');
        e.target.value = '';
      }
    });
    dom.btnRemoveBg.addEventListener('click', () => removeCustomAsset(BG_BLOB_ID, 'hasBg'));

    dom.inputBgDim.addEventListener('input', (e) => {
      state.customTemplate.bgDim = Number(e.target.value);
      dom.bgDimValue.textContent = `${state.customTemplate.bgDim}%`;
      scheduleSave();
      renderCardChrome();
    });

    dom.gridSizeControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      const newSize = Number(btn.dataset.size);
      if (![3, 4, 5].includes(newSize) || newSize === state.gridSize) return;

      state.gridSize = newSize;
      const newMax = newSize * newSize;
      normalizeCellsLength(newMax);
      lastBingoCount = computeWinningLines().linesCount;

      const totalImgs = getTotalImagesCount();
      if (totalImgs > newMax) {
        showToast(t('toastShrinkWarn', { total: totalImgs, n: newSize, max: newMax }), 'warn');
      }

      scheduleSave();
      syncUiControls();
      renderCardChrome();
      renderTray();
      renderGrid();
    });

    dom.inputAccentStart.addEventListener('input', (e) => {
      state.customTemplate.accentStart = e.target.value;
      applyThemeVariables();
      scheduleSave();
      renderCardChrome();
    });

    dom.inputAccentEnd.addEventListener('input', (e) => {
      state.customTemplate.accentEnd = e.target.value;
      applyThemeVariables();
      scheduleSave();
      renderCardChrome();
    });

    document.querySelectorAll('.preset-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        state.customTemplate.accentStart = dot.dataset.start;
        state.customTemplate.accentEnd = dot.dataset.end;
        applyThemeVariables();
        scheduleSave();
        syncUiControls();
        renderCardChrome();
      });
    });

    dom.btnClearTexts.addEventListener('click', () => {
      state.cells.forEach((c) => {
        if (!c.locked) c.text = '';
      });
      scheduleSave();
      renderGrid();
      showToast(t('toastTextsCleared'));
    });

    dom.btnResetAll.addEventListener('click', () => {
      dom.confirmModal.classList.remove('hidden');
    });

    dom.btnCloseConfirmModal.addEventListener('click', () => dom.confirmModal.classList.add('hidden'));
    dom.btnCancelReset.addEventListener('click', () => dom.confirmModal.classList.add('hidden'));
    dom.btnConfirmReset.addEventListener('click', resetEverything);
    dom.confirmModal.addEventListener('click', (e) => {
      if (e.target === dom.confirmModal) dom.confirmModal.classList.add('hidden');
    });

    // Cell Editor Modal Events
    dom.modalTextPosControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn || !btn.dataset.pos) return;
      modalTextPos = btn.dataset.pos === 'center' ? 'center' : 'bottom';
      if (editingCellIndex !== null && state.cells[editingCellIndex]) {
        state.cells[editingCellIndex].textPos = modalTextPos;
        renderGrid();
      }
      refreshModalPreview(editingCellIndex);
    });

    dom.inputCellFontSize.addEventListener('input', (e) => {
      modalTextScale = clampTextScale(e.target.value);
      dom.modalFontSizeVal.textContent = `${modalTextScale}%`;
      if (editingCellIndex !== null && state.cells[editingCellIndex]) {
        state.cells[editingCellIndex].textScale = modalTextScale;
        renderGrid();
      }
    });

    dom.btnResetFontSize.addEventListener('click', () => {
      modalTextScale = 100;
      dom.inputCellFontSize.value = '100';
      dom.modalFontSizeVal.textContent = '100%';
      if (editingCellIndex !== null && state.cells[editingCellIndex]) {
        state.cells[editingCellIndex].textScale = 100;
        renderGrid();
      }
    });

    dom.btnModalUploadImage.addEventListener('click', () => {
      if (editingCellIndex === null) return;
      dom.inputModalCellImage.click();
    });

    dom.inputModalCellImage.addEventListener('change', async (e) => {
      if (editingCellIndex === null || !e.target.files || !e.target.files.length) return;
      const targetIdx = editingCellIndex;
      // Preserve typed text immediately before re-render
      if (state.cells[targetIdx]) {
        state.cells[targetIdx].text = dom.cellTextInput.value.trim();
        state.cells[targetIdx].textPos = modalTextPos;
      }
      await handleFilesUpload([e.target.files[0]], targetIdx);
      e.target.value = '';
      refreshModalPreview(targetIdx);
    });

    dom.btnModalRemoveImage.addEventListener('click', () => {
      if (editingCellIndex === null) return;
      const targetIdx = editingCellIndex;
      if (state.cells[targetIdx]) {
        state.cells[targetIdx].text = dom.cellTextInput.value.trim();
        state.cells[targetIdx].textPos = modalTextPos;
      }
      returnCellImageToTray(targetIdx);
      refreshModalPreview(targetIdx);
    });

    dom.btnCloseTextModal.addEventListener('click', closeTextModal);
    dom.btnCancelTextModal.addEventListener('click', closeTextModal);
    dom.btnClearCellText.addEventListener('click', () => {
      dom.cellTextInput.value = '';
      saveCellText();
    });
    dom.btnSaveCellText.addEventListener('click', saveCellText);
    dom.textModal.addEventListener('click', (e) => {
      if (e.target === dom.textModal) closeTextModal();
    });

    dom.cellTextInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        saveCellText();
      } else if (e.key === 'Escape') {
        closeTextModal();
      }
    });
  }

  async function init() {
    cacheDom();

    if (global.DEFAULT_TGA_TEMPLATE_DATA_URL) {
      dom.tgaTemplateImg.src = global.DEFAULT_TGA_TEMPLATE_DATA_URL;
    } else {
      dom.tgaTemplateImg.src = 'assets/tga-template.jpg';
    }

    if (STORAGE) {
      await STORAGE.init();
      const [savedState, allBlobs] = await Promise.all([
        STORAGE.loadState(),
        STORAGE.getAllBlobs()
      ]);

      if (allBlobs && allBlobs.size > 0) {
        allBlobs.forEach((blob, id) => {
          imageBlobs[id] = blob;
          imageUrls[id] = URL.createObjectURL(blob);
        });
      }

      if (savedState) {
        const def = createDefaultState();
        state = {
          ...def,
          ...savedState,
          customTemplate: {
            ...def.customTemplate,
            ...(savedState.customTemplate || {})
          }
        };
      }
    }

    state.lang = state.lang === 'en' ? 'en' : 'es';
    state.trayOrder = (state.trayOrder || []).filter((id) => Boolean(imageUrls[id]));
    state.cells = (state.cells || []).map((cell) => ({
      ...createEmptyCell(),
      ...cell,
      textPos: cell && cell.textPos === 'center' ? 'center' : 'bottom',
      textScale: clampTextScale(cell ? cell.textScale : 100),
      imageId: cell && cell.imageId && imageUrls[cell.imageId] ? cell.imageId : null
    }));

    normalizeCellsLength(getMaxCells());
    lastBingoCount = computeWinningLines().linesCount;

    bindEvents();
    applyThemeVariables();
    if (I18N) I18N.applyStaticTranslations(state.lang);
    syncUiControls();
    renderCardChrome();
    renderTray();
    renderGrid();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
