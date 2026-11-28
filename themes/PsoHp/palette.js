'use strict';

function createPsoPalette(readView) {
  const storageKey = 'pso-jp05.palette.v1';
  const snapshotSize = 0x9a4;
  const commandAddress = 0x805f5f00;
  const freshnessLimit = 320;
  const tapLimitMs = 550;
  const longPressMs = 3000;
  const decoder = new TextDecoder('shift_jis');
  const keyName = index => String((index + 1) % 10);
  const slots = document.getElementById('palette');
  const weaponList = document.getElementById('weapon-favorites');
  const inventoryStatus = document.getElementById('inventory-status');
  const feedback = document.getElementById('action-feedback');
  const editor = document.getElementById('palette-editor');
  const editorList = document.getElementById('editor-list');
  const slotPicker = document.getElementById('slot-picker');
  const slotPickerButton = document.getElementById('editor-slot');
  const slotPickerList = document.getElementById('editor-slot-list');
  const editorHint = document.getElementById('editor-hint');
  const editorFeedback = document.getElementById('editor-feedback');
  const clearSlot = document.getElementById('clear-slot');
  const tabs = [...document.querySelectorAll('#editor-tabs button')];
  let selectedTab = 'weapon';
  let editorIndex = 0;
  let slotPress = null;
  let snapshot = null;
  let patchSeen = false;
  let receivedAt = 0;
  let pending = null;
  let sequence = 0;
  let nextSendAt = 0;
  let feedbackTimer;
  let renderedFavorites;
  let renderedEditor;

  const isEntry = entry => entry && typeof entry.name === 'string' && typeof entry.key === 'string'
    && isPsoPaletteAction(entry);
  let stored;
  try { stored = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Session only. */ }
  const favorites = Array.isArray(stored?.favorites)
    ? stored.favorites.filter(entry => isEntry(entry) && entry.kind === 'weapon') : [];
  const palette = Array.from({ length: 10 }, (_, index) => {
    const entry = stored?.palette?.[index];
    return isEntry(entry) ? entry : null;
  });

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({ favorites, palette })); }
    catch { notify('この端末では登録をセッション内に保持します'); }
  }

  function notify(message) {
    window.clearTimeout(feedbackTimer);
    const target = editor.open ? editorFeedback : feedback;
    feedback.hidden = true;
    editorFeedback.hidden = true;
    target.textContent = message;
    target.hidden = !message;
    if (message) feedbackTimer = window.setTimeout(() => { target.hidden = true; }, 2400);
  }

  function unpack(encoded) {
    const data = readView(encoded, snapshotSize);
    if (!data || data.getUint32(0) !== 0x50534f31) return null;
    patchSeen = true;
    const mark = data.getUint32(4);
    const player = data.getUint32(8);
    const count = data.getUint32(12);
    if (!mark || mark !== data.getUint32(0x9a0) || !player || count > 30) return null;
    if (mark === snapshot?.mark && player === snapshot.player) return snapshot;
    const rows = [];
    for (let index = 0; index < count; index++) {
      const base = 0x40 + index * 80;
      const code = data.getUint32(base + 8);
      const kind = code >>> 24;
      const data1 = new Uint8Array(data.buffer, data.byteOffset + base + 8, 12);
      const data2 = new Uint8Array(data.buffer, data.byteOffset + base + 24, 4);
      const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
      const key = kind === 0 ? hex(data1) + hex(data2) : hex(data1.slice(0, 3))
        + (data1[1] === 2 ? hex(data1.slice(4, 5)) : '');
      const nameBytes = new Uint8Array(data.buffer, data.byteOffset + base + 30, 50);
      const end = nameBytes.indexOf(0);
      const name = decoder.decode(nameBytes.subarray(0, end < 0 ? 50 : end)).replace(/[\x00-\x1f\ufffd]/g, '').trim();
      rows.push({ kind: kind === 0 ? 'weapon' : kind === 3 ? 'item' : 'other', code, key,
        id: data.getUint32(base + 20), qty: data.getUint8(base + 28),
        equipped: (data.getUint32(base + 4) & 8) !== 0, name: name || `アイテム ${key.slice(0, 6)}` });
    }
    const learned = psoPaletteTechniques.flatMap(([name], id) => {
      const level = data.getUint8(0x20 + id);
      return level < 30 ? [{ kind: 'tech', id, key: String(id), name, level: level + 1 }] : [];
    });
    return { mark, player, rows: rows.filter(isPsoPaletteAction), learned, permitted: data.getUint32(24) === 1,
      ack: data.getUint32(16), result: data.getUint32(20) };
  }

  function live() {
    return snapshot && performance.now() - receivedAt < freshnessLimit;
  }

  function resolve(entry) {
    if (!entry || !live()) return null;
    const matches = (entry.kind === 'tech' ? snapshot.learned : snapshot.rows)
      .filter(row => row.kind === entry.kind && row.key === entry.key);
    return matches.find(row => row.id === entry.id) || matches.find(row => row.equipped) || matches[0] || null;
  }

  function send(row) {
    if (!isPsoPaletteAction(row)) return;
    if (!live() || !snapshot.permitted || !window.emulink?.write) {
      notify('PSOが操作を受け付けるまで待ってください');
      return;
    }
    if (pending || performance.now() < nextSendAt) return;
    if (row.equipped && row.kind === 'weapon') {
      notify(`${row.name} は装備中です`);
      return;
    }
    sequence = ((sequence || snapshot.ack || snapshot.mark) + 1) >>> 0 || 1;
    if (sequence === snapshot.ack) sequence = (sequence + 1) >>> 0 || 1;
    const words = [0, { item: 1, weapon: 2, tech: 3 }[row.kind], row.id,
      snapshot.mark, snapshot.player, row.code || 0];
    try {
      nextSendAt = performance.now() + 280; // At most 28 of EmuLnk's 30 bridge writes per second.
      words.forEach((word, index) => window.emulink.write((commandAddress + index * 4).toString(16), 4, word | 0));
      window.emulink.write(commandAddress.toString(16), 4, sequence | 0);
      pending = { sequence, time: performance.now(), player: snapshot.player, name: row.name };
      notify(`${row.name} · 応答待ち`);
    } catch {
      notify('PSOへの操作を送信できませんでした');
    }
  }

  function act(index) {
    const entry = palette[index];
    if (!entry) {
      openEditor(index, 'item');
      return;
    }
    const row = resolve(entry);
    if (row) send(row);
    else notify(live() ? `${entry.name} は現在使えません` : '操作パッチの接続を待っています');
  }

  function makeButton(label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', action);
    return element;
  }

  function clearPaletteSlot(index) {
    if (!palette[index]) return;
    palette[index] = null;
    notify(`${keyName(index)}枠を解除しました`);
    save();
    render();
  }

  function stopSlotPress() {
    if (!slotPress) return;
    clearTimeout(slotPress.timer);
    delete slotPress.button.dataset.holding;
    slotPress = null;
  }

  // Handle pointer taps on release so a long press can never also invoke the action.
  function bindSlotPress(button, index) {
    button.addEventListener('pointerdown', event => {
      if (slotPress || !event.isPrimary || event.button !== 0) return;
      const press = {
        button, id: event.pointerId, x: event.clientX, y: event.clientY,
        entry: palette[index], startedAt: event.timeStamp
      };
      slotPress = press;
      button.setPointerCapture(event.pointerId);
      if (press.entry) {
        button.dataset.holding = 'true';
        press.timer = setTimeout(() => {
          if (slotPress !== press) return;
          stopSlotPress();
          if (palette[index] === press.entry) clearPaletteSlot(index);
        }, longPressMs);
      }
    });
    const matches = event => slotPress?.button === button && slotPress.id === event.pointerId;
    const moved = event => Math.hypot(event.clientX - slotPress.x, event.clientY - slotPress.y) > 12;
    button.addEventListener('pointermove', event => {
      if (matches(event) && moved(event)) stopSlotPress();
    });
    button.addEventListener('pointerup', event => {
      if (!matches(event)) return;
      const isTap = !moved(event) && slotPress.entry === palette[index]
        && event.timeStamp - slotPress.startedAt < tapLimitMs;
      stopSlotPress();
      if (isTap) act(index);
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => { if (matches(event)) stopSlotPress(); });
    }
    button.addEventListener('contextmenu', event => event.preventDefault());
  }

  function showSlotPicker(open) {
    slotPickerButton.setAttribute('aria-expanded', String(open));
    slotPickerList.hidden = !open;
  }

  const slotViews = palette.map((_, index) => {
    const button = makeButton('', event => {
      if (!event.detail && !event.pointerType) act(index);
    });
    button.className = 'palette-slot';
    bindSlotPress(button, index);
    const hex = document.createElement('span');
    hex.className = 'hex';
    const symbol = document.createElement('span');
    symbol.className = 'slot-symbol';
    const icon = document.createElement('img');
    icon.className = 'slot-icon';
    icon.alt = '';
    icon.draggable = false;
    icon.hidden = true;
    const showArtwork = visible => {
      icon.hidden = !visible;
      symbol.hidden = visible;
      button.dataset.icon = String(visible);
    };
    icon.addEventListener('load', () => showArtwork(Boolean(icon.getAttribute('src') && icon.naturalWidth)));
    icon.addEventListener('error', () => showArtwork(false));
    const number = document.createElement('span');
    number.className = 'slot-key';
    number.textContent = keyName(index);
    const count = document.createElement('span');
    count.className = 'slot-count';
    hex.append(symbol, icon);
    button.append(hex, number, count);
    slots.append(button);
    const option = makeButton('', () => {
      editorIndex = index;
      showSlotPicker(false);
      renderEditor();
    });
    slotPickerList.append(option);
    return { button, symbol, icon, count, option, showArtwork };
  });

  function render() {
    palette.forEach((entry, index) => {
      const { button, symbol, icon, count, showArtwork } = slotViews[index];
      const row = resolve(entry);
      const color = entry?.kind || 'empty';
      const label = `${keyName(index)} ${entry?.name || '未登録'}`;
      const glyph = color === 'weapon' ? '⚔' : color === 'item' ? '⬡' : '+';
      const artwork = psoPaletteIcon(entry);
      const quantity = row?.kind === 'item' ? String(row.qty) : '';
      if (button.title !== label) {
        button.title = label;
        button.setAttribute('aria-label', label);
      }
      const unavailable = String(Boolean(entry && (!row || !snapshot?.permitted)));
      if (button.dataset.color !== color) button.dataset.color = color;
      if (button.dataset.unavailable !== unavailable) button.dataset.unavailable = unavailable;
      if ((icon.getAttribute('src') || '') !== artwork) {
        showArtwork(false);
        if (artwork) icon.src = artwork;
        else icon.removeAttribute('src');
      }
      if (symbol.textContent !== glyph) symbol.textContent = glyph;
      if (count.textContent !== quantity) count.textContent = quantity;
    });
    const active = Boolean(live());
    const rows = favorites.map(resolve).filter(Boolean);
    const message = !active ? (patchSeen ? 'オフライン1人プレイの更新を待っています' : '操作パッチの接続を待っています')
      : rows.length ? '' : favorites.length ? 'お気に入りの武器を所持していません' : '「持ち物・登録」から武器をお気に入りに追加できます';
    if (inventoryStatus.textContent !== message) inventoryStatus.textContent = message;
    inventoryStatus.hidden = !message;
    const key = JSON.stringify([snapshot?.permitted, rows]);
    if (key !== renderedFavorites) {
      renderedFavorites = key;
      weaponList.replaceChildren(...rows.map(row => {
        const button = makeButton(row.name, () => send(resolve(row)));
        button.dataset.equipped = String(row.equipped);
        button.disabled = !snapshot.permitted;
        if (row.equipped) {
          const badge = document.createElement('small');
          badge.textContent = '装備中';
          button.append(badge);
        }
        return button;
      }));
    }
    if (editor.open) renderEditor();
  }

  function asEntry(row) {
    return { kind: row.kind, id: row.id, key: row.key, name: row.name };
  }

  function renderEditor() {
    const index = editorIndex;
    const entry = palette[index];
    const pickerLabel = `パレット枠 ${keyName(index)} ▾`;
    if (slotPickerButton.textContent !== pickerLabel) slotPickerButton.textContent = pickerLabel;
    slotViews.forEach(({ option }, slotIndex) => {
      const label = `${keyName(slotIndex)} · ${palette[slotIndex]?.name || '未登録'}`;
      if (option.textContent !== label) option.textContent = label;
      const selected = String(slotIndex === index);
      if (option.getAttribute('aria-pressed') !== selected) option.setAttribute('aria-pressed', selected);
    });
    const rows = live() ? (selectedTab === 'tech' ? snapshot.learned
      : snapshot.rows.filter(row => row.kind === selectedTab)) : [];
    const key = JSON.stringify([selectedTab, index, entry, rows, favorites, snapshot?.permitted]);
    if (key === renderedEditor) return;
    renderedEditor = key;
    clearSlot.disabled = !entry;
    editorHint.textContent = `${keyName(index)}枠 ${entry?.name || '未登録'}${live() ? '' : ' · 更新待ち'}`;
    tabs.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tab === selectedTab)));
    const nodes = rows.map(row => {
      const node = document.createElement('div');
      const label = document.createElement('span');
      node.className = 'editor-row';
      label.textContent = row.name + (row.kind === 'tech' ? ` Lv.${row.level}` : row.qty > 1 ? ` ×${row.qty}` : '')
        + (row.equipped ? ' · 装備中' : '');
      const entryLabel = document.createElement('div');
      entryLabel.className = 'editor-entry';
      const artwork = psoPaletteIcon(row);
      if (artwork) {
        const icon = document.createElement('img');
        icon.alt = '';
        icon.hidden = true;
        icon.addEventListener('load', () => { icon.hidden = false; });
        icon.src = artwork;
        entryLabel.append(icon);
      }
      entryLabel.append(label);
      node.append(entryLabel);
      const action = makeButton({ item: '使う', weapon: '装備', tech: '発動' }[row.kind], () => send(resolve(row)));
      action.disabled = !snapshot.permitted || Boolean(row.equipped);
      const actions = document.createElement('div');
      actions.className = 'editor-actions';
      const assigned = entry?.kind === row.kind && entry.key === row.key;
      const assign = makeButton(assigned ? '登録済み' : '枠に登録', () => {
        const available = resolve(row);
        if (!available) return;
        palette[index] = asEntry(available);
        save();
        render();
      });
      assign.dataset.assign = '';
      actions.append(action, assign);
      node.append(actions);
      if (row.kind === 'weapon') {
        const favorite = favorites.findIndex(item => item.key === row.key);
        const button = makeButton(favorite < 0 ? '☆' : '★', () => {
          if (favorite < 0) favorites.push(asEntry(row));
          else favorites.splice(favorite, 1);
          save();
          render();
        });
        button.title = `${row.name} のお気に入り`;
        button.setAttribute('aria-pressed', String(favorite >= 0));
        actions.append(button);
      }
      return node;
    });
    if (selectedTab === 'weapon') {
      favorites.forEach((entry, index) => {
        if (rows.some(row => row.key === entry.key)) return;
        const node = document.createElement('div');
        const label = document.createElement('span');
        node.className = 'editor-row';
        label.textContent = `${entry.name} · ${live() ? '未所持' : '確認待ち'}`;
        node.append(label, makeButton('お気に入り解除', () => {
          favorites.splice(index, 1);
          save();
          render();
        }));
        nodes.push(node);
      });
    }
    if (!nodes.length && live()) {
      const message = document.createElement('p');
      message.textContent = selectedTab === 'tech' ? '習得済みのテクニックがありません' : '登録できる持ち物がありません';
      nodes.push(message);
    }
    editorList.replaceChildren(...nodes);
  }

  function openEditor(index, tab) {
    selectedTab = tab;
    editorIndex = index;
    showSlotPicker(false);
    editorFeedback.hidden = true;
    renderEditor();
    editor.showModal();
  }

  document.getElementById('edit-palette').addEventListener('click', () => openEditor(editorIndex, 'weapon'));
  document.getElementById('close-editor').addEventListener('click', () => editor.close());
  slotPickerButton.addEventListener('click', () => showSlotPicker(slotPickerList.hidden));
  editor.addEventListener('click', event => {
    if (!slotPicker.contains(event.target) && !slotPickerList.contains(event.target)) showSlotPicker(false);
  });
  editor.addEventListener('cancel', event => {
    if (slotPickerList.hidden) return;
    event.preventDefault();
    showSlotPicker(false);
    slotPickerButton.focus();
  });
  clearSlot.addEventListener('click', () => clearPaletteSlot(editorIndex));
  window.addEventListener('blur', stopSlotPress);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopSlotPress(); });
  tabs.forEach(button => button.addEventListener('click', () => {
    selectedTab = button.dataset.tab;
    renderEditor();
  }));
  document.addEventListener('keydown', event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || editor.open || !/^\d$/.test(event.key)) return;
    event.preventDefault();
    act((Number(event.key) + 9) % 10);
  });

  function update(encoded, expectedPlayer) {
    if (!expectedPlayer) {
      snapshot = null;
      if (pending) notify('接続が切れました。ゲーム内の結果を確認してください');
      pending = null;
    } else {
      const next = unpack(encoded);
      if (next?.player === expectedPlayer) {
        if (next.mark !== snapshot?.mark) receivedAt = performance.now();
        snapshot = next;
        if (pending && snapshot.player !== pending.player) {
          pending = null;
        } else if (pending && snapshot.ack === pending.sequence) {
          const messages = { 1: '操作を受け付けました', 2: '今は実行できません', 3: '状態が変わったため実行できません', 4: '対象のアイテムが見つかりません' };
          notify(`${pending.name} · ${messages[snapshot.result] || '結果不明'}`);
          pending = null;
        }
      } else if (snapshot?.player !== expectedPlayer) {
        snapshot = null;
      }
    }
    render();
  }

  setInterval(() => {
    if (pending && performance.now() - pending.time > 1100) {
      if (live() && snapshot.player === pending.player) {
        try { window.emulink.write(commandAddress.toString(16), 4, 0); } catch { /* Bridge disappeared. */ }
      }
      notify('応答がありません。ゲーム内の結果を確認してください');
      pending = null;
    }
    if (snapshot && !live()) render();
  }, 150);
  render();
  return { update };
}
