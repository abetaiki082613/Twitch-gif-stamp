const imageInput = document.querySelector("#imageInput");
const promptInput = document.querySelector("#promptInput");
const sizeInput = document.querySelector("#sizeInput");
const speedInput = document.querySelector("#speedInput");
const generateButton = document.querySelector("#generateButton");
const clearButton = document.querySelector("#clearButton");
const previewCanvas = document.querySelector("#previewCanvas");
const emptyState = document.querySelector("#emptyState");
const statusText = document.querySelector("#statusText");
const gifPreview = document.querySelector("#gifPreview");
const downloadLink = document.querySelector("#downloadLink");
const patternButtons = Array.from(document.querySelectorAll(".pattern"));

const previewCtx = previewCanvas.getContext("2d");
let sourceImage = null;
let selectedPattern = "bounce";
let animationHandle = 0;
let generatedUrl = "";

const FRAME_COUNT = 18;

imageInput.addEventListener("change", async () => {
  const file = imageInput.files?.[0];
  if (!file) return;

  const imageUrl = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(imageUrl);
    sourceImage = image;
    emptyState.classList.add("hidden");
    statusText.textContent = "プレビュー中";
    startPreview();
  };
  image.onerror = () => {
    statusText.textContent = "画像を読み込めませんでした";
    URL.revokeObjectURL(imageUrl);
  };
  image.src = imageUrl;
});

patternButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedPattern = button.dataset.pattern;
    patternButtons.forEach((item) => {
      const isActive = item === button;
      item.classList.toggle("active", isActive);
      item.setAttribute("aria-pressed", String(isActive));
    });
    startPreview();
  });
});

generateButton.addEventListener("click", async () => {
  if (!sourceImage) {
    statusText.textContent = "先に画像をアップロードしてください";
    return;
  }

  statusText.textContent = "GIF生成中...";
  generateButton.disabled = true;

  await waitFrame();
  const size = Number(sizeInput.value);
  const delay = Number(speedInput.value);
  const frames = buildFrames(size);
  const gifBytes = encodeGif(frames, size, size, delay);
  const blob = new Blob([gifBytes], { type: "image/gif" });

  if (generatedUrl) URL.revokeObjectURL(generatedUrl);
  generatedUrl = URL.createObjectURL(blob);
  gifPreview.src = generatedUrl;
  gifPreview.classList.add("ready");
  downloadLink.href = generatedUrl;
  downloadLink.classList.remove("disabled");
  downloadLink.removeAttribute("aria-disabled");
  statusText.textContent = `${size} x ${size} / ${Math.round(blob.size / 1024)}KB`;
  generateButton.disabled = false;
});

clearButton.addEventListener("click", () => {
  sourceImage = null;
  imageInput.value = "";
  promptInput.value = "";
  previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
  emptyState.classList.remove("hidden");
  gifPreview.removeAttribute("src");
  gifPreview.classList.remove("ready");
  downloadLink.href = "#";
  downloadLink.classList.add("disabled");
  downloadLink.setAttribute("aria-disabled", "true");
  statusText.textContent = "待機中";
  if (generatedUrl) URL.revokeObjectURL(generatedUrl);
  generatedUrl = "";
  cancelAnimationFrame(animationHandle);
});

function startPreview() {
  cancelAnimationFrame(animationHandle);
  if (!sourceImage) return;

  const render = (time) => {
    const t = (time % 1200) / 1200;
    drawFrame(previewCtx, previewCanvas.width, previewCanvas.height, t);
    animationHandle = requestAnimationFrame(render);
  };

  animationHandle = requestAnimationFrame(render);
}

function buildFrames(size) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  canvas.width = size;
  canvas.height = size;

  return Array.from({ length: FRAME_COUNT }, (_, index) => {
    const t = index / FRAME_COUNT;
    drawFrame(context, size, size, t);
    return context.getImageData(0, 0, size, size).data;
  });
}

function drawFrame(context, width, height, t) {
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);

  if (!sourceImage) return;

  const motion = resolveMotion(t);
  const fit = containRect(sourceImage.width, sourceImage.height, width * 0.76, height * 0.76);

  context.save();
  context.translate(width / 2 + motion.x * width, height / 2 + motion.y * height);
  context.rotate(motion.rotate);
  context.scale(motion.scaleX, motion.scaleY);
  context.drawImage(sourceImage, -fit.width / 2, -fit.height / 2, fit.width, fit.height);
  context.restore();
}

function resolveMotion(t) {
  const prompt = promptInput.value.trim().toLowerCase();
  const fromPrompt = parsePrompt(prompt);
  const pattern = fromPrompt || selectedPattern;
  const wave = Math.sin(t * Math.PI * 2);
  const bounce = Math.abs(Math.sin(t * Math.PI * 2));

  switch (pattern) {
    case "shake":
      return { x: Math.sin(t * Math.PI * 10) * 0.045, y: 0, rotate: wave * 0.08, scaleX: 1, scaleY: 1 };
    case "spin":
      return { x: 0, y: 0, rotate: t * Math.PI * 2, scaleX: 1, scaleY: 1 };
    case "pulse":
      return { x: 0, y: 0, rotate: 0, scaleX: 1 + bounce * 0.18, scaleY: 1 + bounce * 0.18 };
    case "wave":
      return { x: wave * 0.035, y: Math.cos(t * Math.PI * 2) * 0.018, rotate: wave * 0.18, scaleX: 1, scaleY: 1 };
    case "pop":
      return { x: 0, y: -bounce * 0.04, rotate: 0, scaleX: 0.88 + bounce * 0.24, scaleY: 0.88 + bounce * 0.24 };
    case "bounce":
    default:
      return { x: 0, y: -bounce * 0.11, rotate: wave * 0.04, scaleX: 1 + bounce * 0.04, scaleY: 1 - bounce * 0.04 };
  }
}

function parsePrompt(prompt) {
  if (!prompt) return "";
  if (/(回転|spin|ぐる|rotate)/i.test(prompt)) return "spin";
  if (/(震|揺れ|ぷる|shake|shake)/i.test(prompt)) return "shake";
  if (/(拡大|縮小|ぽよ|pulse|大きく)/i.test(prompt)) return "pulse";
  if (/(ゆら|wave|左右|ふわ)/i.test(prompt)) return "wave";
  if (/(飛び出|pop|ポップ|弾け)/i.test(prompt)) return "pop";
  if (/(跳|bounce|バウンド|上下)/i.test(prompt)) return "bounce";
  return "";
}

function containRect(imageWidth, imageHeight, maxWidth, maxHeight) {
  const ratio = Math.min(maxWidth / imageWidth, maxHeight / imageHeight);
  return {
    width: imageWidth * ratio,
    height: imageHeight * ratio,
  };
}

function waitFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function encodeGif(frames, width, height, delayMs) {
  const bytes = [];
  writeString(bytes, "GIF89a");
  writeShort(bytes, width);
  writeShort(bytes, height);
  bytes.push(0x00, 0x00, 0x00);

  writeBytes(bytes, [0x21, 0xff, 0x0b]);
  writeString(bytes, "NETSCAPE2.0");
  writeBytes(bytes, [0x03, 0x01, 0x00, 0x00, 0x00]);

  const delayCs = Math.max(2, Math.round(delayMs / 10));

  frames.forEach((rgba) => {
    const indexed = quantizeToWebPalette(rgba);
    writeBytes(bytes, [0x21, 0xf9, 0x04, 0x08]);
    writeShort(bytes, delayCs);
    writeBytes(bytes, [0x00, 0x00]);
    bytes.push(0x2c);
    writeShort(bytes, 0);
    writeShort(bytes, 0);
    writeShort(bytes, width);
    writeShort(bytes, height);
    bytes.push(0x87);
    writeBytes(bytes, webPalette());
    bytes.push(0x08);
    writeSubBlocks(bytes, lzwEncode(indexed, 8));
  });

  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

function quantizeToWebPalette(rgba) {
  const indexed = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 1) {
    const r = Math.round(rgba[i] / 51);
    const g = Math.round(rgba[i + 1] / 51);
    const b = Math.round(rgba[i + 2] / 51);
    indexed[j] = r * 36 + g * 6 + b;
  }
  return indexed;
}

let cachedPalette = null;
function webPalette() {
  if (cachedPalette) return cachedPalette;
  const palette = [];
  for (let r = 0; r < 6; r += 1) {
    for (let g = 0; g < 6; g += 1) {
      for (let b = 0; b < 6; b += 1) {
        palette.push(r * 51, g * 51, b * 51);
      }
    }
  }
  while (palette.length < 256 * 3) {
    const value = Math.min(255, Math.round((palette.length / 3 - 216) * 6.5));
    palette.push(value, value, value);
  }
  cachedPalette = palette;
  return cachedPalette;
}

function lzwEncode(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const output = [];
  let bitBuffer = 0;
  let bitCount = 0;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let dictionary = new Map();

  const writeCode = (code) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      output.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  const reset = () => {
    dictionary = new Map();
    codeSize = minCodeSize + 1;
    nextCode = endCode + 1;
  };

  const codeFor = (sequence) => {
    if (!sequence.includes(",")) return Number(sequence);
    return dictionary.get(sequence);
  };

  reset();
  writeCode(clearCode);
  let prefix = String(indices[0]);

  for (let i = 1; i < indices.length; i += 1) {
    const key = String(indices[i]);
    const combo = `${prefix},${key}`;
    if (dictionary.has(combo)) {
      prefix = combo;
      continue;
    }

    writeCode(codeFor(prefix));
    if (nextCode < 4096) {
      dictionary.set(combo, nextCode);
      nextCode += 1;
      if (nextCode === 1 << codeSize && codeSize < 12) codeSize += 1;
    } else {
      writeCode(clearCode);
      reset();
    }
    prefix = key;
  }

  writeCode(codeFor(prefix));
  writeCode(endCode);

  if (bitCount > 0) output.push(bitBuffer & 0xff);
  return output;
}

function writeSubBlocks(target, data) {
  for (let i = 0; i < data.length; i += 255) {
    const block = data.slice(i, i + 255);
    target.push(block.length, ...block);
  }
  target.push(0);
}

function writeString(target, text) {
  for (let i = 0; i < text.length; i += 1) {
    target.push(text.charCodeAt(i));
  }
}

function writeShort(target, value) {
  target.push(value & 0xff, (value >> 8) & 0xff);
}

function writeBytes(target, values) {
  target.push(...values);
}
