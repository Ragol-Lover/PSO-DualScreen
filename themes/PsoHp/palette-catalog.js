'use strict';

// IDs follow the order of the 19 learned-level bytes in the JP05 snapshot.
const psoPaletteTechniques = [
  ['フォイエ', 'foie'], ['ギフォイエ', 'gifoie'], ['ラフォイエ', 'rafoie'],
  ['バータ', 'barta'], ['ギバータ', 'gibarta'], ['ラバータ', 'rabarta'],
  ['ゾンデ', 'zonde'], ['ギゾンデ', 'gizonde'], ['ラゾンデ', 'razonde'],
  ['グランツ', 'grants'], ['デバンド', 'deband'], ['ジェルン', 'jellen'],
  ['ザルア', 'zalure'], ['シフタ', 'shifta'], ['リューカー', 'ryuker'],
  ['レスタ', 'resta'], ['アンティ', 'anti'], ['リバーサー', 'reverser'], ['メギド', 'megid']
];

const psoPaletteTraps = new Map([
  [0, ['ダメージトラップ', null]], [1, ['フリーズトラップ', 'freeze']],
  [3, ['コンフューズトラップ', 'confuse']]
]);

// Item type, group and index for the GC tool palette. Star Atomizer and Trap
// Vision are valid slots with no dedicated artwork in the supplied pack.
const psoToolPalette = new Map([
  ['030000', 'monomate'], ['030001', 'dimate'], ['030002', 'trimate'],
  ['030100', 'monofluid'], ['030101', 'difluid'], ['030102', 'trifluid'],
  ['030300', 'sol-atomizer'], ['030400', 'moon-atomizer'], ['030500', null],
  ['030600', 'antidote'], ['030601', 'antiparalysis'], ['030700', 'telepipe'], ['030800', null]
]);

function isPsoPaletteAction(entry) {
  switch (entry?.kind) {
    case 'tech': return /^(?:[0-9]|1[0-8])$/.test(entry.key);
    case 'trap': return /^[013]$/.test(entry.key);
    case 'item': return psoToolPalette.has(entry.key);
    case 'weapon':
      // Weapons are the companion's equip action. Wrapped weapons must be opened in PSO.
      return /^00[\da-f]{30}$/.test(entry.key) && !(parseInt(entry.key.slice(8, 10), 16) & 0x40);
    default: return false;
  }
}

function psoPaletteIcon(entry) {
  if (entry?.kind === 'tech') return `icons/tech-${psoPaletteTechniques[Number(entry.key)][1]}.png`;
  if (entry?.kind === 'trap') {
    const stem = psoPaletteTraps.get(Number(entry.key))?.[1];
    return stem ? `icons/trap-${stem}.png` : '';
  }
  const stem = entry?.kind === 'item' ? psoToolPalette.get(entry.key) : null;
  return stem ? `icons/item-${stem}.png` : '';
}
