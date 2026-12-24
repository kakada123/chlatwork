import { INK } from "./tokens";

/** Clothes are drawn on the head (centred on 0,0) or on the body, so they follow every movement. */
type Outfit = { behindHead?: string; head?: string; face?: string; body?: string };

const SHADE = 'fill="url(#chlat-shade)"';
const cap = (color: string) => ({
  head: `<path d="M-31-13C-31-31-17-38 0-38s31 7 31 25C14-19-14-19-31-13z" fill="${color}"/><path d="M-31-13C-31-31-17-38 0-38s31 7 31 25C14-19-14-19-31-13z" ${SHADE}/><path d="M10-17c12-2 26 0 35 6-8 3-24 2-35-1z" fill="${color}"/><path d="M10-15c12-1 26 0 35 4-8 3-24 2-35-1z" fill="#06123f" opacity=".2"/><circle cy="-38" r="3" fill="${color}"/>`,
});
const hardHat = (color: string) => ({
  head: `<path d="M-33-14C-32-33-18-40 0-40s32 7 33 26z" fill="${color}"/><path d="M-33-14C-32-33-18-40 0-40s32 7 33 26z" ${SHADE}/><path d="M-5-40h10v25H-5z" fill="#fff" opacity=".45"/><rect x="-40" y="-17" width="80" height="6.500" rx="3.200" fill="${color}"/>`,
});
const scarf = (color: string, stripe: string) => ({
  body: `<path d="M61 82c8 7 30 7 38 0l2 7c-9 8-33 8-42 0z" fill="${color}"/><path d="M64 88l-3 21 9 1 3-19z" fill="${color}"/><path d="M62.500 97l9.500 1M61.800 103l9.300 1M68 84.500l-1 6M78 86.500v6M88 86v6M95 83.500l1.500 6" stroke="${stripe}" stroke-width="1.700"/>`,
});
const apron = (color: string) => ({
  body: `<path d="M66 84c3 4 25 4 28 0l1 9c5 5 5 18 1 25-9 4-23 4-32 0-4-7-4-20 1-25z" fill="${color}"/><path d="M70 101h20v6a5 5 0 0 1-5 5H75a5 5 0 0 1-5-5z" fill="#06123f" opacity=".16"/>`,
});
const bow = (color: string) => ({
  body: `<path d="M80 86l-11-5.500v11zM80 86l11-5.500v11z" fill="${color}"/><circle cx="80" cy="86" r="3" fill="${color}"/><circle cx="80" cy="86" r="3" ${SHADE}/>`,
});
const tie = (color: string) => ({ body: `<path d="M76.500 82h7l-1.500 5 3 14-5 6-5-6 3-14z" fill="${color}"/><path d="M76.500 82h7l-1.500 5h-4z" fill="#06123f" opacity=".25"/>` });
const vest = (color: string) => ({
  body: `<path d="M66 82c-6 4-8 17-5.500 28 4 6 9 9 14 9.500L73 83zM94 82c6 4 8 17 5.500 28-4 6-9 9-14 9.500L87 83z" fill="${color}"/><path d="M60 100l14 2M100 100l-14 2" stroke="#fff" stroke-width="3" opacity=".75"/>`,
});
const beret = (color: string) => ({ head: `<path d="M-32-17C-38-32-12-42 10-39c20 2 30 12 24 21-16-7-44-8-66 1z" fill="${color}"/><path d="M-32-17C-38-32-12-42 10-39c20 2 30 12 24 21-16-7-44-8-66 1z" ${SHADE}/><path d="M8-39l3-6" stroke="${color}" stroke-width="3.500" stroke-linecap="round"/>` });
const topHat = (color: string, band: string) => ({ head: `<path d="M-19-47h38l-2.500 27h-33z" fill="${color}"/><path d="M-19-47h38l-2.500 27h-33z" ${SHADE}/><path d="M-17.500-29h35l-.8 8h-33.400z" fill="${band}"/><rect x="-31" y="-23" width="62" height="6.500" rx="3.200" fill="${color}"/>` });
const headband = (color: string) => ({ head: `<path d="M-34.500-13c14-9 55-9 69 0l1 6.500c-16-8-55-8-71 0z" fill="${color}"/>` });

export const OUTFITS = {
  capRed: cap(INK.red), capBlue: cap(INK.blue), capGreen: cap(INK.green), capOrange: cap(INK.orange), capViolet: cap(INK.violet),
  hardHatYellow: hardHat(INK.yellow), hardHatBlue: hardHat("#4a8dff"), hardHatOrange: hardHat(INK.orange),
  beretRed: beret(INK.red), beretViolet: beret(INK.violet), beretNavy: beret("#2f52c4"),
  topHat: topHat("#24357d", INK.red), wizard: { head: `<path d="M5-54c-7 11-17 22-25 36h42C20-31 12-42 5-54z" fill="${INK.violet}"/><path d="M5-54c-7 11-17 22-25 36h42C20-31 12-42 5-54z" ${SHADE}/><path d="M0-34l1.300 3 3.200.3-2.400 2.200.7 3.200L0-27l-2.800 1.700.7-3.200-2.400-2.200 3.200-.3z" fill="#fff"/><rect x="-31" y="-22" width="64" height="6.500" rx="3.200" fill="#6d3fe0"/>` },
  party: { head: `<path d="M2-55-17-20c9-4 29-4 38 0z" fill="${INK.pink}"/><path d="M2-55-17-20c9-4 29-4 38 0z" ${SHADE}/><path d="M-9-34l18 5M-5-42l13 4" stroke="#fff" stroke-width="3"/><circle cx="2" cy="-55" r="4.500" fill="url(#chlat-gold)"/>` },
  flower: { head: `<g transform="translate(26 -21)"><g fill="${INK.pink}"><circle cy="-5.500" r="4.200"/><circle cx="5.200" cy="-1.700" r="4.200"/><circle cx="3.200" cy="4.500" r="4.200"/><circle cx="-3.200" cy="4.500" r="4.200"/><circle cx="-5.200" cy="-1.700" r="4.200"/></g><circle r="3.500" fill="url(#chlat-gold)"/></g>` },
  straw: { head: `<path d="M-20-20c2-20 38-20 40 0z" fill="#e6cf9f"/><path d="M-20-20c2-20 38-20 40 0z" ${SHADE}/><path d="M-21-22h42v5h-42z" fill="${INK.red}"/><ellipse cy="-17" rx="42" ry="6" fill="#efdcb2"/><path d="M-34-17h68" stroke="#cbb58a" stroke-width="1.300" stroke-dasharray="4 3"/>` },
  crown: { head: `<path d="M-20-22l-3-22 11 9L0-49l12 14 11-9-3 22c-12-4-28-4-40 0z" fill="url(#chlat-gold)"/><circle cy="-30" r="2.800" fill="${INK.red}"/>` },
  graduate: { head: `<path d="M-22-30v12c10-6 34-6 44 0v-12z" fill="#1c2f7c"/><path d="M0-47l42 14L0-20l-42-13z" fill="#2a469f"/><path d="M0-47l42 14L0-20l-42-13z" ${SHADE}/><path d="M0-33l27 5v13" stroke="${INK.yellow}" stroke-width="2.200" fill="none"/><circle cx="27" cy="-13" r="3" fill="${INK.yellow}"/>` },
  chef: { head: `<path d="M-21-18v-11c-14-3-12-20 2-19 4-10 34-10 38 0 14-1 16 16 2 19v11C8-22-8-22-21-18z" fill="#fff" stroke="var(--chlat-rim)" stroke-width="1.400"/><path d="M-9-36v10M0-37v10M9-36v10" stroke="#cdd8f3" stroke-width="2" stroke-linecap="round"/><path d="M-21-24c12-4 30-4 42 0v6c-12-4-30-4-42 0z" fill="#dbe5fb"/>` },
  detective: { head: `<path d="M-27-20C-27-35-16-42 0-42s27 7 27 22z" fill="#b98552"/><path d="M-27-20C-27-35-16-42 0-42s27 7 27 22z" ${SHADE}/><path d="M-9-41v21M9-41v21M-26-30h52" stroke="#7c5330" stroke-width="1.600" opacity=".55"/><path d="M-41-13c4-9 14-9 17-9h48c3 0 13 0 17 9-14-5-68-5-82 0z" fill="#a06f40"/>` },
  headphones: { head: `<path d="M-37 0c0-52 74-52 74 0" stroke="${INK.red}" stroke-width="5.500" fill="none" stroke-linecap="round"/><rect x="-45" y="-12" width="13" height="25" rx="6.500" fill="${INK.red}"/><rect x="32" y="-12" width="13" height="25" rx="6.500" fill="${INK.red}"/><rect x="-45" y="-12" width="13" height="25" rx="6.500" ${SHADE}/><rect x="32" y="-12" width="13" height="25" rx="6.500" ${SHADE}/>` },
  glasses: { face: `<g fill="none" stroke="#ffc93c" stroke-width="2.200"><circle cx="-10.500" r="9.500"/><circle cx="10.500" r="9.500"/><path d="M-1 0h2"/></g>` },
  visorGreen: { head: `<path d="M-33-12c10-12 56-12 66 0 6 3 8 6 9 9-20-7-64-7-84 0 1-3 3-6 9-9z" fill="${INK.green}" opacity=".9"/><path d="M-34-14c14-9 54-9 68 0" stroke="#0d7d4c" stroke-width="4.500" stroke-linecap="round" fill="none"/>` },
  headbandRed: headband(INK.red), headbandOrange: headband(INK.orange), headbandTeal: headband(INK.teal),
  goggles: { head: `<path d="M-35-18c18-8 52-8 70 0" stroke="#7c5330" stroke-width="5" fill="none"/><circle cx="-10" cy="-24" r="8.500" fill="#9fe3ff" stroke="${INK.orange}" stroke-width="3.500"/><circle cx="11" cy="-24" r="8.500" fill="#9fe3ff" stroke="${INK.orange}" stroke-width="3.500"/><path d="M-14-26l4-4M7-26l4-4" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` },
  santa: { head: `<path d="M-30-20C-26-44-6-58 18-52c14 3 22 14 21 26l-8 2c-3-8-8-11-13-11 5 5 8 9 9 15z" fill="${INK.red}"/><path d="M-30-20C-26-44-6-58 18-52c14 3 22 14 21 26l-8 2c-3-8-8-11-13-11 5 5 8 9 9 15z" ${SHADE}/><rect x="-35" y="-25" width="70" height="11" rx="5.500" fill="#fff" stroke="var(--chlat-rim)" stroke-width="1.200"/><circle cx="36" cy="-22" r="6.500" fill="#fff" stroke="var(--chlat-rim)" stroke-width="1.200"/>` },
  // Khmer ceremonial dress: a silk sash over one shoulder, a wrapped sampot with a gold hem, and jasmine in the hair.
  sbai: { body: `<path d="M64 85c3-3 8-5 13-5.500L100.500 107c-2 5-4.500 8.500-8 10.500z" fill="${INK.violet}"/><path d="M64 85c3-3 8-5 13-5.500L100.500 107c-2 5-4.500 8.500-8 10.500z" ${SHADE}/><path d="M64.500 85.500L92.500 117M77 79.800L100.300 106.500" stroke="url(#chlat-gold)" stroke-width="2.200" fill="none"/>` },
  sampot: { body: `<path d="M61 104c10 4 28 4 38 0 3 8 5 16 5 23-14 5-34 5-48 0 0-7 2-15 5-23z" fill="${INK.violet}"/><path d="M61 104c10 4 28 4 38 0 3 8 5 16 5 23-14 5-34 5-48 0 0-7 2-15 5-23z" ${SHADE}/><path d="M60.500 105.500c10 4 29 4 39 0" stroke="url(#chlat-gold)" stroke-width="4" fill="none"/><path d="M56.500 125.500c14 4.500 33 4.500 47 0" stroke="url(#chlat-gold)" stroke-width="3" fill="none"/><path d="M80 109v19M76 109l-2 19M84 109l2 19" stroke="#fff" stroke-width="1" opacity=".35"/>` },
  jasmine: { head: `<path d="M-31-19C-18-33 18-33 31-19" stroke="url(#chlat-gold)" stroke-width="4" fill="none" stroke-linecap="round"/>${[[-26, -23], [-14, -28.5], [0, -30.5], [14, -28.5], [26, -23]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.400" fill="#fff" stroke="var(--chlat-rim)"/><circle cx="${x}" cy="${y}" r="1.600" fill="url(#chlat-gold)"/>`).join("")}` },
  krama: scarf(INK.red, "#fff"), scarfBlue: scarf(INK.sky, "#fff"), scarfViolet: scarf(INK.violet, "#ffe08a"),
  apronOrange: apron(INK.orange), apronTeal: apron(INK.teal), apronPink: apron(INK.pink), apronBlue: apron("#4a8dff"),
  bowRed: bow(INK.red), bowViolet: bow(INK.violet), bowGreen: bow(INK.green),
  tieBlue: tie(INK.blue), tieRed: tie(INK.red), tieGreen: tie(INK.green),
  vestOrange: vest(INK.orange), vestGreen: vest(INK.green), vestViolet: vest(INK.violet),
} satisfies Record<string, Outfit> as Record<string, Outfit>;
export type OutfitName = string;
