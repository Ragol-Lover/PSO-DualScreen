const psoSectionIds = ['VIRIDIA', 'GREENILL', 'SKYLY', 'BLUEFULL', 'PURPLENUM',
  'PINKAL', 'REDRIA', 'ORAN', 'YELLOWBOZE', 'WHITILL'];
const psoDifficulties = ['NORMAL', 'HARD', 'VERY HARD', 'ULTIMATE'];
const psoDropAreas = [['森', '洞窟', '坑道', '遺跡'], ['神殿', '宇宙船', '中央管理区', 'プラント', '制御塔']];
const psoDropZoneByArea = [-1, 0, 0, 1, 1, 1, 2, 2, 3, 3, 3, 0, 1, 2, 3, -1, -1, -1,
  -1, 0, 0, 1, 1, 2, 2, 2, 2, 2, 3, 3, 2, 3, 0, 1, 2, 4];
const psoHuntStorage = 'pso-jp05.hunt.v1.';

function readPsoUtility(readView, values, player) {
  if (!player) return null;
  const data = readView(values?.utility_snapshot, 0x3a8);
  const mark = data?.getUint32(0);
  const variant = data?.getUint32(0x3a4);
  const epoch = data?.getUint32(8);
  if (!mark || !epoch || (variant !== 1 && variant !== 2) || mark !== data.getUint32(0x3a0) ||
      data.getUint32(4) !== player) return null;
  const episode = data.getUint8(13);
  const difficulty = data.getUint8(14);
  const section = data.getUint8(15);
  if (episode > 1 || difficulty > 3 || section > 9) return null;
  const floor = readView(values.floor_state, 12);
  const sameFloor = Boolean(floor && floor.getInt32(0) === data.getInt32(16) &&
    floor.getInt32(4) === data.getInt32(40) && floor.getInt32(8) === data.getInt32(44));
  const rareCount = data.getUint32(36);
  const rarePoints = [];
  if (sameFloor && rareCount <= 50) {
    for (let i = 0; i < rareCount; i++) {
      const offset = 0x200 + i * 8;
      const x = data.getFloat32(offset);
      const z = data.getFloat32(offset + 4);
      if (Math.abs(x) < 100000 && Math.abs(z) < 100000) rarePoints.push({ x, z, kind: 'rare' });
    }
  }
  const materials = Array.from({ length: 5 }, (_, i) => data.getUint8(24 + i));
  materials.push(...[30, 32].map(offset => {
    const points = data.getInt16(offset);
    return points >= 0 && points % 2 === 0 ? points / 2 : null;
  }));
  return {
    mark, variant, epoch, episode, difficulty, section, rarePoints, materials,
    classId: data.getUint8(34),
    inventory: data.getUint32(20),
    zone: sameFloor ? psoDropZoneByArea[floor.getInt32(4)] ?? -1 : -1,
    count(rt) { return data.getUint32(0x40 + rt * 4); }
  };
}

function samePsoHuntConditions(target, live) {
  return live?.variant === target.variant && live.episode === target.episode &&
    live.difficulty === target.difficulty && live.section === target.section;
}

function updatePsoHunt(target, live) {
  if (!target || !samePsoHuntConditions(target, live)) return target;
  const count = live.count(target.rt);
  if (target.epoch === live.epoch && count <= target.baseline) return target;
  const gained = target.epoch === live.epoch ? count - target.baseline : count;
  return { ...target, epoch: live.epoch, baseline: count, total: target.total + gained };
}

function createPsoUtility(readView, openPanel) {
  const element = id => document.getElementById(id);
  const panel = element('utility-panel');
  const huntBadge = element('hunt-map-status');
  const search = element('drop-search');
  const local = element('drop-local');
  const filters = element('drop-filter-buttons');
  const list = element('drop-rows');
  const number = new Intl.NumberFormat('ja-JP');
  const ratio = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 1 });
  const classesWithoutTechniques = [2, 4, 5, 9];
  const humanClasses = [0, 3, 6, 10, 11];
  const conditionButtons = {};
  const materialCells = document.querySelectorAll('#mat-counts dd');
  let live = null;
  let variant = 1;
  let currentCharacter = null;
  let target = null;
  let browsing = null;
  let listKey = '';
  let shownRows = [];

  const write = (node, value) => { if (node.textContent !== value) node.textContent = value; };

  function persist() {
    if (!currentCharacter) return;
    try {
      const key = psoHuntStorage + currentCharacter;
      if (target) localStorage.setItem(key, JSON.stringify(target));
      else localStorage.removeItem(key);
    } catch { /* The current session can still track kills. */ }
  }

  function loadTarget(character) {
    try {
      const state = JSON.parse(localStorage.getItem(psoHuntStorage + character));
      if (state && Number.isInteger(state.rt) && state.rt >= 1 && state.rt < 88 &&
          Number.isSafeInteger(state.total) && state.total >= 0 &&
          Number.isInteger(state.baseline) && state.baseline >= 0 && typeof state.item === 'string' &&
          typeof state.enemy === 'string') return state;
    } catch { /* A missing or unreadable entry has no hunt. */ }
    return null;
  }

  const condition = () => browsing || live || { episode: 0, difficulty: 0, section: 0 };

  function renderDrops() {
    if (panel.hidden) return;
    const { episode, difficulty, section } = condition();
    const zone = !browsing && !local.disabled && local.checked ? live?.zone ?? -1 : -1;
    const query = search.value.trim().normalize('NFKC').toLowerCase();
    const key = JSON.stringify([variant, episode, difficulty, section, zone, query,
      target?.variant, target?.episode, target?.difficulty, target?.section, target?.rt, target?.item,
      Boolean(live && currentCharacter)]);
    if (key === listKey) return;
    listKey = key;
    write(element('drop-source'), variant === 2 ? '改造済み版' : 'クリーン版');
    write(element('drop-conditions'), `EP ${episode + 1} · ${psoDifficulties[difficulty]} · ${psoSectionIds[section]}`);
    const selected = { episode, difficulty, section };
    for (const [field, buttons] of Object.entries(conditionButtons)) {
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', String(selected[field] === index)));
    }
    const table = window.psoDropCatalog?.[variant]?.[`${episode}.${difficulty}.${section}`] || [];
    shownRows = table.filter(([area, enemy, rt, item, rate]) => (zone === -1 || area === zone) &&
      rate > 0 && (!query || `${item} ${enemy} ${psoDropAreas[episode][area]}`.normalize('NFKC').toLowerCase().includes(query)));
    write(element('drop-hint'), shownRows.length ? `${shownRows.length}件` : '条件に一致するドロップはありません');
    const fragment = document.createDocumentFragment();
    shownRows.forEach(([area, enemy, rt, item, rate], index) => {
      const row = document.createElement(rt < 0 ? 'div' : 'button');
      row.className = 'drop-row';
      if (rt >= 0) {
        row.type = 'button';
        row.dataset.index = String(index);
        row.disabled = !live || !currentCharacter;
        const selected = target && samePsoHuntConditions(target, { variant, episode, difficulty, section }) &&
          target.rt === rt && target.item === item;
        row.setAttribute('aria-pressed', String(Boolean(selected)));
      }
      const name = document.createElement('strong');
      name.textContent = item;
      const source = document.createElement('span');
      source.textContent = `${psoDropAreas[episode][area]} · ${enemy}`;
      const chance = document.createElement('span');
      chance.className = 'drop-rate';
      chance.textContent = `1 / ${ratio.format(100 / rate)}`;
      chance.title = `${rate}%`;
      row.append(name, source, chance);
      fragment.append(row);
    });
    list.replaceChildren(fragment);
  }

  function renderHunt() {
    const label = target ? `${target.enemy} ${number.format(target.total)}体` : '';
    huntBadge.hidden = !target;
    write(huntBadge, label);
    if (target) huntBadge.setAttribute('aria-label', `${target.item}を狙う · ${label}`);
    const matching = target && samePsoHuntConditions(target, live);
    write(element('utility-hunt'), target
      ? `${target.item} · ${label}${matching ? '' : '（対象の条件を待っています）'}`
      : live && currentCharacter
        ? 'ドロップ表のアイテムをタップして討伐対象を設定'
        : 'オフライン接続後に討伐対象を設定できます');
    element('hunt-reset').hidden = element('hunt-clear').hidden = !target;
  }

  function renderCharacter() {
    const materials = live?.materials;
    const classId = live?.classId;
    const limit = humanClasses.includes(classId) ? 250 : 150;
    const used = materials?.slice(0, 5).reduce((a, b) => a + b, 0);
    write(element('mat-summary'), materials && classId <= 11
      ? `共通枠 ${used} / ${limit} · 残り ${Math.max(0, limit - used)}` : '使用数を取得待ち');
    materialCells.forEach((cell, i) => {
      const value = materials?.[i];
      write(cell, value == null ? '—' : i === 6 && classesWithoutTechniques.includes(classId) && value === 0
        ? '対象外' : i >= 5 ? `${value} / 125` : String(value));
    });
    write(element('utility-space'), live?.inventory <= 30 ? `${30 - live.inventory} / 30` : '—');
    write(element('utility-rares'), live ? String(live.rarePoints.length) : '—');
  }

  function refresh() {
    local.disabled = Boolean(browsing) || !(live?.zone >= 0);
    renderDrops();
    renderHunt();
    renderCharacter();
  }

  function update(values, player, character) {
    live = readPsoUtility(readView, values, player);
    if (live) variant = live.variant;
    const nextCharacter = character && `${variant}.${character}`;
    if (nextCharacter !== currentCharacter) {
      currentCharacter = nextCharacter;
      target = currentCharacter ? loadTarget(currentCharacter) : null;
    }
    const counted = updatePsoHunt(target, live);
    if (counted !== target) {
      target = counted;
      persist();
    }
    refresh();
    return live;
  }

  for (const [field, title, options] of [
    ['episode', 'Episode', ['EP 1', 'EP 2']], ['difficulty', '難易度', psoDifficulties],
    ['section', 'セクションID', psoSectionIds]
  ]) {
    const group = document.createElement('div');
    group.className = 'drop-filter-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', title);
    conditionButtons[field] = options.map((label, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        const { episode, difficulty, section } = condition();
        browsing = { episode, difficulty, section, [field]: index };
        refresh();
      });
      group.append(button);
      return button;
    });
    filters.append(group);
  }
  const useCurrent = document.createElement('button');
  useCurrent.type = 'button';
  useCurrent.textContent = '現在の条件に合わせる';
  useCurrent.addEventListener('click', () => {
    browsing = null;
    element('drop-filters').open = false;
    refresh();
  });
  filters.append(useCurrent);

  search.addEventListener('input', renderDrops);
  local.addEventListener('change', renderDrops);
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-index]');
    if (!button || !live || !currentCharacter) return;
    const [, enemy, rt, item] = shownRows[Number(button.dataset.index)];
    const { episode, difficulty, section } = condition();
    const selection = { item, enemy, rt, variant, episode, difficulty, section };
    if (target && target.item === item && target.rt === rt && samePsoHuntConditions(target, selection)) return;
    const matching = samePsoHuntConditions(selection, live);
    target = { ...selection, total: 0, baseline: matching ? live.count(rt) : 0, epoch: matching ? live.epoch : 0 };
    persist();
    refresh();
  });
  huntBadge.addEventListener('click', openPanel);
  element('hunt-reset').addEventListener('click', () => {
    if (!target) return;
    const matching = samePsoHuntConditions(target, live);
    target = { ...target, total: 0, baseline: matching ? live.count(target.rt) : 0, epoch: matching ? live.epoch : 0 };
    persist();
    refresh();
  });
  element('hunt-clear').addEventListener('click', () => {
    target = null;
    persist();
    refresh();
  });
  new MutationObserver(renderDrops).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  return { update };
}
