(function () {
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function imageFromBlob(blob) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(blob);
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Gambar wayang tidak dapat dianalisis.'));
      };
      image.src = url;
    });
  }

  function hasPixel(data, width, height, x, y) {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= width || py >= height) return false;
    return data[(py * width + px) * 4 + 3] > 24;
  }

  function detectHands(data, width, height) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    let transparent = 0;
    let border = 0;
    let borderTransparent = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const opaque = data[(y * width + x) * 4 + 3] > 24;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          border++;
          if (!opaque) borderTransparent++;
        }
        if (opaque) {
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        } else {
          transparent++;
        }
      }
    }

    if (maxX < minX || maxY < minY || transparent === 0 || borderTransparent / border < 0.08) {
      return { hands: [], reason: 'Gunakan gambar dengan latar transparan agar lengan dapat dikenali.' };
    }

    const boxWidth = maxX - minX + 1;
    const boxHeight = maxY - minY + 1;
    const centerX = (minX + maxX) / 2;
    const firstY = Math.round(minY + boxHeight * 0.2);
    const lastY = Math.round(minY + boxHeight * 0.72);
    const hands = [];

    for (const side of ['left', 'right']) {
      let candidate = null;
      for (let y = firstY; y <= lastY; y++) {
        let edge = side === 'left' ? maxX : minX;
        let found = false;
        if (side === 'left') {
          for (let x = minX; x <= centerX - boxWidth * 0.12; x++) {
            if (hasPixel(data, width, height, x, y)) {
              edge = x;
              found = true;
              break;
            }
          }
        } else {
          for (let x = maxX; x >= centerX + boxWidth * 0.12; x--) {
            if (hasPixel(data, width, height, x, y)) {
              edge = x;
              found = true;
              break;
            }
          }
        }
        if (!found) continue;

        let support = 0;
        for (let offsetY = -1; offsetY <= 1; offsetY++) {
          for (let offsetX = -1; offsetX <= 1; offsetX++) {
            if (hasPixel(data, width, height, edge + offsetX, y + offsetY)) support++;
          }
        }
        if (support < 4) continue;

        const extension = side === 'left' ? centerX - edge : edge - centerX;
        const score = extension - Math.abs(y - (minY + boxHeight * 0.46)) * 0.28;
        if (!candidate || score > candidate.score) candidate = { x: edge, y, score, extension };
      }

      const minimumExtension = boxWidth * 0.13;
      if (!candidate || candidate.extension < minimumExtension) continue;

      const shoulder = {
        x: clamp(centerX + (side === 'left' ? -1 : 1) * boxWidth * 0.13, minX, maxX) / width,
        y: candidate.y / height
      };
      const hand = { x: candidate.x / width, y: candidate.y / height };
      hands.push({
        side,
        shoulder,
        elbow: {
          x: (shoulder.x + hand.x) / 2,
          y: (shoulder.y + hand.y) / 2
        },
        hand,
        confidence: clamp(candidate.extension / (boxWidth * 0.34), 0.2, 0.95)
      });
    }

    return hands.length
      ? { hands, reason: `${hands.length} kemungkinan lengan ditemukan. Periksa dan sesuaikan titik sendinya.` }
      : { hands: [], reason: 'Lengan tidak terdeteksi dengan yakin. Gambar tetap dapat digunakan tanpa gerakan lengan.' };
  }

  async function analyze(blob) {
    const image = await imageFromBlob(blob);
    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, width, height);
    return detectHands(context.getImageData(0, 0, width, height).data, width, height);
  }

  function distanceToSegment(px, py, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared ? clamp(((px - a.x) * dx + (py - a.y) * dy) / lengthSquared, 0, 1) : 0;
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }

  function toBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Rig gambar tidak dapat dibuat.')), 'image/png');
    });
  }

  async function build(blob, hands, widthRatio) {
    const image = await imageFromBlob(blob);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const source = context.getImageData(0, 0, width, height);
    const base = new ImageData(new Uint8ClampedArray(source.data), width, height);
    const armLayers = [];
    const radius = Math.max(3, Math.min(width, height) * widthRatio);

    for (const hand of hands) {
      const points = [hand.shoulder, hand.elbow, hand.hand].map(point => ({
        x: point.x * width,
        y: point.y * height
      }));
      const bounds = {
        left: Math.max(0, Math.floor(Math.min(...points.map(point => point.x)) - radius)),
        right: Math.min(width - 1, Math.ceil(Math.max(...points.map(point => point.x)) + radius)),
        top: Math.max(0, Math.floor(Math.min(...points.map(point => point.y)) - radius)),
        bottom: Math.min(height - 1, Math.ceil(Math.max(...points.map(point => point.y)) + radius))
      };
      const layer = new ImageData(width, height);
      let pixels = 0;

      for (let y = bounds.top; y <= bounds.bottom; y++) {
        for (let x = bounds.left; x <= bounds.right; x++) {
          const offset = (y * width + x) * 4;
          if (source.data[offset + 3] <= 12) continue;
          const outsideShoulder = hand.side === 'left'
            ? x <= points[0].x + radius * 0.3
            : x >= points[0].x - radius * 0.3;
          if (!outsideShoulder) continue;
          const distance = Math.min(
            distanceToSegment(x, y, points[0], points[1]),
            distanceToSegment(x, y, points[1], points[2])
          );
          if (distance > radius) continue;

          layer.data.set(source.data.subarray(offset, offset + 4), offset);
          base.data[offset + 3] = 0;
          pixels++;
        }
      }

      if (pixels < 12) continue;
      const armCanvas = document.createElement('canvas');
      armCanvas.width = width;
      armCanvas.height = height;
      armCanvas.getContext('2d').putImageData(layer, 0, 0);
      armLayers.push({
        blob: await toBlob(armCanvas),
        side: hand.side,
        pivot: hand.shoulder,
        finger: hand.side === 'right' ? 1 : 0,
        sign: hand.side === 'right' ? 1 : -1,
        confidence: hand.confidence
      });
    }

    if (!armLayers.length) {
      return { baseBlob: blob, arms: [], hands, widthRatio };
    }
    context.putImageData(base, 0, 0);
    return { baseBlob: await toBlob(canvas), arms: armLayers, hands, widthRatio };
  }

  window.CustomWayangRig = { analyze, build };
})();
