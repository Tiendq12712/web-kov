/**
 * Trang trí Noel: tuyết rơi, mũ trên logo, cây thông cuối menu bên, tuyết đọng trên thẻ, xe tuần lộc bay ngang.
 * Tự bật từ 01/12 đến hết 01/01, ngoài mùa thì không chèn gì vào trang. Hình ảnh và chuyển động nằm trong css/noel.css.
 */
const FLAKES = 60;

export const inSeason = (date) => date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() === 1);

const rand = (min, max) => min + Math.random() * (max - min);

function snow() {
  const box = document.createElement('div');
  box.className = 'noel-snow';
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < FLAKES; i++) {
    const flake = document.createElement('i');
    const size = rand(3, 9), fall = rand(9, 20), sway = rand(2.5, 5);
    // Bông to rơi nhanh hơn một chút; độ trễ âm để vừa mở trang đã có tuyết khắp màn hình.
    flake.style.cssText = `left:${rand(0, 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;opacity:${rand(.55, .95).toFixed(2)};`
      + `--sway:${rand(10, 34).toFixed(0)}px;animation-duration:${(fall - size / 3).toFixed(1)}s,${sway.toFixed(1)}s;animation-delay:-${rand(0, 20).toFixed(1)}s,-${rand(0, 5).toFixed(1)}s`;
    box.append(flake);
  }
  return box;
}

function image(className, src) {
  const img = document.createElement('img');
  img.className = className;
  img.src = src;
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  return img;
}

export function startNoel(today = new Date(), doc = document) {
  if (!inSeason(today) || doc.documentElement.dataset.noel) return;
  doc.documentElement.dataset.noel = 'on';
  doc.body.append(snow(), image('noel-santa', 'icons/noel-santa.svg'));
  doc.querySelector('.topbar__actions')?.before(image('noel-tree', 'icons/noel-tree.svg'));
}
