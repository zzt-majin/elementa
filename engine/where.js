// engine/where.js
// 小公主現在在哪裡（2026-12-27 家長：手機看不出在哪座島）。純計算，不碰 DOM、不碰 three.js。
// 畫面在 world/where-tag.js，文字在 config/text.json 的 where，說明在 docs/小公主移動.md。

/**
 * off：在小木屋房間或遊戲世界裡（不顯示）；diving：在海上；ground：腳下的地面（avatar/walk.js 的 groundAt）；
 * last：上一次的結果，玩設施（坐溜索、纜車過橋）的時候不看地面，先照舊。
 * 回傳 { kind: '' | 'island' | 'bridge' | 'sea', island }
 */
export function whereOf({ off = false, diving = false, ground = null, last = null } = {}) {
  if (off) return { kind: '', island: '' };
  if (diving) return { kind: 'sea', island: '' };
  if (ground?.bridge) return { kind: 'bridge', island: '' };
  if (ground?.island) return { kind: 'island', island: ground.island };
  return last?.kind ? last : { kind: '', island: '' };
}

/** 寫在畫面上的名字；不知道就回傳 ''（不顯示） */
export function whereName(at, names = {}, text = {}) {
  if (at?.kind === 'island') return names[at.island] || '';
  if (at?.kind === 'bridge') return text.bridge || '';
  if (at?.kind === 'sea') return text.sea || '';
  return '';
}
