const gauges = Object.fromEntries(['hp', 'tp'].map(id => [id, {
  current: document.getElementById(`current-${id}`),
  maximum: document.getElementById(`max-${id}`),
  bar: document.getElementById(`${id}-bar`)
}]));
const statElements = document.querySelectorAll('[data-stat]');
const numberFormat = new Intl.NumberFormat('ja-JP');
const statusMessage = document.getElementById('status');
const diagnostic = document.getElementById('diagnostic');
const expectedGameHash = 'ef763f4d6bd496e803d11b357a7b74e0';
const expectedDiscHeader = '47504F4A38500005';
const expectedSlotLookup = '3C8080515460103A3864F1107C63002E';
const vitalsBase = 0x2B8;
const locationMap = createPsoMap({
  canvas: document.getElementById('map-canvas'),
  areaLabel: document.getElementById('map-area'),
  coordinates: document.getElementById('map-coordinates'),
  message: document.getElementById('map-message'),
  legend: document.getElementById('map-legend'),
  modeButton: document.getElementById('map-overview'),
  readView
});
const viewButtons = document.querySelectorAll('.view-switch button[data-mode]');
const main = document.querySelector('main');
const controls = createPsoPalette(readView);
const utility = createPsoUtility(readView, () => chooseMode('utility'));
const expandStatus = document.getElementById('expand-status');
const modeStorageKey = 'pso-hp.display-mode';
function showDisplay(mode) {
  main.dataset.mode = mode;
  document.getElementById('map-panel').hidden = mode === 'status' || mode === 'utility';
  document.getElementById('stats-panel').hidden = !['both', 'status'].includes(mode);
  document.getElementById('equip-panel').hidden = mode !== 'equip';
  document.getElementById('utility-panel').hidden = mode !== 'utility';
  expandStatus.textContent = mode === 'status' ? 'マップを表示' : 'ステータスのみ';
  for (const button of viewButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode || (mode === 'status' && button.dataset.mode === 'both')));
  }
}

try {
  const savedMode = localStorage.getItem(modeStorageKey);
  showDisplay(['map', 'status', 'both', 'equip', 'utility'].includes(savedMode) ? savedMode : 'equip');
} catch {
  // The WebView can disable storage. Mode selection still works for this session.
  showDisplay('equip');
}

function chooseMode(mode) {
  showDisplay(mode);
  try { localStorage.setItem(modeStorageKey, mode); } catch { /* Session only. */ }
}

for (const button of viewButtons) {
  button.addEventListener('click', () => chooseMode(button.dataset.mode));
}
expandStatus.addEventListener('click', () => chooseMode(main.dataset.mode === 'status' ? 'both' : 'status'));

function renderGauge(gauge, current, maximum) {
  gauge.current.textContent = current ?? '—';
  gauge.maximum.textContent = maximum ?? '—';
  gauge.bar.max = maximum || 1;
  gauge.bar.value = current ?? 0;
}

function renderStats(stats = {}) {
  for (const cell of statElements) {
    const value = stats[cell.dataset.stat];
    cell.textContent = Number.isInteger(value) ? numberFormat.format(value) : '—';
  }
}

function showWaiting(message, details = '') {
  controls.update();
  utility.update();
  locationMap.update();
  renderGauge(gauges.hp);
  renderGauge(gauges.tp);
  renderStats();
  if (statusMessage.textContent !== message) statusMessage.textContent = message;
  statusMessage.hidden = false;
  if (diagnostic.textContent !== details) diagnostic.textContent = details;
  diagnostic.hidden = !details;
}

function readBytes(value, size) {
  if (typeof value !== 'string') return null;
  try {
    const binary = atob(value);
    return binary.length === size ? Uint8Array.from(binary, byte => byte.charCodeAt(0)) : null;
  } catch {
    return null;
  }
}

function toHex(value, width) {
  return value.toString(16).toUpperCase().padStart(width, '0');
}

function readView(value, size) {
  const bytes = readBytes(value, size);
  return bytes ? new DataView(bytes.buffer) : null;
}

function probeHex(value, size) {
  const bytes = readBytes(value, size);
  return bytes ? Array.from(bytes, byte => toHex(byte, 2)).join('') : '—';
}

function showMemoryStatus(values, slots, message) {
  const header = probeHex(values?.disc_header, 8);
  const lookup = probeHex(values?.slot_lookup_code, 16);
  const slotValues = slots
    ? Array.from({ length: 12 }, (_, index) => slots.getUint32(index * 4))
    : [];
  const populated = slotValues.flatMap((value, index) =>
    index === 0 || value !== 0 ? [`${index}=0x${toHex(value, 8)}`] : []);
  const details = `DISC ${header}\nDOL ${lookup}\nSLOTS ${populated.join(' ') || '—'}`;

  if (header !== '—' && header !== expectedDiscHeader) {
    showWaiting('ゲームRAMのディスク情報が一致しません', details);
  } else if (lookup !== '—' && lookup !== expectedSlotLookup) {
    showWaiting('PSO本体のプレイヤー検索コードが一致しません', details);
  } else {
    showWaiting(message, details);
  }
}

window.updateData = function (base64Data) {
  let data;
  try {
    data = JSON.parse(atob(base64Data));
  } catch {
    showWaiting('EmuLnkのデータを読み取れません');
    return;
  }

  if (!data?.isConnected) {
    showWaiting('PSOのメモリに接続できていません');
    return;
  }

  const gameHash = typeof data.gameHash === 'string' ? data.gameHash.toLowerCase() : '';
  if (gameHash !== expectedGameHash) {
    showWaiting(`ISOを照合できません（${gameHash || 'ハッシュ未取得'}）`);
    return;
  }

  const values = data.values;
  const slots = readView(values?.player_slots, 48);
  const phase = readView(values?.main_phase, 4);
  const viewCount = readView(values?.view_count, 4);
  if (!slots || !phase || !viewCount) {
    showMemoryStatus(values, slots, 'ゲームモードを取得できません。プロファイルを確認してください');
    return;
  }

  const trustedDisc = probeHex(values.disc_header, 8) === expectedDiscHeader
    && probeHex(values.slot_lookup_code, 16) === expectedSlotLookup;
  if (!trustedDisc) {
    showMemoryStatus(values, slots, 'ディスクと実行コードの照合を待っています');
    return;
  }

  // Offline quests also allocate regular player slots to AI companions.
  const singlePlayer = phase.getUint32(0) === 0x0e && viewCount.getUint32(0) === 1;
  const player = singlePlayer ? slots.getUint32(0) : 0;
  const character = controls.update(values.palette_snapshot, player, singlePlayer);
  const snapshot = utility.update(values, player, character);
  locationMap.update(values, player, character, snapshot?.rarePoints);

  const vitals = readView(values.player_vitals, 0x78);
  const actorStat = offset => vitals?.getInt16(offset - vitalsBase);
  const hp = actorStat(0x32C);
  const maxHp = actorStat(0x2B8);
  if (!vitals || maxHp <= 0 || hp < 0 || hp > maxHp) {
    renderGauge(gauges.hp);
    renderGauge(gauges.tp);
    renderStats();
    statusMessage.textContent = slots.getUint32(0) ? 'HPを取得できません' : 'プレイヤー1の読み取りを待っています';
    statusMessage.hidden = false;
    diagnostic.hidden = true;
    return;
  }

  const tp = actorStat(0x32E);
  const maxTp = actorStat(0x2BA);
  const validTp = tp >= 0 && tp <= maxTp;
  const stats = readView(values.player_stats, 0x24);
  const attack = readView(values.attack_atp_min, 2);
  const level = stats ? stats.getInt32(0x18) + 1 : undefined;

  renderGauge(gauges.hp, hp, maxHp);
  if (validTp) renderGauge(gauges.tp, tp, maxTp);
  else renderGauge(gauges.tp);
  renderStats({
    level,
    exp: stats?.getInt32(0x1C),
    meseta: stats?.getInt32(0x20),
    atp: attack ? actorStat(0x2C8) + actorStat(0x2CA) + attack.getInt16(0) : undefined,
    dfp: actorStat(0x2CE),
    mst: stats?.getInt16(0x02),
    ata: actorStat(0x2D0),
    evp: actorStat(0x2CC),
    lck: stats?.getInt16(0x0C),
    efr: actorStat(0x2F2),
    eic: actorStat(0x2F6),
    eth: actorStat(0x2F4),
    edk: actorStat(0x2F8),
    elt: actorStat(0x2FA)
  });
  const complete = validTp && stats && attack;
  const partialMessage = '一部のステータスを読み取れません';
  if (!complete && statusMessage.textContent !== partialMessage) {
    statusMessage.textContent = partialMessage;
  }
  statusMessage.hidden = Boolean(complete);
  diagnostic.hidden = true;
};
