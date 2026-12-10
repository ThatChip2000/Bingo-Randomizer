/**
 * Zero-dependency client-side Animated GIF decoder & fast GIF89a encoder.
 * - Decoding uses native ImageDecoder when available (Chrome/Edge) with a pure-JS GIF87a/89a fallback.
 * - Encoding uses 15-bit RGB555 Median-Cut quantization + variable-width GIF LZW + NETSCAPE2.0 loop.
 */
(function (global) {
  'use strict';

  function hasGifHeader(bytes) {
    if (!bytes || bytes.length < 6) return false;
    // "GIF87a" or "GIF89a"
    return (
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38 &&
      (bytes[4] === 0x37 || bytes[4] === 0x39) &&
      bytes[5] === 0x61
    );
  }

  function skipSubBlocks(bytes, offset) {
    let pos = offset;
    while (pos < bytes.length) {
      const size = bytes[pos++];
      if (size === 0) break;
      pos += size;
    }
    return pos;
  }

  /**
   * Fast structural scan to check if a Blob is a multi-frame animated GIF.
   */
  async function isAnimatedGifBlob(blob) {
    if (!blob) return false;
    if (blob.type && blob.type !== 'image/gif' && !blob.type.includes('gif')) {
      return false;
    }
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (!hasGifHeader(bytes) || bytes.length < 14) return false;

    const packed = bytes[10];
    const hasGct = (packed & 0x80) !== 0;
    const gctSize = hasGct ? 3 * (1 << ((packed & 0x07) + 1)) : 0;
    let pos = 13 + gctSize;
    let frames = 0;

    while (pos < bytes.length) {
      const block = bytes[pos++];
      if (block === 0x3b) break; // Trailer
      if (block === 0x21) {
        // Extension
        if (pos >= bytes.length) break;
        pos += 1; // Label
        pos = skipSubBlocks(bytes, pos);
      } else if (block === 0x2c) {
        // Image Descriptor
        frames += 1;
        if (frames > 1) return true;
        if (pos + 9 > bytes.length) break;
        const imgPacked = bytes[pos + 8];
        const hasLct = (imgPacked & 0x80) !== 0;
        const lctSize = hasLct ? 3 * (1 << ((imgPacked & 0x07) + 1)) : 0;
        pos += 9 + lctSize + 1; // +1 for LZW minimum code size
        pos = skipSubBlocks(bytes, pos);
      } else {
        break;
      }
    }
    return false;
  }

  async function decodeWithImageDecoder(arrayBuffer) {
    const decoder = new global.ImageDecoder({ data: arrayBuffer, type: 'image/gif' });
    try {
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const frameCount = track ? track.frameCount : 1;
      const frames = [];
      let cursorMs = 0;

      for (let i = 0; i < frameCount; i += 1) {
        const result = await decoder.decode({ frameIndex: i });
        const img = result.image;
        const w = img.displayWidth || img.codedWidth || 1;
        const h = img.displayHeight || img.codedHeight || 1;

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        const rawUs = typeof img.duration === 'number' && img.duration > 0 ? img.duration : 100000;
        const delayMs = Math.max(20, Math.round(rawUs / 1000));
        img.close();

        frames.push({
          canvas,
          startMs: cursorMs,
          endMs: cursorMs + delayMs,
          delayMs
        });
        cursorMs += delayMs;
      }

      return {
        isAnimated: frames.length > 1,
        frames,
        totalDurationMs: Math.max(20, cursorMs)
      };
    } finally {
      if (typeof decoder.close === 'function') {
        decoder.close();
      }
    }
  }

  function lzwDecode(minCodeSize, dataBytes, pixelCount) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let codeMask = (1 << codeSize) - 1;

    const prefix = new Int32Array(4096);
    const suffix = new Uint8Array(4096);
    const pixelStack = new Uint8Array(4097);

    for (let i = 0; i < clearCode; i += 1) {
      prefix[i] = 0;
      suffix[i] = i;
    }

    const out = new Uint8Array(pixelCount);
    let outIdx = 0;
    let bitBuf = 0;
    let bitCount = 0;
    let bytePos = 0;
    let oldCode = -1;
    let firstChar = 0;

    function nextLzwCode() {
      while (bitCount < codeSize && bytePos < dataBytes.length) {
        bitBuf |= dataBytes[bytePos++] << bitCount;
        bitCount += 8;
      }
      if (bitCount < codeSize) return -1;
      const code = bitBuf & codeMask;
      bitBuf >>= codeSize;
      bitCount -= codeSize;
      return code;
    }

    while (outIdx < pixelCount) {
      const code = nextLzwCode();
      if (code === -1 || code === eoiCode) break;

      if (code === clearCode) {
        codeSize = minCodeSize + 1;
        codeMask = (1 << codeSize) - 1;
        nextCode = eoiCode + 1;
        oldCode = -1;
        continue;
      }

      if (oldCode === -1) {
        out[outIdx++] = suffix[code];
        oldCode = code;
        firstChar = suffix[code];
        continue;
      }

      let cur = code;
      let stackTop = 0;
      if (cur >= nextCode) {
        pixelStack[stackTop++] = firstChar;
        cur = oldCode;
      }

      while (cur >= clearCode && stackTop < 4096) {
        pixelStack[stackTop++] = suffix[cur];
        cur = prefix[cur];
      }

      firstChar = suffix[cur];
      pixelStack[stackTop++] = firstChar;

      if (nextCode < 4096) {
        prefix[nextCode] = oldCode;
        suffix[nextCode] = firstChar;
        nextCode += 1;
        if (nextCode > codeMask && codeSize < 12) {
          codeSize += 1;
          codeMask = (1 << codeSize) - 1;
        }
      }

      while (stackTop > 0 && outIdx < pixelCount) {
        out[outIdx++] = pixelStack[--stackTop];
      }
      oldCode = code;
    }

    return out;
  }

  function decodeGifPureJs(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    if (!hasGifHeader(bytes)) {
      throw new Error('Archivo GIF inválido');
    }

    const screenW = bytes[6] | (bytes[7] << 8);
    const screenH = bytes[8] | (bytes[9] << 8);
    const packed = bytes[10];
    const hasGct = (packed & 0x80) !== 0;
    const gctCount = hasGct ? (1 << ((packed & 0x07) + 1)) : 0;

    let pos = 13;
    let gct = null;
    if (hasGct) {
      gct = bytes.subarray(pos, pos + gctCount * 3);
      pos += gctCount * 3;
    }

    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = screenW;
    screenCanvas.height = screenH;
    const screenCtx = screenCanvas.getContext('2d');

    const patchCanvas = document.createElement('canvas');
    const patchCtx = patchCanvas.getContext('2d');

    let gce = { disposal: 0, delayMs: 100, hasTrans: false, transIdx: 0 };
    const frames = [];
    let cursorMs = 0;

    while (pos < bytes.length) {
      const block = bytes[pos++];
      if (block === 0x3b) break;

      if (block === 0x21) {
        const label = bytes[pos++];
        if (label === 0xf9 && pos < bytes.length && bytes[pos] === 4) {
          const gcePacked = bytes[pos + 1];
          const delayCs = bytes[pos + 2] | (bytes[pos + 3] << 8);
          gce = {
            disposal: (gcePacked >> 2) & 0x07,
            hasTrans: (gcePacked & 0x01) !== 0,
            transIdx: bytes[pos + 4],
            delayMs: Math.max(20, (delayCs || 10) * 10)
          };
          pos += 5;
          pos = skipSubBlocks(bytes, pos);
        } else {
          pos = skipSubBlocks(bytes, pos);
        }
      } else if (block === 0x2c) {
        const ix = bytes[pos] | (bytes[pos + 1] << 8);
        const iy = bytes[pos + 2] | (bytes[pos + 3] << 8);
        const iw = bytes[pos + 4] | (bytes[pos + 5] << 8);
        const ih = bytes[pos + 6] | (bytes[pos + 7] << 8);
        const imgPacked = bytes[pos + 8];
        pos += 9;

        const hasLct = (imgPacked & 0x80) !== 0;
        const interlaced = (imgPacked & 0x40) !== 0;
        const lctCount = hasLct ? (1 << ((imgPacked & 0x07) + 1)) : 0;

        let colorTable = gct;
        if (hasLct) {
          colorTable = bytes.subarray(pos, pos + lctCount * 3);
          pos += lctCount * 3;
        }

        const minCodeSize = bytes[pos++];
        const chunks = [];
        let totalLen = 0;
        while (pos < bytes.length) {
          const sz = bytes[pos++];
          if (sz === 0) break;
          chunks.push(bytes.subarray(pos, pos + sz));
          totalLen += sz;
          pos += sz;
        }

        const lzwBytes = new Uint8Array(totalLen);
        let offset = 0;
        chunks.forEach((c) => {
          lzwBytes.set(c, offset);
          offset += c.length;
        });

        let previousSnap = null;
        if (gce.disposal === 3) {
          previousSnap = screenCtx.getImageData(0, 0, screenW, screenH);
        }

        const indices = lzwDecode(minCodeSize, lzwBytes, iw * ih);
        patchCanvas.width = iw;
        patchCanvas.height = ih;
        const imgData = patchCtx.createImageData(iw, ih);
        const dst = imgData.data;

        const deinterlacedRow = (rowIdx) => {
          if (!interlaced) return rowIdx;
          const passStarts = [0, 4, 2, 1];
          const passSteps = [8, 8, 4, 2];
          let remaining = rowIdx;
          for (let p = 0; p < 4; p += 1) {
            const count = Math.ceil((ih - passStarts[p]) / passSteps[p]);
            if (remaining < count) {
              return passStarts[p] + remaining * passSteps[p];
            }
            remaining -= count;
          }
          return rowIdx;
        };

        for (let r = 0; r < ih; r += 1) {
          const destRow = deinterlacedRow(r);
          for (let c = 0; c < iw; c += 1) {
            const ci = indices[r * iw + c];
            if (gce.hasTrans && ci === gce.transIdx) continue;
            const outPos = (destRow * iw + c) * 4;
            const palPos = ci * 3;
            dst[outPos] = colorTable ? colorTable[palPos] : 0;
            dst[outPos + 1] = colorTable ? colorTable[palPos + 1] : 0;
            dst[outPos + 2] = colorTable ? colorTable[palPos + 2] : 0;
            dst[outPos + 3] = 255;
          }
        }

        patchCtx.putImageData(imgData, 0, 0);
        screenCtx.drawImage(patchCanvas, ix, iy);

        const frameCanvas = document.createElement('canvas');
        frameCanvas.width = screenW;
        frameCanvas.height = screenH;
        frameCanvas.getContext('2d').drawImage(screenCanvas, 0, 0);

        frames.push({
          canvas: frameCanvas,
          startMs: cursorMs,
          endMs: cursorMs + gce.delayMs,
          delayMs: gce.delayMs
        });
        cursorMs += gce.delayMs;

        if (gce.disposal === 2) {
          screenCtx.clearRect(ix, iy, iw, ih);
        } else if (gce.disposal === 3 && previousSnap) {
          screenCtx.putImageData(previousSnap, 0, 0);
        }

        gce = { disposal: 0, delayMs: 100, hasTrans: false, transIdx: 0 };
      } else {
        break;
      }
    }

    return {
      isAnimated: frames.length > 1,
      frames,
      totalDurationMs: Math.max(20, cursorMs)
    };
  }

  async function decodeGifBlob(blob) {
    const arrayBuffer = await blob.arrayBuffer();
    if (typeof global.ImageDecoder === 'function') {
      try {
        return await decodeWithImageDecoder(arrayBuffer);
      } catch (_err) {
        // Fall through to pure-JS parser
      }
    }
    return decodeGifPureJs(arrayBuffer);
  }

  // ==================== GIF89a Encoder (Median-Cut RGB555 + LZW) ====================

  function buildMedianCutPalette(rgba, pixelCount) {
    const hist = new Uint32Array(32768);
    for (let i = 0; i < pixelCount; i += 1) {
      const p = i * 4;
      const r5 = rgba[p] >> 3;
      const g5 = rgba[p + 1] >> 3;
      const b5 = rgba[p + 2] >> 3;
      hist[(r5 << 10) | (g5 << 5) | b5] += 1;
    }

    const popBins = [];
    for (let bin = 0; bin < 32768; bin += 1) {
      if (hist[bin] > 0) popBins.push(bin);
    }

    const palette = new Uint8Array(768);
    const lut = new Uint8Array(32768);

    if (popBins.length <= 256) {
      for (let i = 0; i < popBins.length; i += 1) {
        const bin = popBins[i];
        const r5 = (bin >> 10) & 31;
        const g5 = (bin >> 5) & 31;
        const b5 = bin & 31;
        palette[i * 3] = (r5 << 3) | (r5 >> 2);
        palette[i * 3 + 1] = (g5 << 3) | (g5 >> 2);
        palette[i * 3 + 2] = (b5 << 3) | (b5 >> 2);
        lut[bin] = i;
      }
      return { palette, lut };
    }

    function createBox(bins) {
      let rMin = 31; let rMax = 0;
      let gMin = 31; let gMax = 0;
      let bMin = 31; let bMax = 0;
      let weight = 0;

      for (let i = 0; i < bins.length; i += 1) {
        const bin = bins[i];
        const r = (bin >> 10) & 31;
        const g = (bin >> 5) & 31;
        const b = bin & 31;
        if (r < rMin) rMin = r; if (r > rMax) rMax = r;
        if (g < gMin) gMin = g; if (g > gMax) gMax = g;
        if (b < bMin) bMin = b; if (b > bMax) bMax = b;
        weight += hist[bin];
      }

      const rSpan = rMax - rMin;
      const gSpan = gMax - gMin;
      const bSpan = bMax - bMin;
      const maxSpan = Math.max(rSpan, gSpan, bSpan);
      return { bins, weight, rSpan, gSpan, bSpan, maxSpan };
    }

    const boxes = [createBox(popBins)];

    while (boxes.length < 256) {
      let bestIdx = -1;
      let bestScore = -1;

      for (let i = 0; i < boxes.length; i += 1) {
        const box = boxes[i];
        if (box.bins.length <= 1 || box.maxSpan === 0) continue;
        const score = box.maxSpan * Math.sqrt(box.weight);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) break;
      const target = boxes.splice(bestIdx, 1)[0];
      const shift = target.rSpan >= target.gSpan && target.rSpan >= target.bSpan
        ? 10
        : (target.gSpan >= target.bSpan ? 5 : 0);

      target.bins.sort((a, b) => ((a >> shift) & 31) - ((b >> shift) & 31));

      const halfWeight = target.weight / 2;
      let acc = 0;
      let splitAt = 1;
      for (let i = 0; i < target.bins.length - 1; i += 1) {
        acc += hist[target.bins[i]];
        if (acc >= halfWeight) {
          splitAt = i + 1;
          break;
        }
      }

      boxes.push(createBox(target.bins.slice(0, splitAt)));
      boxes.push(createBox(target.bins.slice(splitAt)));
    }

    const palCount = Math.min(256, boxes.length);
    for (let i = 0; i < palCount; i += 1) {
      const bins = boxes[i].bins;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let wSum = 0;

      for (let j = 0; j < bins.length; j += 1) {
        const bin = bins[j];
        const w = hist[bin];
        const r5 = (bin >> 10) & 31;
        const g5 = (bin >> 5) & 31;
        const b5 = bin & 31;
        rSum += ((r5 << 3) | (r5 >> 2)) * w;
        gSum += ((g5 << 3) | (g5 >> 2)) * w;
        bSum += ((b5 << 3) | (b5 >> 2)) * w;
        wSum += w;
        lut[bin] = i;
      }

      palette[i * 3] = Math.round(rSum / wSum);
      palette[i * 3 + 1] = Math.round(gSum / wSum);
      palette[i * 3 + 2] = Math.round(bSum / wSum);
    }

    return { palette, lut };
  }

  function encodeLzwFrame(indexedPixels, writeSubBlocks) {
    const CLEAR_CODE = 256;
    const EOI_CODE = 257;
    const HASH_SIZE = 16384;
    const hashKeys = new Int32Array(HASH_SIZE);
    const hashVals = new Uint16Array(HASH_SIZE);
    hashKeys.fill(-1);

    let codeSize = 9;
    let nextCode = 258;
    let bitBuf = 0;
    let bitCount = 0;

    const blockBuf = new Uint8Array(256);
    let blockLen = 0;

    function flushByte(b) {
      blockBuf[1 + blockLen] = b;
      blockLen += 1;
      if (blockLen === 255) {
        blockBuf[0] = 255;
        writeSubBlocks(blockBuf, 256);
        blockLen = 0;
      }
    }

    function writeCode(code) {
      bitBuf |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        flushByte(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    }

    writeCode(CLEAR_CODE);

    let prefix = indexedPixels[0];
    for (let i = 1; i < indexedPixels.length; i += 1) {
      const k = indexedPixels[i];
      const key = (prefix << 8) | k;
      let h = ((prefix << 4) ^ k) & (HASH_SIZE - 1);
      let found = -1;

      while (hashKeys[h] !== -1) {
        if (hashKeys[h] === key) {
          found = hashVals[h];
          break;
        }
        h = (h + 1) & (HASH_SIZE - 1);
      }

      if (found !== -1) {
        prefix = found;
      } else {
        writeCode(prefix);
        if (nextCode < 4096) {
          hashKeys[h] = key;
          hashVals[h] = nextCode;
          nextCode += 1;
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize += 1;
          }
        } else {
          writeCode(CLEAR_CODE);
          hashKeys.fill(-1);
          nextCode = 258;
          codeSize = 9;
        }
        prefix = k;
      }
    }

    writeCode(prefix);
    writeCode(EOI_CODE);

    if (bitCount > 0) {
      flushByte(bitBuf & 0xff);
    }
    if (blockLen > 0) {
      blockBuf[0] = blockLen;
      writeSubBlocks(blockBuf, blockLen + 1);
    }
    // Block terminator
    writeSubBlocks(new Uint8Array([0]), 1);
  }

  function createGifEncoder(width, height) {
    const chunks = [];
    const indexedBuffer = new Uint8Array(width * height);

    function pushBytes(arr) {
      chunks.push(new Uint8Array(arr));
    }

    function pushSlice(arr, len) {
      chunks.push(arr.slice(0, len));
    }

    // Header "GIF89a"
    pushBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);

    // Logical Screen Descriptor (no GCT, each frame carries an optimal 256-color LCT)
    pushBytes([
      width & 0xff, (width >> 8) & 0xff,
      height & 0xff, (height >> 8) & 0xff,
      0x70, // GCT=0, Color Res=7 (8-bit), Sort=0, Size=0
      0x00, // Background color index
      0x00  // Pixel aspect ratio
    ]);

    // NETSCAPE2.0 Application Extension for infinite looping (loop = 0)
    pushBytes([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00
    ]);

    function addFrame(rgba, delayMs) {
      const pixelCount = width * height;
      const { palette, lut } = buildMedianCutPalette(rgba, pixelCount);

      for (let i = 0; i < pixelCount; i += 1) {
        const p = i * 4;
        const bin = ((rgba[p] >> 3) << 10) | ((rgba[p + 1] >> 3) << 5) | (rgba[p + 2] >> 3);
        indexedBuffer[i] = lut[bin];
      }

      const delayCs = Math.max(2, Math.round((delayMs || 80) / 10));

      // Graphics Control Extension
      pushBytes([
        0x21, 0xf9, 0x04,
        0x04, // Disposal method = 1 (do not dispose), no transparent index
        delayCs & 0xff, (delayCs >> 8) & 0xff,
        0x00, // Transparent index
        0x00  // Block terminator
      ]);

      // Image Descriptor with 256-color Local Color Table (0x87)
      pushBytes([
        0x2c,
        0x00, 0x00, 0x00, 0x00,
        width & 0xff, (width >> 8) & 0xff,
        height & 0xff, (height >> 8) & 0xff,
        0x87
      ]);

      // 256 * 3 bytes Local Color Table
      chunks.push(palette);

      // LZW minimum code size = 8
      pushBytes([0x08]);

      encodeLzwFrame(indexedBuffer, pushSlice);
    }

    function finish() {
      pushBytes([0x3b]); // GIF Trailer
      return new Blob(chunks, { type: 'image/gif' });
    }

    return {
      addFrame,
      finish
    };
  }

  global.BingoGifCodec = {
    isAnimatedGifBlob,
    decodeGifBlob,
    createGifEncoder
  };
})(window);
