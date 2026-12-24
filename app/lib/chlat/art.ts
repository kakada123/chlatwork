import { INK } from "./tokens";

/** Objects Chlat handles. Each is drawn around 0,0 with thick simple shapes, so it still reads at 64 px. */
const SHADE = 'fill="url(#chlat-shade)"';
const EDGE = 'stroke="var(--chlat-rim)" stroke-width="1.400"';
export const box = (w: number, h: number, r: number, fill: string, extra = "") => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
export const solid = (w: number, h: number, r: number, fill: string) => box(w, h, r, fill) + box(w, h, r, "url(#chlat-shade)");
export const at = (x: number, y: number, art: string, r = 0) => `<g transform="translate(${x} ${y})${r ? ` rotate(${r})` : ""}">${art}</g>`;
export const text = (value: string, size: number, fill: string, y = size * 0.35) => `<text text-anchor="middle" y="${y}" font-size="${size}" font-weight="700" fill="${fill}">${value}</text>`;
export const stroke = (d: string, color: string, width = 3) => `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
export const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`;
export const lines = (w: number, ys: number[], color: string = INK.line, width = 3) => ys.map((y, i) => stroke(`M${-w / 2} ${y}H${i === ys.length - 1 ? w * 0.12 : w / 2}`, color, width)).join("");

export const sheet = (w: number, h: number, inner = "") => `${box(w, h, 4, "#fff", EDGE)}${inner}`;
export const doc = (w: number, h: number, label: string, color: string) => {
  const x = w / 2;
  const y = h / 2;
  const f = Math.min(w, h) * 0.26;
  return `<path d="M${-x + 4} ${-y}H${x - f}L${x} ${-y + f}V${y - 4}a4 4 0 0 1-4 4H${-x + 4}a4 4 0 0 1-4-4V${-y + 4}a4 4 0 0 1 4-4z" fill="#fff" ${EDGE}/><path d="M${x - f} ${-y}v${f - 3}a3 3 0 0 0 3 3h${f - 3}z" fill="#cbd7f3"/>${lines(w * 0.6, [-y + h * 0.28, -y + h * 0.42])}${at(0, y * 0.4, solid(w * 0.82, h * 0.29, 3, color) + text(label, h * 0.22, "#fff"))}`;
};
export const pdf = (w = 38, h = 48) => doc(w, h, "PDF", INK.red);
export const photo = (w: number, h: number, hue = 0) => {
  const sky = ["#7cc8ff", "#ffb68a", "#b9a5ff"][hue]!;
  const hill = [INK.green, "#d9577b", "#5b57d9"][hue]!;
  const x = w / 2 - 3;
  const y = h / 2 - 3;
  return `${box(w, h, 4, "#fff", EDGE)}<rect x="${-x}" y="${-y}" width="${x * 2}" height="${y * 2}" rx="2" fill="${sky}"/><circle cx="${x * 0.5}" cy="${-y * 0.4}" r="${h * 0.11}" fill="#fff3a8"/><path d="M${-x} ${y}V${y * 0.25}L${-x * 0.4} ${-y * 0.3} ${x * 0.15} ${y * 0.45} ${x * 0.5} ${y * 0.05} ${x} ${y * 0.55}V${y}z" fill="${hill}"/>`;
};
const QR_CELLS = ["1110101", "1010011", "1110110", "0001011", "1011010", "0110101", "1101110"];
export const qr = (size: number) => {
  const c = size / 9.500;
  const finder = (x: number, y: number) => `<rect x="${x * c}" y="${y * c}" width="${c * 3}" height="${c * 3}" rx="${c * 0.7}" fill="${INK.dark}"/><rect x="${(x + 0.85) * c}" y="${(y + 0.85) * c}" width="${c * 1.300}" height="${c * 1.300}" fill="#fff"/>`;
  const cells = QR_CELLS.flatMap((row, y) => [...row].map((bit, x) => (bit === "1" && !(x < 3 && y < 3) && !(x > 3 && y < 3) && !(x < 3 && y > 3)
    ? `<rect x="${(x - 3.500) * c}" y="${(y - 3.500) * c}" width="${c * 1.050}" height="${c * 1.050}" fill="${INK.dark}"/>` : ""))).join("");
  return `${box(size, size, size * 0.12, "#fff", EDGE)}${cells}${finder(-3.500, -3.500)}${finder(0.5, -3.500)}${finder(-3.500, 0.5)}`;
};
const BAR_WIDTHS = [3, 1.500, 4, 2, 1.500, 3.500, 2, 3];
export const bars = (w: number, h: number) => {
  const scale = w / 36;
  let x = -w / 2;
  return BAR_WIDTHS.map((width) => { const art = `<rect x="${x}" y="${-h / 2}" width="${width * scale}" height="${h}" fill="${INK.dark}"/>`; x += (width + 2.200) * scale; return art; }).join("");
};
export const barcode = (w: number, h: number) => `${box(w, h, 4, "#fff", EDGE)}${bars(w * 0.78, h * 0.66)}`;
export const phone = (screen = "") => `${solid(26, 44, 6, "#24357d")}${box(20.500, 36, 3, "#e7f4ff")}${screen}`;
export const coin = (r = 8, mark = "$") => `<circle r="${r}" fill="url(#chlat-gold)"/><circle r="${r * 0.72}" fill="none" stroke="#c97a08" stroke-width="1.200"/>${text(mark, r * 1.200, "#8a5200")}`;
export const note = (color: string = INK.green) => `${solid(30, 17, 3, color)}<circle r="5" fill="#fff" opacity=".85"/>${text("៛", 9, color, 3)}<path d="M-12-5v3M12 5v-3" stroke="#fff" stroke-width="1.800"/>`;
export const badge = (r = 10) => `<circle r="${r}" fill="${INK.green}"/><circle r="${r}" ${SHADE}/>${stroke(`M${-r * 0.42} ${r * 0.05}l${r * 0.3} ${r * 0.32} ${r * 0.55}-${r * 0.65}`, "#fff", r * 0.26)}`;
export const cross = (r = 9) => `<circle r="${r}" fill="${INK.red}"/>${stroke(`M${-r * 0.35} ${-r * 0.35}L${r * 0.35} ${r * 0.35}M${r * 0.35} ${-r * 0.35}L${-r * 0.35} ${r * 0.35}`, "#fff", r * 0.26)}`;
export const tile = (value: string, color: string, size = 26, ink = "#fff") => `${solid(size, size, size * 0.25, color)}${text(value, size * 0.58, ink)}`;
export const pencil = (color: string = INK.yellow) => `<g transform="rotate(45)"><path d="M-3.500-24h7v25L0 7l-3.500-6z" fill="${color}"/><path d="M-3.500 1h7L0 7z" fill="#f7d7ae"/><path d="M-1.300 4.700h2.600L0 7z" fill="${INK.dark}"/><rect x="-3.500" y="-28" width="7" height="6" rx="2.500" fill="${INK.pink}"/><path d="M-3.500-24h7v25h-7z" ${SHADE}/></g>`;
export const film = (w: number, h: number, inner = "") => {
  const holes = Array.from({ length: Math.floor(w / 8) }, (_, i) => -w / 2 + 3 + i * 8);
  return `${solid(w, h, 4, "#2a3f94")}${holes.map((x) => `<rect x="${x}" y="${-h / 2 + 2}" width="3.600" height="3.200" rx="1" fill="#fff" opacity=".85"/><rect x="${x}" y="${h / 2 - 5.200}" width="3.600" height="3.200" rx="1" fill="#fff" opacity=".85"/>`).join("")}${box(w - 6, h - 14, 2, "#8fd3ff")}${inner}`;
};
export const play = (size: number, color = "#fff") => shape(`M${-size * 0.4} ${-size * 0.55}V${size * 0.55}L${size * 0.6} 0z`, color);
export const video = (w = 46, h = 32, color: string = INK.red) => `${solid(w, h, 7, color)}${play(h * 0.36)}`;
export const magnifier = (r = 14) => `<path d="M${r * 0.7} ${r * 0.7}L${r * 1.600} ${r * 1.600}" stroke="${INK.orange}" stroke-width="6" stroke-linecap="round"/><circle r="${r}" fill="#bfeaff" fill-opacity=".45" stroke="#2f52c4" stroke-width="4"/><path d="M${-r * 0.5}-3a${r * 0.6} ${r * 0.6} 0 0 1 5-5" stroke="#fff" stroke-width="2.500" stroke-linecap="round" fill="none"/>`;
export const heart = (s: number, color: string = INK.red) => `<path transform="scale(${s / 10})" d="M0 9S-10 3-10-3.500A5.300 5.300 0 0 1 0-6a5.300 5.300 0 0 1 10 2.500C10 3 0 9 0 9z" fill="${color}"/>`;
export const bubble = (w: number, h: number, color: string, inner = "", tail: 1 | -1 = 1) => `<path d="M${tail * 2} ${h / 2 - 2}l${tail * 9} 9 1-10z" fill="${color}"/>${solid(w, h, h * 0.36, color)}${inner}`;
export const bulb = () => `<circle cy="-4" r="17" fill="${INK.yellow}" opacity=".25"/><path d="M-5 7c0-4-6-6-6-13a11 11 0 0 1 22 0c0 7-6 9-6 13z" fill="url(#chlat-gold)"/><rect x="-5" y="7" width="10" height="6" rx="2" fill="#8794b4"/><path d="M-3-3l3 3 3-3" stroke="#a86400" stroke-width="1.700" fill="none"/>`;
export const scissors = () => `<g stroke-linecap="round"><path d="M0 0L13-13M0 0L13 5" stroke="#cbd5ee" stroke-width="4.500"/><path d="M0 0L-7-5M0 0L-7 5" stroke="${INK.red}" stroke-width="4"/><circle cx="-11" cy="-7" r="4.500" fill="none" stroke="${INK.red}" stroke-width="3.500"/><circle cx="-11" cy="7" r="4.500" fill="none" stroke="${INK.red}" stroke-width="3.500"/><circle r="1.800" fill="#64748b"/></g>`;
export const openBox = (w: number, h: number, color: string) => `<path d="M${-w / 2} ${-h / 2}H${w / 2}L${w / 2 - 4} ${h / 2}H${-w / 2 + 4}z" fill="${color}"/><path d="M${-w / 2} ${-h / 2}H${w / 2}L${w / 2 - 4} ${h / 2}H${-w / 2 + 4}z" ${SHADE}/><rect x="${-w / 2 - 3}" y="${-h / 2 - 3}" width="${w + 6}" height="7" rx="3" fill="${color}"/><rect x="${-w / 2 - 3}" y="${-h / 2 - 3}" width="${w + 6}" height="7" rx="3" fill="#fff" opacity=".25"/>`;
export const friend = (color: string, happy = false) => `<ellipse cy="17" rx="13" ry="3" fill="url(#chlat-ground)"/><path d="M-12 16c-2-14 3-20 12-20s14 6 12 20z" fill="${color}"/><path d="M-12 16c-2-14 3-20 12-20s14 6 12 20z" ${SHADE}/><circle cy="-9" r="12" fill="${color}"/><circle cy="-9" r="12" ${SHADE}/><ellipse cy="-8" rx="9" ry="7" fill="#fff"/>${happy ? stroke("M-6-8q2-3.500 4 0M2-8q2-3.500 4 0", INK.dark, 1.800) : `<circle cx="-3.700" cy="-9" r="1.700" fill="${INK.dark}"/><circle cx="3.700" cy="-9" r="1.700" fill="${INK.dark}"/>`}${stroke(happy ? "M-2.500-5q2.500 3 5 0" : "M-1.800-4.500h3.600", INK.dark, 1.500)}`;
export const gauge = () => `${solid(44, 44, 22, "#fff")}<circle r="20" fill="#fff" stroke="${INK.navy}" stroke-width="4"/>${[0, 90, 180, 270].map((a) => `<path d="M0-15.500v3" transform="rotate(${a})" stroke="${INK.line}" stroke-width="2.500" stroke-linecap="round"/>`).join("")}`;
export const pointer = (length = 13, color: string = INK.red) => `${stroke(`M0 3V${-length}`, color, 3)}<circle r="2.800" fill="${INK.dark}"/>`;
export const wave = (heights: number[], color: string = INK.sky) => heights.map((h, i) => `<rect x="${i * 6 - heights.length * 3}" y="${-h / 2}" width="3.600" height="${h}" rx="1.800" fill="${color}"/>`).join("");
export { INK, SHADE, EDGE };
