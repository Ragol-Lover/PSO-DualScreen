const psoAreaNames = [
  'パイオニア2', '森 1', '森 2', '洞窟 1', '洞窟 2', '洞窟 3', '坑道 1', '坑道 2',
  '遺跡 1', '遺跡 2', '遺跡 3', 'ドラゴン', 'デ・ロル・レ', 'ボルオプト', 'ダークファルス', 'ロビー',
  '宇宙船', '神殿', 'パイオニア2 ラボ', 'VR神殿 α', 'VR神殿 β', 'VR宇宙船 α', 'VR宇宙船 β',
  '中央管理区', '密林 北', '密林 東', '高山', '海岸', '海底プラント 上層', '海底プラント 下層',
  'ガル・グリフォン', 'オルガ・フロウ', 'バルバレイ', 'ゴル・ドラゴン', '海岸 夜', '制御塔'
];

const psoMapColors = { player: '#ffd05a', enemy: '#ff454a', 1: '#57afff', 2: '#ff454a', 3: '#5bed90' };
const psoRedBox = new Image();
psoRedBox.src = 'red-box.png';

function readPsoMapOverlay(data, player, floor, area, terrain) {
  const mark = data?.getUint32(0);
  if (!player || !mark || mark !== data.getUint32(0xf80) || data.getUint32(4) !== player ||
      data.getInt32(8) !== floor || data.getInt32(12) !== area || data.getInt32(16) !== terrain) return null;
  const count = data.getUint16(20);
  const landmarkCount = data.getUint16(22);
  if (count > 396 || landmarkCount > 64) return null;
  const points = [];
  function add(offset, kind) {
    const x = data.getFloat32(offset);
    const z = data.getFloat32(offset + 4);
    if (Math.abs(x) < 100000 && Math.abs(z) < 100000) points.push({ x, z, kind });
  }
  for (let index = 0; index < count; index++) add(0x20 + index * 8, 'enemy');
  for (let index = 0; index < landmarkCount; index++) {
    const offset = 0xc80 + index * 12;
    const kind = data.getUint32(offset + 8);
    if (kind >= 1 && kind <= 3) add(offset, kind);
  }
  return points;
}

function projectPsoPosition(position, projection) {
  const [scaleX, scaleZ, originX, originY] = projection;
  return { x: position.x * scaleX + originX, y: position.z * scaleZ + originY };
}

function isOnMap(point, image) {
  return point.x >= 0 && point.x < image.naturalWidth && point.y >= 0 && point.y < image.naturalHeight;
}

function mapAxisOffset(viewSize, imageSize, focus) {
  if (imageSize <= viewSize) return (viewSize - imageSize) / 2;
  return Math.min(0, Math.max(viewSize - imageSize, viewSize / 2 - focus));
}

function drawPsoTrack(context, position, trail, toScreen, color, markers = []) {
  context.beginPath();
  for (const point of trail) {
    const { x, y } = toScreen(point);
    if (point.startsSegment) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.stroke();

  for (const marker of markers) {
    const { x, y } = toScreen(marker);
    if (marker.kind === 'rare') {
      if (psoRedBox.naturalWidth) {
        const width = 23;
        const height = width * psoRedBox.naturalHeight / psoRedBox.naturalWidth;
        context.drawImage(psoRedBox, x - width / 2, y - height / 2, width, height);
      } else {
        context.fillStyle = '#ff454a';
        context.fillRect(x - 5, y - 5, 10, 10);
      }
      continue;
    }
    context.beginPath();
    if (marker.kind === 'enemy') context.arc(x, y, 3.4, 0, 2 * Math.PI);
    else {
      for (let tip = 0; tip < 10; tip++) {
        const angle = tip * Math.PI / 5 - Math.PI / 2;
        const radius = tip % 2 ? 3.2 : 7;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (tip === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
    }
    context.fillStyle = psoMapColors[marker.kind];
    context.fill();
    context.strokeStyle = '#211d26';
    context.lineWidth = 1;
    context.stroke();
  }

  if (!position) return;
  const { x, y } = toScreen(position);
  context.beginPath();
  context.arc(x, y, 5, 0, 2 * Math.PI);
  context.fillStyle = psoMapColors.player;
  context.fill();
  context.strokeStyle = '#211d26';
  context.lineWidth = 2;
  context.stroke();
}

const transparentMapImages = new WeakMap();

function preparePsoMapImage(image) {
  const surface = document.createElement('canvas');
  surface.width = image.naturalWidth;
  surface.height = image.naturalHeight;
  const context = surface.getContext('2d');
  if (!context) return;
  context.drawImage(image, 0, 0);
  try {
    const pixels = context.getImageData(0, 0, surface.width, surface.height);
    const rgba = pixels.data;
    // Fujikko's maps have a pure white field and gray rooms. Keep the original GIFs.
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i] === 255 && rgba[i + 1] === 255 && rgba[i + 2] === 255) rgba[i + 3] = 0;
    }
    context.putImageData(pixels, 0, 0);
    transparentMapImages.set(image, surface);
  } catch {
    // Render the original if this WebView does not allow canvas pixel access.
  }
}

function drawPsoMap(canvas, width, height, position, image, projection, trail, overview, markers) {
  const context = canvas.getContext('2d');
  if (!context || width < 1 || height < 1) return;
  const density = Math.min(2, window.devicePixelRatio || 1);
  const pixelWidth = Math.round(width * density);
  const pixelHeight = Math.round(height * density);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
  if (!position) return;

  if (!image) {
    let center = position;
    let scale = Math.min(width / 760, height / 760);
    if (overview && markers?.length) {
      const points = [position, ...trail, ...markers];
      const minX = Math.min(...points.map(point => point.x));
      const maxX = Math.max(...points.map(point => point.x));
      const minZ = Math.min(...points.map(point => point.z));
      const maxZ = Math.max(...points.map(point => point.z));
      center = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
      scale = Math.min(width / Math.max(200, maxX - minX + 100), height / Math.max(200, maxZ - minZ + 100));
    }
    const toScreen = point => ({
      x: (point.x - center.x) * scale + width / 2,
      y: (point.z - center.z) * scale + height / 2
    });
    drawPsoTrack(context, position, trail, toScreen, '#9bdaca', markers);
    return;
  }

  const pixel = projectPsoPosition(position, projection);
  const markerOnMap = isOnMap(pixel, image);
  const fit = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const scale = overview || !markerOnMap ? fit : fit * 2.4;
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  const left = mapAxisOffset(width, imageWidth, pixel.x * scale);
  const top = mapAxisOffset(height, imageHeight, pixel.y * scale);
  const toScreen = point => {
    const projected = projectPsoPosition(point, projection);
    return { x: left + projected.x * scale, y: top + projected.y * scale };
  };

  context.save();
  context.beginPath();
  context.rect(left, top, imageWidth, imageHeight);
  context.clip();
  context.drawImage(transparentMapImages.get(image) || image, left, top, imageWidth, imageHeight);
  drawPsoTrack(context, markerOnMap ? position : null, trail, toScreen, '#086d68', markers);
  context.restore();
}

function createPsoMap({ canvas, areaLabel, coordinates, message, legend, modeButton, readView }) {
  const trail = [];
  let previousArea;
  let position = null;
  let markers = null;
  let entry;
  let image = null;
  let pendingImage = null;
  let overview = true;
  let drawPending = false;
  const rareLegend = document.getElementById('map-rare-legend');

  function redraw() {
    if (drawPending) return;
    drawPending = true;
    requestAnimationFrame(() => {
      drawPending = false;
      const { width, height } = canvas.getBoundingClientRect();
      drawPsoMap(canvas, width, height, position, image, entry?.projection, trail, overview, markers || []);
    });
  }

  function updateMessage() {
    if (!position) message.textContent = '現在地のデータを待っています';
    else if (!entry) message.textContent = '白地図なし · ゲーム内の座標を表示中';
    else if (!image) message.textContent = pendingImage ? '白地図を読み込み中' : '白地図を読み込めません';
    else if (!isOnMap(projectPsoPosition(position, entry.projection), image)) {
      message.textContent = '白地図の範囲外 · 地図提供 Fujikko';
    } else message.textContent = '地図提供 Fujikko';
    legend.hidden = !position || !markers;
    rareLegend.hidden = !markers?.some(marker => marker.kind === 'rare');
    modeButton.disabled = !position || (!image && !markers?.length);
  }

  function selectImage(nextEntry) {
    if (entry === nextEntry) return;
    entry = nextEntry;
    image = null;
    pendingImage = null;
    if (!entry) return;

    const requested = new Image();
    pendingImage = requested;
    requested.onload = () => {
      if (pendingImage !== requested) return;
      pendingImage = null;
      image = requested;
      preparePsoMapImage(image);
      updateMessage();
      redraw();
    };
    requested.onerror = () => {
      if (pendingImage !== requested) return;
      pendingImage = null;
      updateMessage();
    };
    requested.src = `maps/${entry.file}`;
  }

  modeButton.addEventListener('click', () => {
    overview = !overview;
    modeButton.setAttribute('aria-pressed', String(overview));
    redraw();
  });
  new ResizeObserver(redraw).observe(canvas);

  psoRedBox.addEventListener('load', redraw);

  function update(values, player, character, rarePoints = []) {
    const pose = readView(values?.player_position, 12);
    const floor = readView(values?.floor_state, 12);
    const x = pose?.getFloat32(0);
    const z = pose?.getFloat32(8);
    const floorIndex = floor?.getInt32(0);
    const area = floor?.getInt32(4);
    const terrain = floor?.getInt32(8);
    if (!psoAreaNames[area] || floorIndex < 0 || floorIndex >= 18 ||
        !Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) >= 100000 || Math.abs(z) >= 100000) {
      position = null;
      markers = null;
      previousArea = undefined;
      trail.length = 0;
      areaLabel.textContent = '現在地';
      coordinates.textContent = '';
      updateMessage();
      redraw();
      return;
    }

    const mapKey = `${area}:${terrain}`;
    const areaKey = `${character || player}:${floorIndex}:${mapKey}`;
    if (areaKey !== previousArea) {
      trail.length = 0;
      previousArea = areaKey;
    }
    const previous = trail[trail.length - 1];
    const distance = previous ? Math.hypot(x - previous.x, z - previous.z) : Infinity;
    if (distance >= 3) {
      trail.push({ x, z, startsSegment: distance > 220 });
      if (trail.length > 480) trail.shift();
    }

    position = { x, z };
    markers = readPsoMapOverlay(readView(values?.map_snapshot, 0xf84), player, floorIndex, area, terrain);
    if (rarePoints.length) markers = [...(markers || []), ...rarePoints];
    selectImage(psoMapAtlas[mapKey]);
    areaLabel.textContent = psoAreaNames[area];
    coordinates.textContent = `X ${Math.round(x)} · Z ${Math.round(z)}`;
    updateMessage();
    redraw();
  }

  return { update };
}
