/**
 * Trang trí Tết: cánh hoa rơi nhẹ, cành hoa góc phải, bao lì xì trên logo, chậu mai / bình đào cuối menu bên, hoa trên thẻ, đàn én bay ngang
 * và đổi màu nền, menu. Tông mặc định là hoa mai, tông hồng là hoa đào (đổi theo data-tone trong css/tet.css).
 * Tết Đinh Mùi 06/02/2027: bật sớm từ 25/12/2026 (thay trang trí Noel) đến hết Rằm tháng Giêng 20/02/2027. Năm sau cần thêm một dòng vào SEASONS.
 */
const PETALS = 20;
const SEASONS = [[new Date(2026, 11, 25), new Date(2027, 1, 21)]];   // [ngày bật, ngày đã tắt]

export const inSeason = (date) => SEASONS.some(([from, to]) => date >= from && date < to);

const rand = (min, max) => min + Math.random() * (max - min);

function petals(doc) {
  const box = doc.createElement('div');
  box.className = 'tet-petals';
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < PETALS; i++) {
    const petal = doc.createElement('i');
    const size = rand(8, 14), fall = rand(12, 22), sway = rand(2.5, 5);
    // Độ trễ âm để vừa mở trang đã có hoa khắp màn hình.
    petal.style.cssText = `left:${rand(0, 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;opacity:${rand(.7, .95).toFixed(2)};`
      + `--sway:${rand(16, 40).toFixed(0)}px;animation-duration:${fall.toFixed(1)}s,${sway.toFixed(1)}s;animation-delay:-${rand(0, 22).toFixed(1)}s,-${rand(0, 5).toFixed(1)}s`;
    box.append(petal);
  }
  return box;
}

function image(doc, className, src) {
  const img = doc.createElement('img');
  img.className = className;
  img.src = src;
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  return img;
}

/** Chậu mai / bình đào cuối menu là nút đổi tông (bấm hộ mục đổi giao diện trong menu tài khoản). */
function treeButton(doc) {
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'tet-tree';
  btn.title = 'Đổi giao diện hoa mai / hoa đào';
  btn.setAttribute('aria-label', btn.title);
  btn.append(image(doc, 'tet-mai', 'icons/tet-mai-pot.svg'), image(doc, 'tet-dao', 'icons/tet-dao-vase.svg'));
  btn.addEventListener('click', (e) => { e.stopPropagation(); doc.getElementById('pink-tone')?.click(); });
  return btn;
}

export function startTet(today = new Date(), doc = document) {
  if (!inSeason(today) || doc.documentElement.dataset.tet) return;
  doc.documentElement.dataset.tet = 'on';
  // Có sẵn hình của cả hai tông, CSS chỉ hiện hình đúng với tông đang chọn.
  doc.body.append(petals(doc), image(doc, 'tet-branch tet-mai', 'icons/tet-mai-branch.svg'), image(doc, 'tet-branch tet-dao', 'icons/tet-dao-branch.svg'), image(doc, 'tet-en', 'icons/tet-en.svg'));
  doc.querySelector('.topbar__actions')?.before(treeButton(doc));
}
