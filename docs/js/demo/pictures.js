// The photos in the demo are drawn here, so no real photo is needed. Each scene comes in
// several versions: the number at the end of a photo's name decides the light and the details.
import { randomFrom } from './diary.js';

const SKIES = {
  dawn: ['#eeb08e', '#f8e6cd', '#fff1d0'], day: ['#7fb6d6', '#dcecef', '#fffbe8'], dusk: ['#4b4777', '#ec9c74', '#ffd9a0'], night: ['#131b31', '#38486f', '#f3efd8'], grey: ['#8795a0', '#cfd5d5', '#eef0ec'],
};
const CLAY = ['#4f7f97', '#b9674a', '#dfd3bd', '#7d9277', '#39424e', '#c99a5b'];

// Small helpers. Everything is drawn on a 400 by 300 page and cropped to fit from the middle.
const rect = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const circle = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const oval = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, stroke, width, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const fade = (id, ...colours) => `<linearGradient id="${id}" x2="0" y2="1">${colours.map((colour, i) => `<stop offset="${i / (colours.length - 1)}" stop-color="${colour}"/>`).join('')}</linearGradient>`;
const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const mix = (a, b, part) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - part) + parseInt(b.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('')}`;

function toolsFor(seed) {
  const random = randomFrom(seed * 7919);
  const between = (a, b) => Math.round((a + random() * (b - a)) * 10) / 10;
  const pick = (list) => list[Math.floor(random() * list.length)];
  return { between, pick, chance: (part) => random() < part };
}

const sky = (name, height = 300) => fade('sky', SKIES[name][0], SKIES[name][1]) + rect(0, 0, 400, height, 'url(#sky)');
const sun = (x, y, r, colour) => circle(x, y, r * 3, colour, 'opacity=".16"') + circle(x, y, r * 1.8, colour, 'opacity=".25"') + circle(x, y, r, colour);
function ridge({ between }, y, height, colour) {
  let d = `M-20 320V${y}`;
  for (let x = -20; x < 420; x += 55) d += `Q${x + 14} ${y - between(0, height)} ${x + 28} ${y - between(0, height * 0.6)}T${x + 55} ${y - between(0, height * 0.4)}`;
  return path(`${d}V320Z`, colour);
}
const cloud = (x, y, s, colour = '#fff', opacity = 0.75) => `<g opacity="${opacity}">${oval(x, y, 34 * s, 9 * s, colour)}${circle(x - 10 * s, y - 7 * s, 11 * s, colour)}${circle(x + 8 * s, y - 10 * s, 14 * s, colour)}</g>`;
const tree = ({ between }, x, y, s, colour) => rect(x - 3 * s, y - 34 * s, 6 * s, 36 * s, '#5b4636')
  + many(7, () => circle(x + between(-19, 19) * s, y - between(38, 74) * s, between(13, 19) * s, mix(colour, '#ffffff', between(0, 0.14))));
function table({ between }, colour) {
  return rect(0, 0, 400, 300, colour) + many(5, (i) => rect(0, i * 62 + 58, 400, 2, mix(colour, '#000000', 0.22)))
    + many(12, () => { const y = between(5, 295); const x = between(-30, 330); return line(`M${x} ${y}q${between(20, 60)} ${between(-4, 4)} ${between(70, 130)} 0`, mix(colour, '#000000', 0.12), 1.4); });
}
const shadow = (x, y, rx, ry) => oval(x, y, rx, ry, '#000', 'opacity=".2"');
const bowl = (x, y, s, colour) => shadow(x, y + 1, 27 * s, 4 * s) + path(`M${x - 28 * s} ${y - 27 * s}C${x - 26 * s} ${y - 5 * s} ${x - 14 * s} ${y} ${x - 10 * s} ${y}H${x + 10 * s}C${x + 14 * s} ${y} ${x + 26 * s} ${y - 5 * s} ${x + 28 * s} ${y - 27 * s}Z`, colour)
  + oval(x, y - 27 * s, 28 * s, 5.5 * s, mix(colour, '#000000', 0.3)) + line(`M${x - 21 * s} ${y - 17 * s}q3 ${9 * s} ${9 * s} ${13 * s}`, '#fff', 2.4 * s, 'opacity=".3"');
const vase = (x, y, s, colour) => shadow(x, y + 1, 16 * s, 3 * s) + path(`M${x - 8 * s} ${y - 58 * s}q2 ${14 * s} ${-9 * s} ${27 * s}q${-6 * s} ${22 * s} ${7 * s} ${31 * s}h${20 * s}q${13 * s} ${-9 * s} ${7 * s} ${-31 * s}q${-11 * s} ${-13 * s} ${-9 * s} ${-27 * s}Z`, colour) + oval(x, y - 58 * s, 8 * s, 2.4 * s, mix(colour, '#000000', 0.35));
const leafy = (tools, x, y, s, colour) => many(9, (i) => { const lean = (i - 4) * 11 * s; const top = tools.between(40, 74) * s; return path(`M${x} ${y}Q${x + lean * 0.2 - 7 * s} ${y - top * 0.6} ${x + lean} ${y - top}Q${x + lean * 0.7 + 8 * s} ${y - top * 0.5} ${x} ${y}Z`, mix(colour, i % 2 ? '#ffffff' : '#000000', 0.1)); });
const pot = (x, y, s, colour) => shadow(x, y, 24 * s, 4 * s) + path(`M${x - 22 * s} ${y - 36 * s}h${44 * s}l${-7 * s} ${36 * s}h${-30 * s}Z`, colour) + rect(x - 24 * s, y - 40 * s, 48 * s, 9 * s, mix(colour, '#ffffff', 0.15), `rx="${2 * s}"`);
const person = (x, y, s, colour) => circle(x, y - 41 * s, 6.5 * s, '#c99574') + path(`M${x - 6.5 * s} ${y - 43 * s}a${6.5 * s} ${6.5 * s} 0 0 1 ${13 * s} 0Z`, '#33292a') + path(`M${x - 9 * s} ${y - 14 * s}q0 ${-20 * s} ${9 * s} ${-20 * s}t${9 * s} ${20 * s}Z`, colour) + rect(x - 6 * s, y - 14 * s, 5 * s, 14 * s, '#2f3440') + rect(x + 1 * s, y - 14 * s, 5 * s, 14 * s, '#2f3440');
const stars = ({ between }, n, height) => many(n, () => circle(between(0, 400), between(0, height), between(0.5, 1.4), '#fff', `opacity="${between(0.3, 0.9)}"`));
function buildings({ between, chance }, base, low, high, colour, light, lit) {
  let out = '';
  for (let x = -10; x < 400;) {
    const w = between(28, 58);
    const h = between(low, high);
    out += rect(x, base - h, w, h + 5, mix(colour, '#ffffff', between(0, 0.07)));
    for (let y = base - h + 8; y < base - 8; y += 11) for (let wx = x + 6; wx < x + w - 7; wx += 10) if (chance(lit)) out += rect(wx, y, 4.6, 6, light, `opacity="${between(0.45, 1)}"`);
    x += w + between(-1, 5);
  }
  return out;
}
const curled = (x, y, s, fur) => shadow(x, y + 38 * s, 92 * s, 11 * s) + oval(x, y, 88 * s, 44 * s, fur)
  + many(5, (i) => line(`M${x - 34 * s + i * 21 * s} ${y - 41 * s + Math.abs(i - 2) * 2.5 * s}q${7 * s} ${13 * s} ${2 * s} ${25 * s}`, mix(fur, '#6a2e10', 0.4), 5 * s))
  + line(`M${x + 78 * s} ${y + 8 * s}q${2 * s} ${40 * s} ${-70 * s} ${30 * s}`, mix(fur, '#6a2e10', 0.18), 15 * s)
  + path(`M${x - 88 * s} ${y - 12 * s}l${2 * s} ${-30 * s}l${22 * s} ${13 * s}Z`, fur) + path(`M${x - 44 * s} ${y - 24 * s}l${20 * s} ${-13 * s}l${2 * s} ${25 * s}Z`, fur) + oval(x - 56 * s, y + 6 * s, 38 * s, 31 * s, mix(fur, '#ffffff', 0.08))
  + line(`M${x - 76 * s} ${y + 4 * s}q${6 * s} ${6 * s} ${12 * s} 0M${x - 50 * s} ${y + 4 * s}q${6 * s} ${6 * s} ${12 * s} 0`, '#40251a', 2.4 * s) + path(`M${x - 60 * s} ${y + 12 * s}h${7 * s}l${-3.5 * s} ${5 * s}Z`, '#c96f66')
  + line(`M${x - 86 * s} ${y + 14 * s}l${-15 * s} ${-2 * s}M${x - 86 * s} ${y + 19 * s}l${-14 * s} ${3 * s}M${x - 27 * s} ${y + 15 * s}l${15 * s} ${-2 * s}`, '#fff', 1.2 * s, 'opacity=".7"');
const sitting = (x, y, s, fur) => shadow(x + 4 * s, y, 42 * s, 5 * s) + line(`M${x + 26 * s} ${y - 8 * s}q${46 * s} ${2 * s} ${34 * s} ${-40 * s}`, mix(fur, '#6a2e10', 0.2), 10 * s)
  + path(`M${x - 28 * s} ${y}q${-8 * s} ${-66 * s} ${16 * s} ${-86 * s}h${22 * s}q${32 * s} ${26 * s} ${26 * s} ${86 * s}Z`, fur) + path(`M${x - 12 * s} ${y}q${-6 * s} ${-44 * s} ${4 * s} ${-62 * s}q${14 * s} ${20 * s} ${10 * s} ${62 * s}Z`, '#f8ead6')
  + many(3, (i) => line(`M${x + 17 * s + i * 3 * s} ${y - 66 * s + i * 17 * s}q${-8 * s} ${2 * s} ${-13 * s} ${8 * s}`, mix(fur, '#6a2e10', 0.4), 4 * s))
  + path(`M${x - 29 * s} ${y - 100 * s}l${-2 * s} ${-29 * s}l${20 * s} ${12 * s}Z`, fur) + path(`M${x + 12 * s} ${y - 113 * s}l${24 * s} ${-6 * s}l${-8 * s} ${22 * s}Z`, mix(fur, '#6a2e10', 0.25)) + oval(x, y - 94 * s, 31 * s, 26 * s, mix(fur, '#ffffff', 0.06)) + oval(x, y - 84 * s, 13 * s, 10 * s, '#f8ead6')
  + many(2, (i) => oval(x + (i ? 13 : -13) * s, y - 97 * s, 5 * s, 6 * s, '#7d9250') + oval(x + (i ? 13 : -13) * s, y - 97 * s, 1.8 * s, 5 * s, '#1f1a18')) + path(`M${x - 4 * s} ${y - 89 * s}h${8 * s}l${-4 * s} ${5 * s}Z`, '#c96f66')
  + line(`M${x - 22 * s} ${y - 84 * s}l${-17 * s} ${-2 * s}M${x - 21 * s} ${y - 80 * s}l${-16 * s} ${4 * s}M${x + 22 * s} ${y - 84 * s}l${17 * s} ${-2 * s}M${x + 21 * s} ${y - 80 * s}l${16 * s} ${4 * s}`, '#fff', 1.1 * s, 'opacity=".75"');

const FUR = '#dd8a43';

const SCENES = {
  beach(t) {
    const light = t.pick(['day', 'day', 'dawn', 'dusk']);
    const sea = { day: '#3f9fb4', dawn: '#7fa9ad', dusk: '#5a5b8c' }[light];
    const x = t.between(90, 310);
    const umbrella = t.between(110, 290);
    return sky(light, 160) + sun(x, light === 'day' ? 48 : 126, 17, SKIES[light][2]) + (light === 'day' ? cloud(t.between(40, 130), 66, 1.1) + cloud(t.between(250, 350), 94, 0.8) : '')
      + fade('sea', mix(sea, '#ffffff', 0.12), sea, mix(sea, '#ffffff', 0.35)) + rect(0, 148, 400, 90, 'url(#sea)') + many(16, () => { const y = t.between(153, 212); return line(`M${t.between(0, 370)} ${y}h${t.between(8, 40)}`, '#fff', 1.5, 'opacity=".4"'); })
      + path('M0 226Q70 206 150 222T300 216T400 224V300H0Z', '#fff', 'opacity=".85"') + path('M0 232Q70 212 150 228T300 222T400 230V300H0Z', '#ecd6a8') + many(40, () => circle(t.between(0, 400), t.between(240, 298), 0.9, '#c7a873'))
      + (t.chance(0.6) ? shadow(umbrella + 24, 280, 44, 6) + line(`M${umbrella} 276L${umbrella + 10} 206`, '#f7f2e6', 3.4) + path(`M${umbrella - 40} 217Q${umbrella + 10} 160 ${umbrella + 62} 226Q${umbrella + 12} 206 ${umbrella - 40} 217Z`, t.pick(['#d9614c', '#e6ad43', '#3b7f8c'])) + path(`M${umbrella - 8} 212Q${umbrella + 6} 178 ${umbrella + 13} 184Q${umbrella + 24} 190 ${umbrella + 26} 214Q${umbrella + 8} 208 ${umbrella - 8} 212Z`, '#fbf5e8')
        : path('M400 -8Q330 6 292 54Q344 30 400 38ZM400 4Q352 40 336 98Q366 56 400 54ZM400 -8Q316 -12 268 14Q332 8 400 22Z', '#2f5d46'));
  },
  boat(t) {
    const light = t.pick(['day', 'dawn', 'dusk']);
    const sea = { day: '#2f8398', dawn: '#6f9ba3', dusk: '#4d5083' }[light];
    const x = t.between(150, 250);
    return sky(light, 180) + sun(t.between(60, 340), light === 'day' ? 50 : 140, 16, SKIES[light][2]) + cloud(t.between(40, 330), 60, 1.2, '#fff', 0.5) + ridge(t, 176, 34, mix(sea, SKIES[light][1], 0.5)) + fade('sea', mix(sea, '#ffffff', 0.25), mix(sea, '#000000', 0.15)) + rect(0, 166, 400, 134, 'url(#sea)')
      + many(34, () => line(`M${t.between(-10, 380)} ${t.between(172, 296)}q8 -4 ${t.between(16, 38)} 0`, '#fff', 1.5, 'opacity=".3"'))
      + oval(x, 222, 76, 7, '#000', 'opacity=".18"') + path(`M${x - 64} 192H${x + 72}Q${x + 60} 220 ${x + 42} 221H${x - 42}Q${x - 58} 214 ${x - 64} 192Z`, '#f6efe0') + path(`M${x - 62} 199H${x + 69}l-3 7H${x - 59}Z`, t.pick(['#c9543f', '#2e6d7d']))
      + line(`M${x} 192V74`, '#6b4d38', 3.4) + path(`M${x + 5} 80Q${x + 66} 130 ${x + 58} 184H${x + 5}Z`, '#fffaf0') + path(`M${x - 5} 92Q${x - 46} 140 ${x - 48} 184H${x - 5}Z`, '#eadfc8');
  },
  hills(t) {
    const light = t.pick(['dawn', 'day', 'dusk', 'night']);
    const near = { dawn: '#4f5d55', day: '#2f5b49', dusk: '#2c2a4a', night: '#0e1524' }[light];
    return sky(light) + (light === 'night' ? stars(t, 60, 170) : '') + sun(t.between(90, 310), t.between(58, 104), light === 'night' ? 13 : 19, SKIES[light][2]) + many(5, (i) => ridge(t, 158 + i * 31, 62 - i * 6, mix(SKIES[light][1], near, 0.25 + i * 0.18)))
      + (light === 'night' ? '' : many(9, () => { const x = t.between(0, 400); const y = t.between(272, 300); return path(`M${x - 9} ${y}L${x} ${y - 34}L${x + 9} ${y}Z`, mix(near, '#000000', 0.25)); }));
  },
  city(t) {
    const light = t.pick(['night', 'night', 'dusk']);
    const glow = '#ffd58a';
    return sky(light, 240) + (light === 'night' ? stars(t, 34, 110) + circle(t.between(60, 340), 48, 13, '#f3efd8') : sun(t.between(80, 320), 150, 18, SKIES.dusk[2])) + buildings(t, 226, 70, 150, mix(SKIES[light][0], '#6f77a0', 0.35), glow, 0.25) + buildings(t, 232, 34, 105, '#1b2138', glow, 0.5)
      + fade('water', '#1c2440', '#0d1222') + rect(0, 230, 400, 70, 'url(#water)') + many(46, () => rect(t.between(0, 396), t.between(236, 292), t.between(3, 22), 2, t.pick([glow, '#f59a6b', '#8fb4e0']), `opacity="${t.between(0.25, 0.8)}"`));
  },
  coffee(t) {
    const wood = t.pick(['#a8764b', '#c9a67a', '#6d4b36', '#d9d2c4']);
    const cup = t.pick(['#f6f1e6', '#5b8296', '#c26a4c']);
    const [x, y] = [t.between(165, 220), t.between(135, 165)];
    return table(t, wood) + oval(x + 8, y + 10, 100, 98, '#000', 'opacity=".2"') + circle(x, y, 98, mix(cup, '#ffffff', 0.3)) + circle(x, y, 78, mix(cup, '#000000', 0.06)) + rect(x + 54, y - 11, 52, 22, cup, 'rx="11"') + circle(x, y, 64, cup) + circle(x, y, 55, '#7a4a2b') + circle(x, y, 51, '#a56c42')
      + many(4, (i) => path(`M${x} ${y + 34 - i * 14}C${x - 40 + i * 7} ${y + 10 - i * 14} ${x - 30 + i * 6} ${y - 22 - i * 5} ${x} ${y - 4 - i * 11}C${x + 30 - i * 6} ${y - 22 - i * 5} ${x + 40 - i * 7} ${y + 10 - i * 14} ${x} ${y + 34 - i * 14}Z`, i % 2 ? '#a56c42' : '#f7e8d0'))
      + `<g transform="rotate(${t.between(-30, 20)} 330 220)">${rect(322, 176, 5, 88, '#d9dce0', 'rx="2.5"')}${oval(324.5, 170, 10, 16, '#d9dce0')}</g>` + (t.chance(0.6) ? circle(70, 236, 34, '#c98f52') + many(8, () => circle(t.between(48, 92), t.between(214, 258), 4, '#5b3520')) : '');
  },
  noodles(t) {
    const broth = t.pick(['#d9a35a', '#c4683a', '#e3c98d']);
    const ware = t.pick(['#2f4858', '#f2eadb', '#9b3f34']);
    return table(t, t.pick(['#5a4032', '#b98a5c', '#3d4a4c'])) + oval(207, 160, 124, 122, '#000', 'opacity=".25"') + circle(198, 150, 122, ware) + circle(198, 150, 110, mix(ware, '#ffffff', 0.2)) + circle(198, 150, 103, broth)
      + many(15, (i) => line(`M${112 + i * 5} ${176 + (i % 4) * 9}C${140 + i * 4} ${118 + i * 4} ${190 + i * 3} ${222 - i * 5} ${262 + (i % 5) * 5} ${158 + i * 4}`, i % 2 ? '#f6e3ae' : '#ecd08c', 5.4))
      + many(2, (i) => oval(152 + i * 48, 108 - i * 9, 25, 20, '#fffaf0', `transform="rotate(${i * 30 - 16} ${152 + i * 48} ${108 - i * 9})"`) + circle(152 + i * 48, 108 - i * 9, 11, '#f0a130'))
      + many(5, (i) => path(`M${244 + i * 6} ${104 + i * 13}q18 -20 32 -2q-14 16 -32 2Z`, i % 2 ? '#3f7d4a' : '#5b9b5a')) + many(16, () => circle(t.between(130, 268), t.between(90, 220), 3, t.pick(['#5b9b5a', '#7fb568', '#c93f2f']))) + many(3, (i) => oval(126 + i * 12, 136 + i * 13, 20, 12, '#a65b45', 'transform="rotate(-24 140 150)"') + oval(126 + i * 12, 134 + i * 13, 15, 7, '#cf8d72', 'transform="rotate(-24 140 150)"'))
      + line('M250 292L372 78M268 298L386 88', '#c9572f', 6);
  },
  cat(t) {
    const light = t.pick(['day', 'dawn', 'grey', 'night']);
    const x = t.between(170, 240);
    return rect(0, 0, 400, 300, t.pick(['#d8c6a6', '#a8b7a4', '#c9a99a'])) + `<svg x="70" y="14" width="260" height="196" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${sky(light)}${light === 'night' ? stars(t, 30, 160) : cloud(130, 90, 1.6)}${many(6, (i) => circle(20 + i * 74, t.between(230, 270), 56, mix('#50784f', light === 'night' ? '#101a22' : '#ffffff', light === 'night' ? 0.7 : 0.1)))}</svg>`
      + `<rect x="70" y="14" width="260" height="196" fill="none" stroke="#f8f3e8" stroke-width="11"/>` + rect(196, 14, 8, 196, '#f8f3e8') + rect(40, 208, 320, 20, '#fffaf0') + rect(40, 226, 320, 7, '#000', 'opacity=".12"') + pot(98, 208, 0.8, '#b9674a') + leafy(t, 98, 177, 0.8, '#4d7f55') + sitting(x, 212, 1.12, FUR);
  },
  catnap(t) {
    const cover = t.pick(['#6f8fa3', '#8a9c7d', '#d8cbb2', '#b77e74']);
    return rect(0, 0, 400, 300, cover) + many(11, (i) => line(`M${-60 + i * 48} 310Q${-20 + i * 48} 150 ${10 + i * 48} -10`, mix(cover, '#ffffff', 0.2), 6, 'opacity=".6"')) + many(8, (i) => line(`M-10 ${20 + i * 40}Q200 ${46 + i * 40} 410 ${14 + i * 40}`, mix(cover, '#000000', 0.18), 3, 'opacity=".5"')) + path('M0 0H400V60Q300 96 190 74T0 88Z', '#f6efe2', 'opacity=".92"') + `<g transform="rotate(${t.between(-12, 10)} 210 170)">${curled(212, 172, t.between(1.15, 1.4), FUR)}</g>`;
  },
  cake(t) {
    const icing = t.pick(['#f6dfe0', '#fbf3e2', '#5b3a2c']);
    const sponge = t.pick(['#d9a566', '#8a5638']);
    return rect(0, 0, 400, 300, t.pick(['#3a2a34', '#2c3342', '#4a3428'])) + many(24, () => circle(t.between(0, 400), t.between(0, 170), t.between(5, 19), t.pick(['#ffcf7d', '#f5956b', '#fff0c4']), `opacity="${t.between(0.12, 0.4)}"`)) + rect(0, 226, 400, 74, '#8d6a4d') + shadow(200, 246, 140, 14) + oval(200, 240, 132, 15, '#f3eee3') + rect(108, 142, 184, 94, sponge, 'rx="8"') + rect(108, 184, 184, 9, icing)
      + path(`M104 150Q104 126 124 126H276Q296 126 296 150V160Q290 176 280 162T256 166T232 160T206 172T180 160T154 168T130 160T104 162Z`, icing) + many(9, (i) => circle(122 + i * 19.5, 126, 7, i % 2 ? '#c8374a' : mix(icing, '#ffffff', 0.5)))
      + many(t.pick([3, 5]), (i) => { const x = 140 + i * 30; return rect(x - 3, 84, 6, 38, ['#7fb3c8', '#f0b64e', '#e58a8a', '#9cc08a', '#b79bd0'][i], 'rx="2"') + circle(x, 72, 20, '#ffd37a', 'opacity=".28"') + path(`M${x} 60q8 11 0 21q-8 -10 0 -21Z`, '#ffb53d') + path(`M${x} 69q4 6 0 11q-4 -5 0 -11Z`, '#fff6d6'); });
  },
  park(t) {
    const light = t.pick(['day', 'day', 'dawn']);
    const green = t.pick(['#5f9458', '#7a9c4e', '#4d8263']);
    return sky(light) + sun(t.between(60, 340), 46, 15, SKIES[light][2]) + cloud(t.between(60, 340), 74, 1.2) + ridge(t, 186, 40, mix(green, SKIES[light][1], 0.55)) + path('M0 186Q200 164 400 190V300H0Z', mix(green, '#ffffff', 0.18)) + path('M176 300Q250 236 206 206T232 180L240 180Q226 194 250 212T290 300Z', '#e6d5b0')
      + tree(t, t.between(40, 80), 226, 1.5, green) + tree(t, t.between(300, 340), 214, 1.25, mix(green, '#e0a040', 0.25)) + tree(t, t.between(126, 150), 196, 0.7, green) + many(40, () => { const x = t.between(0, 400); const y = t.between(236, 296); return line(`M${x} ${y}l2 -7`, mix(green, '#000000', 0.2), 1.4); }) + many(18, () => circle(t.between(0, 160), t.between(244, 296), 2.4, t.pick(['#fff', '#f2c14e', '#e58a8a'])))
      + (t.chance(0.5) ? rect(300, 232, 62, 5, '#7b5237') + rect(300, 222, 62, 5, '#8d6142') + rect(305, 236, 4, 15, '#3b3531') + rect(353, 236, 4, 15, '#3b3531') : '');
  },
  rain(t) {
    return fade('sky', '#46566a', '#8593a0') + rect(0, 0, 400, 300, 'url(#sky)') + buildings(t, 300, 60, 190, '#3b4859', '#ffd58a', 0.2) + many(16, () => circle(t.between(10, 390), t.between(110, 280), t.between(9, 24), t.pick(['#ffd58a', '#f0905c', '#d95b52', '#9cc4e6']), `opacity="${t.between(0.2, 0.5)}"`)) + rect(0, 0, 400, 300, '#8c9aa8', 'opacity=".25"')
      + many(95, () => { const [x, y, r] = [t.between(0, 400), t.between(0, 290), t.between(1.2, 5)]; return oval(x, y, r, r * 1.25, '#dfeaf0', 'opacity=".55"') + circle(x - r * 0.3, y - r * 0.4, r * 0.35, '#fff', 'opacity=".9"'); }) + many(13, () => { const [x, y] = [t.between(10, 390), t.between(0, 200)]; const h = t.between(30, 90); return line(`M${x} ${y}q${t.between(-4, 4)} ${h / 2} 0 ${h}`, '#e6eff4', 2, 'opacity=".4"') + oval(x, y + h, 3.4, 5, '#eef5f8', 'opacity=".8"'); });
  },
  gate(t) {
    const light = t.pick(['dawn', 'grey', 'day']);
    const red = '#c9472f';
    const gate = (y, s) => { const x = 200; return rect(x - 62 * s, y - 128 * s, 13 * s, 128 * s, red) + rect(x + 49 * s, y - 128 * s, 13 * s, 128 * s, red) + rect(x - 65 * s, y - 9 * s, 19 * s, 9 * s, '#2c2523') + rect(x + 46 * s, y - 9 * s, 19 * s, 9 * s, '#2c2523') + rect(x - 76 * s, y - 104 * s, 152 * s, 9 * s, red) + path(`M${x - 98 * s} ${y - 147 * s}Q${x} ${y - 128 * s} ${x + 98 * s} ${y - 147 * s}L${x + 92 * s} ${y - 128 * s}Q${x} ${y - 114 * s} ${x - 92 * s} ${y - 128 * s}Z`, red) + path(`M${x - 98 * s} ${y - 147 * s}Q${x} ${y - 128 * s} ${x + 98 * s} ${y - 147 * s}l${2 * s} ${-7 * s}Q${x} ${y - 137 * s} ${x - 100 * s} ${y - 154 * s}Z`, '#2c2523') + rect(x - 7 * s, y - 126 * s, 14 * s, 24 * s, '#2c2523'); };
    return sky(light) + ridge(t, 170, 90, mix('#3f6250', SKIES[light][1], 0.6)) + ridge(t, 204, 70, mix('#3f6250', SKIES[light][1], 0.35)) + many(12, (i) => circle(i * 36, t.between(184, 216), t.between(26, 40), mix('#35583f', '#ffffff', t.between(0, 0.12)))) + path('M0 226H400V300H0Z', '#71805f') + path('M168 212H232L320 300H80Z', '#cfc6b3') + many(6, (i) => rect(166 - i * 14, 220 + i * 13, 68 + i * 28, 2.4, '#a69c88')) + gate(222, 0.62) + gate(244, 1.02) + gate(286, 1.72);
  },
  train(t) {
    const light = t.pick(['day', 'dawn', 'dusk']);
    const green = { day: '#6d9a58', dawn: '#93a06b', dusk: '#454a66' }[light];
    return sky(light) + cloud(t.between(80, 200), 80, 1.4) + ridge(t, 160, 70, mix(green, SKIES[light][1], 0.6)) + ridge(t, 186, 40, mix(green, SKIES[light][1], 0.3)) + many(6, (i) => path(`M0 ${188 + i * 12}H400V${201 + i * 12}H0Z`, mix(green, i % 2 ? '#e9d27c' : '#ffffff', 0.1 + i * 0.03))) + many(4, () => rect(t.between(0, 380), 90, 4, 130, '#3e4048', 'opacity=".45"'))
      + `<path d="M-10 -10H410V310H-10ZM62 34Q40 34 40 56V208Q40 230 62 230H338Q360 230 360 208V56Q360 34 338 34Z" fill="#e8e3d8" fill-rule="evenodd"/><rect x="40" y="34" width="320" height="196" rx="22" fill="none" stroke="#a9a397" stroke-width="4"/>` + rect(0, 246, 400, 54, '#bfb6a5') + rect(90, 240, 150, 12, '#f7f2e8', 'rx="4"') + path('M280 246h34l-4 -44h-26Z', '#3f7d6a') + rect(277, 197, 40, 7, '#f7f2e8', 'rx="3"') + path('M104 240l10 -26h72l10 26Z', '#c9543f') + rect(112, 210, 76, 8, '#e9b44c', 'rx="3"') + path('M60 50L140 50L70 180Z', '#fff', 'opacity=".12"');
  },
  pottery(t) {
    const wall = t.pick(['#d9cdb8', '#b8bfae', '#cdb5a2']);
    const shelf = (y, s) => many(3, (i) => (t.chance(0.72) ? bowl : vase)(72 + i * 126 + t.between(-10, 10), y, s * t.between(1.15, 1.6), t.pick(CLAY)));
    return rect(0, 0, 400, 300, wall) + path('M0 0H170L60 300H0Z', '#fff', 'opacity=".14"') + shelf(128, 1) + rect(0, 128, 400, 13, '#8a6345') + rect(0, 141, 400, 8, '#000', 'opacity=".14"') + shelf(262, 1.15) + rect(0, 262, 400, 14, '#8a6345') + rect(0, 276, 400, 9, '#000', 'opacity=".14"');
  },
  books(t) {
    let y = 236;
    const stack = many(t.pick([4, 5, 6]), () => { const w = t.between(120, 168); const h = t.between(17, 28); y -= h; const x = 128 + t.between(-14, 14); const c = t.pick(['#3f6474', '#b3523f', '#d9a441', '#6d7f56', '#74506b', '#e2d6bd', '#2f3a48']); return rect(x, y, w, h, c, 'rx="3"') + rect(x + 14, y + 4, 4, h - 8, '#fff', 'opacity=".5"') + rect(x + 34, y + h / 2 - 1.5, w * 0.4, 3, '#fff', 'opacity=".45"'); });
    return rect(0, 0, 400, 300, t.pick(['#54473f', '#3f4a4d', '#5d4a4a'])) + circle(312, 96, 190, '#ffcf7d', 'opacity=".14"') + circle(312, 96, 110, '#ffcf7d', 'opacity=".2"') + rect(0, 234, 400, 66, '#94694a') + shadow(206, 240, 110, 8) + stack + line('M312 234V126', '#2c2724', 5) + oval(312, 235, 30, 5, '#2c2724') + path('M278 128L294 72H330L346 128Z', '#f8dfa6') + shadow(66, 238, 30, 5) + rect(42, 194, 46, 44, '#e9e1d0', 'rx="7"') + `<path d="M43 204h-9q-10 0 -10 11t10 11h9" fill="none" stroke="#e9e1d0" stroke-width="6"/>` + line('M56 184q-6 -10 0 -18t0 -18M72 184q-6 -10 0 -18t0 -18', '#fff', 2.4, 'opacity=".35"');
  },
  plants(t) {
    return rect(0, 0, 400, 300, t.pick(['#e6dcc6', '#cfd8cc', '#e3c9b6'])) + path('M80 0H250L150 300H-20Z', '#fff', 'opacity=".28"') + path('M290 0H350L250 300H190Z', '#fff', 'opacity=".28"') + rect(0, 246, 400, 54, '#a97c57') + rect(0, 246, 400, 5, '#c39670')
      + [78, 200, 322].map((x, i) => { const s = [1.35, 1.8, 1.25][i] * t.between(0.9, 1.05); const y = 256 + (i === 1 ? 14 : 0); return pot(x, y, s, t.pick(['#b9674a', '#e9e0cf', '#5b7f8f', '#c99a5b'])) + leafy(t, x, y - 39 * s, s * 1.25, t.pick(['#4d7f55', '#6c9457', '#38705d'])); }).join('');
  },
  road(t) {
    const light = t.pick(['dawn', 'dawn', 'day', 'grey']);
    const green = '#6a8a5a';
    return sky(light) + sun(200, 132, 19, SKIES[light][2]) + ridge(t, 172, 34, mix(green, SKIES[light][1], 0.6)) + path('M0 170H400V300H0Z', mix(green, SKIES[light][1], 0.12)) + path('M192 170H208L330 300H70Z', '#7d7a78') + many(5, (i) => { const y = 180 + i * i * 6 + i * 4; const s = (y - 165) / 135; return path(`M${200 - 3 * s} ${y}h${6 * s}l${2 * s} ${15 * s}h${-10 * s}Z`, '#fff', 'opacity=".8"'); })
      + [0.45, 0.75, 1.25, 2].map((s, i) => tree(t, 172 - i * i * 11 - i * 12, 178 + i * 24, s, green) + tree(t, 228 + i * i * 11 + i * 12, 178 + i * 24, s, green)).join('') + (t.chance(0.5) ? person(t.between(190, 212), 222, 0.8, t.pick(['#d9614c', '#e6ad43', '#3b7f8c'])) : '');
  },
  wedding(t) {
    const petals = ['#f4c6c4', '#fbeee6', '#e58a8a', '#f2d49b'];
    return fade('sky', '#e8b9a0', '#f8e8d2') + rect(0, 0, 400, 300, 'url(#sky)') + many(10, (i) => circle(i * 44, t.between(150, 180), t.between(30, 48), mix('#6b8a62', '#ffffff', t.between(0.05, 0.25)))) + path('M0 196H400V300H0Z', '#8daa72') + path('M182 206H218L268 300H132Z', '#fbf4e8')
      + line('M0 36Q100 88 200 40T400 40M0 74Q90 116 180 78', '#5b4a42', 1.4) + many(18, (i) => { const x = 10 + i * 22.5; const y = x < 200 ? 38 + 26 * Math.sin((x / 200) * Math.PI) : 40 + 1 * Math.sin((x / 200) * Math.PI); return circle(x, y + 5, 10, '#ffd37a', 'opacity=".35"') + circle(x, y + 5, 3.6, '#fff1c4'); })
      + line('M128 212V128Q128 74 200 74T272 128V212', '#a88460', 7) + many(58, (i) => { const a = Math.PI + (i / 57) * Math.PI; const isSide = i % 4 === 0; const x = isSide ? (i % 8 ? 128 : 272) : 200 + Math.cos(a) * 72; const y = isSide ? 128 + i * 1.2 : 128 + Math.sin(a) * 54; return circle(x + t.between(-7, 7), y + t.between(-7, 7), t.between(4, 9), i % 5 ? t.pick(petals) : '#6b8a62'); })
      + [[56, 1], [96, 0.8], [344, 1], [304, 0.8]].map(([x, s]) => rect(x - 13 * s, 226, 26 * s, 26 * s, '#fffaf2', 'rx="3"') + rect(x - 12 * s, 250, 3, 20 * s, '#fffaf2') + rect(x + 9 * s, 250, 3, 20 * s, '#fffaf2')).join('') + person(184, 214, 1.15, '#2f3c52') + person(214, 214, 1.15, '#fffaf4') + path('M202 214Q206 186 214 176T228 214Z', '#fffaf4') + many(26, () => circle(t.between(130, 270), t.between(222, 296), 2.4, t.pick(petals)));
  },
  lanterns(t) {
    const string = (y, n, s) => line(`M-5 ${y}Q200 ${y + 46 * s} 405 ${y}`, '#17121c', 1.6) + many(n, (i) => { const x = (i + 0.5) * (400 / n); const top = y + 46 * s * 2 * (x / 400) * (1 - x / 400) + 3; const c = t.pick(['#f0903c', '#e65a3e', '#f6b94c']); return circle(x, top + 15 * s, 30 * s, c, 'opacity=".22"') + oval(x, top + 15 * s, 12 * s, 14 * s, c) + oval(x, top + 15 * s, 5 * s, 13 * s, '#fff0c0', 'opacity=".55"') + rect(x - 5 * s, top, 10 * s, 3 * s, '#3a1f1c') + rect(x - 5 * s, top + 27 * s, 10 * s, 3 * s, '#3a1f1c'); });
    return fade('sky', '#1d1b3a', '#6a3d5a') + rect(0, 0, 400, 300, 'url(#sky)') + stars(t, 22, 90) + string(8, 9, 0.75) + string(46, 7, 1.05) + rect(0, 246, 400, 54, '#3a2b38')
      + many(3, (i) => { const x = i * 138 - 8; const c = t.pick(['#c9543f', '#3b7f8c', '#d9a441']); return rect(x + 8, 164, 112, 90, '#2b2030') + rect(x + 14, 176, 100, 40, '#ffce7a', 'opacity=".9"') + rect(x + 8, 214, 112, 40, '#7b4e3a') + many(6, (j) => path(`M${x + j * 21.4} 150h21.4v22q-10.7 11 -21.4 0Z`, j % 2 ? '#fbf1de' : c)) + many(5, () => circle(x + t.between(22, 106), 210, 6, t.pick(['#d9614c', '#f0b64e', '#7fa05a']))); })
      + many(5, (i) => person(46 + i * 76 + t.between(-16, 16), 288, t.between(1.1, 1.4), t.pick(['#2d3550', '#7a3d4a', '#c98f52', '#3f6b6a'])));
  },
  wing(t) {
    const light = t.pick(['day', 'dawn', 'dusk']);
    return sky(light) + sun(t.between(230, 320), 88, 15, SKIES[light][2]) + many(15, () => cloud(t.between(0, 400), t.between(178, 290), t.between(1.2, 2.6), mix('#ffffff', SKIES[light][1], 0.25), 0.85)) + path('M40 300L262 152L280 150L286 158L190 300Z', '#dfe3e6') + path('M120 300L268 158L286 158L190 300Z', '#b7bec5') + path('M262 152L276 116L286 116L286 158Z', '#c9543f')
      + `<path d="M-10 -10H410V310H-10ZM150 16Q82 16 82 90V212Q82 286 150 286H250Q318 286 318 212V90Q318 16 250 16Z" fill="#e9e6e0" fill-rule="evenodd"/><path d="M150 16Q82 16 82 90V212Q82 286 150 286H250Q318 286 318 212V90Q318 16 250 16Z" fill="none" stroke="#bdb8ae" stroke-width="8"/>`;
  },
  boxes(t) {
    const box = (x, y, w, h) => { const c = t.pick(['#c89b67', '#b98a57', '#d3aa78']); return shadow(x + w / 2, y, w / 2 + 6, 5) + rect(x, y - h, w, h, c) + rect(x, y - h, w, 7, mix(c, '#000000', 0.12)) + rect(x + w / 2 - 6, y - h, 12, h * 0.42, '#e9d7b0') + rect(x + 9, y - 22, w * 0.3, 10, '#8a6440', 'opacity=".5"'); };
    return rect(0, 0, 400, 300, t.pick(['#ece4d3', '#dfe3d8', '#ead8cb'])) + rect(0, 214, 400, 86, '#b98d63') + many(4, (i) => rect(0, 230 + i * 20, 400, 1.6, '#9c7450')) + rect(0, 206, 400, 9, '#fffaf0') + `<svg x="216" y="26" width="120" height="120" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${sky('day')}${cloud(200, 110, 2)}</svg><rect x="216" y="26" width="120" height="120" fill="none" stroke="#fffaf0" stroke-width="9"/>` + rect(273, 26, 6, 120, '#fffaf0') + path('M216 300L236 214H330L390 300Z', '#fff', 'opacity=".22"')
      + box(50, 246, 104, 78) + box(68, 168, 74, 56) + box(168, 258, 88, 66) + box(t.between(272, 296), 250, 82, 88) + pot(206, 192, 0.7, '#b9674a') + leafy(t, 206, 165, 0.8, '#4d7f55');
  },
  toast(t) {
    const plate = t.pick(['#f6f1e6', '#7da0ab', '#e6c3b2']);
    return table(t, t.pick(['#d9cdb8', '#a8764b', '#8a9a92'])) + oval(206, 160, 122, 118, '#000', 'opacity=".2"') + circle(200, 150, 120, plate) + circle(200, 150, 92, mix(plate, '#ffffff', 0.35)) + path('M132 118Q116 84 152 80H214Q250 84 234 118V190Q234 198 226 198H140Q132 198 132 190Z', '#b0713a', 'transform="rotate(-10 183 140)"') + path('M139 119Q126 90 153 87H213Q240 90 227 119V186Q227 191 222 191H144Q139 191 139 186Z', '#edc486', 'transform="rotate(-10 183 140)"')
      + path('M150 136q-4 -30 26 -30q24 -12 38 10q18 14 4 32q-4 24 -30 20q-32 8 -38 -32Z', '#fffdf6') + circle(184, 138, 15, '#f5ab2e') + circle(179, 133, 4, '#ffe2a0') + many(4, (i) => { const [x, y] = [240 + (i % 2) * 24, 166 + Math.floor(i / 2) * 22]; return circle(x, y, 12, '#d2452f') + circle(x - 3, y - 4, 3, '#f59a86'); }) + many(4, (i) => path(`M${176 + i * 14} 214q10 -20 24 -4q-8 16 -24 4Z`, i % 2 ? '#5b9b5a' : '#7fb568')) + many(14, () => circle(t.between(160, 212), t.between(112, 162), 1.1, '#3c3330'))
      + rect(346, 80, 7, 150, '#cfd3d6', 'rx="3"') + rect(340, 70, 19, 56, '#cfd3d6', 'rx="6"') + many(3, (i) => rect(344 + i * 5, 62, 2, 42, mix('#d9cdb8', '#000000', 0.2)));
  },
  desk(t) {
    const glow = t.pick(['#f6f1e6', '#26333f']);
    return rect(0, 0, 400, 300, t.pick(['#c9d0c6', '#d9c9b4', '#4b5560'])) + rect(0, 204, 400, 96, '#a97c57') + rect(0, 204, 400, 5, '#c39670') + many(5, (i) => rect(38 + (i % 3) * 34, 36 + Math.floor(i / 3) * 36, 27, 27, ['#f2d16b', '#f0a58f', '#a9cfae', '#f2d16b', '#a9c6df'][i], `transform="rotate(${t.between(-6, 6)} ${50 + (i % 3) * 34} ${50 + Math.floor(i / 3) * 36})"`))
      + shadow(210, 246, 118, 9) + rect(126, 96, 168, 112, '#3a3f45', 'rx="8"') + rect(134, 104, 152, 96, glow) + rect(146, 116, 60, 72, t.pick(['#c9543f', '#3b7f8c', '#d9a441'])) + circle(176, 142, 17, '#fff', 'opacity=".8"') + many(5, (i) => rect(216, 118 + i * 14, t.between(26, 58), 5, mix(glow, '#8a8a8a', 0.55))) + path('M106 212H314L330 240Q330 246 322 246H98Q90 246 90 240Z', '#c5c9cc') + many(3, (i) => rect(122 - i * 4, 216 + i * 7, 176 + i * 8, 4.6, '#8f959a', 'rx="1"'))
      + shadow(358, 246, 22, 4) + rect(340, 208, 36, 38, '#b9674a', 'rx="6"') + pot(58, 240, 0.75, '#e9e0cf') + leafy(t, 58, 211, 0.75, '#4d7f55') + line(`M24 274l${t.between(50, 74)} -7`, '#e6ad43', 5);
  },
  flowers(t) {
    const colours = t.pick([['#e58a8a', '#f4c6c4'], ['#f2c14e', '#fbe3a0'], ['#b79bd0', '#e0cfec'], ['#fbf4ec', '#e9dccb'], ['#d9614c', '#f0a08c']]);
    const flower = (x, y, r, a) => many(8, (i) => oval(x, y - r * 0.62, r * 0.3, r * 0.52, colours[i % 2], `transform="rotate(${a + i * 45} ${x} ${y})"`)) + circle(x, y, r * 0.28, '#e0a02e') + circle(x - r * 0.05, y - r * 0.06, r * 0.17, '#f3c75c');
    return fade('sky', '#8fae7c', '#39583f') + rect(0, 0, 400, 300, 'url(#sky)') + many(26, () => circle(t.between(0, 400), t.between(0, 300), t.between(16, 44), t.pick(['#a9c48c', '#50744c', '#d9e0a8', colours[1]]), `opacity="${t.between(0.12, 0.34)}"`))
      + [[110, 120, 58], [262, 96, 70], [194, 206, 78], [336, 214, 52], [54, 236, 46]].map(([x, y, r]) => line(`M${x} ${y}Q${x + 14} ${y + 90} ${x - 8} 310`, '#3d6a43', 5) + path(`M${x + 4} ${y + r + 24}q34 -26 52 -4q-24 22 -52 4Z`, '#578a56') + flower(x + t.between(-10, 10), y + t.between(-8, 8), r, t.between(0, 45))).join('');
  },
  gallery(t) {
    const wall = t.pick(['#1f5673', '#efe9dc', '#efe9dc', '#7f3b34']);
    const art = (x, y, w, h) => rect(x + 3, y + 4, w, h, '#000', 'opacity=".2"') + rect(x, y, w, h, t.pick(['#c39a5b', '#2c2724', '#fbf6ec'])) + `<svg x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" viewBox="0 0 100 100" preserveAspectRatio="none">${rect(0, 0, 100, 100, t.pick(['#dfe6e4', '#f0d9b8', '#29384a', '#d9a08a']))}${circle(t.between(20, 80), t.between(18, 46), t.between(10, 20), t.pick(['#d9614c', '#f0b64e', '#fff6df']))}${path(`M0 ${t.between(50, 70)}Q30 ${t.between(34, 60)} 60 ${t.between(54, 72)}T100 60V100H0Z`, t.pick(['#3b7f8c', '#4f6b4a', '#5b4a6b']))}${path(`M0 ${t.between(76, 86)}Q50 66 100 82V100H0Z`, t.pick(['#1f3b47', '#c98f52', '#2f4a3a']))}</svg>`;
    return rect(0, 0, 400, 300, wall) + rect(0, 0, 400, 20, '#2c2a29') + many(4, (i) => path(`M${46 + i * 102} 18l-44 200h88Z`, '#fff', 'opacity=".09"') + rect(40 + i * 102, 14, 12, 12, '#111')) + rect(0, 218, 400, 82, '#b08a64') + rect(0, 214, 400, 6, mix(wall, '#000000', 0.3)) + art(34, 62, 92, 112) + art(150, 48, 128, 126) + art(304, 70, 72, 92) + rect(132, 134, 11, 15, '#fffdf8') + rect(284, 134, 11, 15, '#fffdf8')
      + person(t.between(90, 150), 276, 1.7, t.pick(['#3b7f8c', '#d9a441', '#6b4a5e'])) + person(t.between(180, 216), 270, 1.55, t.pick(['#c9543f', '#4b5b46', '#2f3c52'])) + (t.chance(0.6) ? person(t.between(236, 262), 272, 1.05, '#e6ad43') : '');
  },
  window(t) {
    const light = t.pick(['day', 'dawn', 'dawn']);
    return rect(0, 0, 400, 300, t.pick(['#ece4d3', '#dbd2c0'])) + `<svg x="66" y="20" width="268" height="206" viewBox="0 0 268 206">${sky(light)}${cloud(70, 44, 1.1)}${line('M176 210Q168 130 184 70M178 140Q140 110 112 100M180 116Q214 96 246 92', '#5b4636', 8)}${many(34, () => circle(t.between(80, 268), t.between(20, 124), t.between(11, 21), mix('#6d9a58', t.pick(['#ffffff', '#24452f']), t.between(0, 0.3)), 'opacity=".92"'))}</svg>`
      + `<rect x="66" y="20" width="268" height="206" fill="none" stroke="#fffaf2" stroke-width="12"/>` + rect(196, 20, 8, 206, '#fffaf2') + rect(66, 118, 268, 7, '#fffaf2') + path('M26 0H76Q88 120 56 250H20Z', '#d9b99a') + path('M374 0H324Q312 120 344 250H380Z', '#d9b99a') + rect(20, 224, 360, 15, '#fffdf8') + bowl(136, 225, 0.95, '#4f7f97') + pot(278, 226, 0.8, '#b9674a') + leafy(t, 278, 196, 0.8, '#4d7f55') + path('M60 300L110 240H330L390 300Z', '#fff', 'opacity=".25"');
  },
};

export const SCENE_NAMES = Object.keys(SCENES);

// A photo's name says what is on it: "drawn-beach-12", or "drawn-beach-12-small" for the small one.
export const readName = (id) => {
  const [, scene, seed, small] = id.match(/^drawn-([a-z]+)-(\d+)(-small)?$/) ?? [];
  return scene in SCENES ? { scene, seed: Number(seed), isSmall: Boolean(small) } : null;
};

export function picture(scene, seed, width, height) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${SCENES[scene](toolsFor(seed))}`
    + '<radialGradient id="edge" r=".75"><stop offset=".6" stop-opacity="0"/><stop offset="1" stop-opacity=".28"/></radialGradient><rect width="400" height="300" fill="url(#edge)"/></svg>';
}
