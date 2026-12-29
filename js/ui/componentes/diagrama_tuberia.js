// Diagrama de tubería animado (vista «Tubería» de Ciclo en curso). Solo lectura.
// Lo mueve el estado del simulador: salidas, entradas de suministro y sensores.
// Los pulsos de vapor duran muy poco con la demo acelerada: un tramo o una válvula se
// mantiene encendido SOSTEN_MS después de la última orden para que se alcance a ver.
//
// crearDiagramaTuberia({pantallaCompleta = false, alAmpliar, alCerrar})
//   -> {el, extra, ranuraTitulo, fijar(estado), fijarVisible(bool), destruir()}
import { h, observarTamano } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { loc, mascara } from './_ciclo_util.js';
import { abrirPanelModal } from './_panel_modal.js';

const SOSTEN_MS = 800, CUADRO_MS = 33, ZOOM_MAX = 5;
const EMPAQUE_SELLADO = 300, EMPAQUE_LIBERADO = 30;

const FLUIDOS = () => ({ steam: loc({ es: 'Vapor', en: 'Steam' }), exh: loc({ es: 'Escape y condensado', en: 'Exhaust, condensate' }),
  cold: loc({ es: 'Vapor enfriado', en: 'Cooled steam' }), air: loc({ es: 'Aire comprimido', en: 'Compressed air' }),
  atm: loc({ es: 'Aire filtrado', en: 'Filtered air' }), water: loc({ es: 'Agua', en: 'Water' }) });

// clave: [nombre es, nombre en, puerto, rótulo es (líneas), rótulo en, apaisado [x, y, vertical, lado], vertical [x, y, lado]]
const VALVULAS = {
  vapor_chaqueta: ['Vapor chaqueta', 'Jacket steam', 3, ['Vapor chaqueta'], ['Jacket steam'], [245, 220, 0, 'h']],
  vapor_camara: ['Vapor cámara', 'Chamber steam', 4, ['Vapor cámara'], ['Chamber steam'], [590, 150, 0, 'arriba']],
  descompresion_rapida: ['Descompresión rápida', 'Fast exhaust', 5, ['Desc. rápida'], ['Fast exhaust'], [690, 634, 0, 'h'], [690, 668]],
  descompresion_lenta: ['Descompresión lenta', 'Slow exhaust', 6, ['Desc. lenta'], ['Slow exhaust'], [690, 688, 0, 'h'], [690, 735]],
  descompresion_chaqueta: ['Descompresión chaqueta', 'Jacket exhaust', 7, ['Desc.', 'chaqueta'], ['Jacket', 'exhaust'], [450, 590, 1, 'd'], [450, 600]],
  vacio_camara: ['Vacío cámara', 'Chamber vacuum', 8, ['Vacío cámara'], ['Chamber vac.'], [690, 582, 0, 'h'], [690, 600]],
  aire_comprimido_camara: ['Aire comprimido', 'Compressed air', 14, ['Aire comprimido'], ['Compressed air'], [235, 60, 0, 'h']],
  aire_atmosferico_camara: ['Aire atmosférico', 'Atmospheric air', 15, ['Aire atmosférico'], ['Atmospheric air'], [250, 140, 0, 'h']],
  agua_chaqueta: ['Agua chaqueta', 'Jacket water', 16, ['Agua', 'chaqueta'], ['Jacket', 'water'], [370, 605, 1, 'l'], [370, 905]],
  agua_intercambiador: ['Agua intercambiador', 'Exchanger water', 17, ['Agua', 'intercamb.'], ['Exch.', 'water'], [934, 677, 1, 'd'], [804, 1265, 'l']],
  agua_bomba: ['Agua bomba', 'Pump water', 18, ['Agua bomba'], ['Pump water'], [1222, 742, 0, 't'], [614, 1318]],
};
const BOMBA = ['Bomba de vacío', 'Vacuum pump', 19];

// Tramos: [fluido, trazo, circula(s), con presión quieta(s), orden de llenado, trazo que cruza por encima]
const si = () => true, no = () => false;
const VC = (s) => s.on('vapor_chaqueta') && s.vapor, VK = (s) => s.on('vapor_camara'), PJ = (s) => s.pj > 115;
const HV = (s) => s.vapor, HA = (s) => s.aire;
const AC = (s) => s.on('agua_chaqueta'), AI = (s) => s.on('agua_intercambiador'), AB = (s) => s.on('agua_bomba');
const VA = (s) => s.on('vacio_camara'), BV = (s) => s.on('bomba_vacio'), DR = (s) => s.on('descompresion_rapida');
const DL = (s) => s.on('descompresion_lenta'), DJ = (s) => s.on('descompresion_chaqueta');
const CO = (s) => s.on('aire_comprimido_camara') && s.aire, AT = (s) => s.on('aire_atmosferico_camara');
const COMUNES = [
  ['steam', 'M125 220H245', VC, HV, 0], ['steam', 'M245 220H370', VC, PJ, 1], ['steam', 'M370 220H500V253', VC, PJ, 2],
  ['steam', 'M430 229V253', VC, PJ, 3], ['steam', 'M530 262V150H590', VK, PJ, 0], ['steam', 'M590 150H650V290', VK, no, 1],
  ['air', 'M125 60H235', CO, HA, 0], ['air', 'M235 60H705V290', CO, no, 1],
  ['atm', 'M125 140H250', AT, no, 0], ['atm', 'M250 140H425V60H705V290', AT, no, 1]];
const APAISADO = [...COMUNES,
  ['steam', 'M600 500V582H690', VA, no, 0], ['steam', 'M690 582H834V240H882', VA, no, 1],
  ['vac', 'M950 447H984V300H1010', (s) => VA(s) && BV(s), no, 3], ['exh', 'M1040 330V576', BV, no, 3],
  ['exh', 'M600 500V634H690', DR, no, 0], ['exh', 'M600 500V688H690', DL, no, 0],
  ['exh', 'M690 688H820V634H829', DL, no, 1], ['exh', 'M690 634H829', DR, no, 1],
  ['exh', 'M450 530V590', DJ, no, 0], ['exh', 'M450 590V648', DJ, no, 1],
  ['water', 'M125 768H370', (s) => AC(s) || AI(s), si, 0], ['water', 'M370 768H934', AI, si, 0],
  ['water', 'M934 768H1064V718H1088', no, si, 1], ['water', 'M1186 742H1222', AB, si, 0],
  ['water', 'M370 768V605', AC, si, 1], ['water', 'M370 605V220', AC, no, 2], ['water', 'M370 220H500V253', AC, no, 3],
  ['water', 'M430 229V253', AC, no, 4], ['water', 'M934 768V677', AI, si, 1], ['water', 'M934 677V462', AI, no, 2],
  ['water', 'M896 462V728H508', AI, no, 3], ['water', 'M1222 742H1256V300H1070', AB, no, 1],
  ['exh', 'M827 634H866C886 634 886 602 915 602S944 634 964 634H970', (s) => DR(s) || DL(s), no, 2,
    'M860 634H866C886 634 886 602 915 602S944 634 964 634H968']];
const VERTICAL = [...COMUNES,
  ['steam', 'M600 500V600H690', VA, no, 0], ['steam', 'M690 600H868V880H832', VA, no, 1],
  ['vac', 'M734 1154H697V900H670', (s) => VA(s) && BV(s), no, 3], ['exh', 'M622 925V995H602', BV, no, 3],
  ['exh', 'M600 500V668H690', DR, no, 0], ['exh', 'M600 500V735H690', DL, no, 0],
  ['exh', 'M690 668H816V737', DR, no, 1], ['exh', 'M690 735H816V790H520V962', DL, no, 1], ['exh', 'M816 733V790H520V962', DR, no, 2],
  ['exh', 'M450 530V600', DJ, no, 0], ['exh', 'M450 600V1148', DJ, no, 1],
  ['water', 'M125 1360H370', (s) => AC(s) || AI(s), si, 0], ['water', 'M370 1360H654', AI, si, 0], ['water', 'M654 1360H804V1265', AI, si, 1],
  ['water', 'M370 1360V905', AC, si, 1], ['water', 'M370 905V220', AC, no, 2], ['water', 'M370 220H500V253', AC, no, 3],
  ['water', 'M430 229V253', AC, no, 4], ['water', 'M804 1265V1184', AI, no, 2], ['water', 'M426 1360V1290H448', no, si, 1],
  ['water', 'M574 1318H614', AB, si, 0], ['water', 'M614 1318H654V925', AB, no, 1],
  ['water', 'M754 1184V1225H690C674 1225 674 1195 654 1195S634 1225 618 1225H508', AI, no, 3,
    'M692 1225H690C674 1225 674 1195 654 1195S634 1225 618 1225H616']];

// Intercambiador: color del vapor de caliente a frío. Sale de las salidas, no de una temperatura medida.
const TONOS = [[232, 72, 40], [226, 92, 84], [180, 112, 176], [122, 142, 214], [84, 182, 228]];
const tono = (x) => { const v = Math.max(0, Math.min(1, x)) * 4, a = Math.min(3, Math.floor(v)), q = v - a;
  return `rgb(${TONOS[a].map((c, j) => Math.round(c + (TONOS[a + 1][j] - c) * q))})`; };
const HX_INI = 112, HX_FIN = 446, N_PUNTOS = 22, N_HX = 26;
let recorridoHx = null;   // 201 puntos del serpentín entre deflectores
function recorrido() {
  if (recorridoHx) return recorridoHx;
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', 'M90 112H188Q196 112 196 124V150Q196 162 184 162H116Q104 162 104 174V210Q104 222 116 222H184Q196 222 196 234V270Q196 282 184 282H116Q104 282 104 294V330Q104 342 116 342H184Q196 342 196 354V390Q196 402 184 402H116Q104 402 104 414V428Q104 446 116 446H210');
  const largo = p.getTotalLength();
  recorridoHx = Array.from({ length: 201 }, (_, i) => { const q = p.getPointAtLength(largo * i / 200); return [q.x, q.y]; });
  return recorridoHx;
}
const lim = (a, b, q) => (a < b ? Math.min(b, a + q) : Math.max(b, a - q));
let serieIds = 0;

/** Marcado SVG de una de las dos distribuciones. u = prefijo de ids (hay dos instancias a la vez). */
function dibujo(L, u, T) {
  const texto = (x, y, s, c = '', ancla = '') => `<text x="${x}" y="${y}" class="${c}"${ancla ? ` text-anchor="${ancla}"` : ''}>${s}</text>`;
  const entrada = (y, s) => `<g><path class="ficha" d="M12 ${y - 22}h95l18 22-18 22h-95z"/>${texto(62, y + 6, s, 't17', 'middle')}</g>`;
  const conCarga = loc({ es: 'con la carga', en: 'with the load' });
  const drenaje = (x, y, n, s, extra = '') => { const b = y + (extra ? 92 : 70);
    return `<g text-anchor="middle"><path class="ficha" d="M${x + 6} ${y}H${x + 114}Q${x + 120} ${y} ${x + 120} ${y + 6}V${b}L${x + 60} ${b + 15}L${x} ${b}V${y + 6}Q${x} ${y} ${x + 6} ${y}Z" stroke-linejoin="round"/>${
      texto(x + 60, y + 22, `${loc({ es: 'Drenaje', en: 'Drain' })} ${n}`, 't17')}${texto(x + 60, y + 42, s, 'm')}${texto(x + 60, y + 60, conCarga, 'm')}${extra}</g>`; };
  // Tanque de reserva con flotador mecánico: sin medición de nivel, dibujo fijo
  const tanque = (x, y, w) => `<g class="tk"><rect x="${x}" y="${y}" width="${w}" height="74" rx="6" fill="var(--glass)" stroke="var(--mE)" stroke-width="3"/><path class="tw" d="M${x + 3} ${y + 30}H${x + w - 3}V${y + 67}Q${x + w - 3} ${y + 71} ${x + w - 7} ${y + 71}H${x + 7}Q${x + 3} ${y + 71} ${x + 3} ${y + 67}Z" fill="var(--water)"/><path d="M${x + 3} ${y + 20}H${x + 12}L${x + 30} ${y + 27}" fill="none" stroke="var(--mE)" stroke-width="4" stroke-linecap="round"/><circle cx="${x + 37}" cy="${y + 28}" r="8" fill="var(--mB)" stroke="var(--mE)" stroke-width="2.5"/>${
    texto(x + w / 2, y + 50, loc({ es: 'Tanque de', en: 'Reserve' }), 't15', 'middle')}${texto(x + w / 2, y + 66, loc({ es: 'reserva', en: 'tank' }), 't15', 'middle')}</g>`;
  const tubosHx = L ? ['M120 560V130Q120 96 150 96T180 130V560', 'M140 478V136Q140 116 150 116T160 136V478']
    : ['M180 560V130Q180 96 150 96T120 130V560', 'M160 478V136Q160 116 150 116T140 136V478'];
  const intercambiador = `<defs><linearGradient id="${u}hv" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${HX_INI}" y2="${HX_FIN}">${[0, 1, 2, 3, 4].map((a) => `<stop offset="${a / 4}"/>`).join('')}</linearGradient><filter id="${u}hb" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter><clipPath id="${u}hc"><rect x="100" y="76" width="100" height="388" rx="14"/></clipPath><clipPath id="${u}hl"><rect data-r="hlv" x="80" y="60" width="140" height="420"/></clipPath><clipPath id="${u}hw"><rect x="90" y="60" width="120" height="420"/></clipPath></defs>
<g class="hx" transform="${L ? 'translate(902 788) scale(-.82 .82)' : 'translate(822 170.5) scale(.62)'}"><rect x="90" y="60" width="120" height="420" rx="26" fill="url(#${u}gm)" stroke="var(--mE)" stroke-width="4"/><rect x="100" y="76" width="100" height="388" rx="14" fill="var(--glass)" stroke="var(--mE)" stroke-width="2"/>
<g clip-path="url(#${u}hc)"><g clip-path="url(#${u}hl)"><rect data-r="hvf" x="100" y="76" width="100" height="388" fill="url(#${u}hv)" opacity="0"/></g><g fill="var(--mE)">${[132, 192, 252, 312, 372, 432].map((y, j) => `<rect x="${j % 2 ? 118 : 100}" y="${y + 3}" width="82" height="7" rx="2"/>`).join('')}</g></g>
<g clip-path="url(#${u}hw)">${tubosHx.map((d) => `<path d="${d}" fill="none" stroke="var(--glass)" stroke-width="14"/><path d="${d}" fill="none" stroke="var(--mE)" stroke-width="9"/><path class="wf" pathLength="1" d="${d}" fill="none" stroke="var(--water)" stroke-width="9" stroke-dasharray="1 1" opacity="0"/><path class="wd" d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 18" opacity="0"/>`).join('')}</g>
<g clip-path="url(#${u}hc)"><g filter="url(#${u}hb)" data-r="hps" display="none">${'<circle class="hp" r="10"/>'.repeat(N_HX)}</g></g>
<g fill="var(--mB)" stroke="var(--mE)" stroke-width="3"><rect x="79" y="94" width="12" height="36" rx="3"/><rect x="209" y="428" width="12" height="36" rx="3"/><rect x="163" y="479" width="34" height="11" rx="3"/><rect x="103" y="479" width="34" height="11" rx="3"/></g></g>${
  texto(L ? 779 : 915, L ? 826 : 190, loc({ es: 'Intercambiador', en: 'Heat exchanger' }), '', 'middle')}`;
  const valvula = (k) => { const v = VALVULAS[k], [ax, ay, ver, ladoA] = v[5], q = L ? v[6] : null;
    const x = q ? q[0] : ax, y = q ? q[1] : ay, lado = q?.[2] ?? ladoA, r = loc({ es: v[3], en: v[4] });
    const rot = lado === 't' ? texto(20, -62, r.join(' '), '', 'end')
      : lado === 'h' ? texto(15, -24, r[0], 't16', 'start')
        : lado === 'arriba' ? texto(0, -54, r[0], '', 'middle')
          : r.map((s, i) => texto(lado === 'd' ? 36 : -34, -2 + i * 21, s, 't18', lado === 'd' ? 'start' : 'end')).join('');
    return `<g class="valve" data-k="${k}" tabindex="0" role="button" aria-label="${loc({ es: v[0], en: v[1] })}" transform="translate(${x} ${y})"><rect class="ring" x="-32" y="-46" width="64" height="72" rx="12"/><circle class="halo" r="34"/><rect x="-34" y="-46" width="68" height="74" fill="transparent"/><g${ver ? ' transform="rotate(90)"' : ''}><path class="body" d="M-22-14L22 14V-14L-22 14Z" stroke-linejoin="round"/><path class="plug" d="M0-4V-20"/><rect class="body" x="-12" y="-34" width="24" height="14" rx="4"/></g>${rot}</g>`; };
  const tramo = ([c, d, , , , cruce], i) => `<g class="tube" data-t="${i}">${cruce ? `<path d="${cruce}" stroke="var(--c-fondo-tarjeta)" stroke-width="25"/>${['e', 'b', 'h'].map((k) => `<path class="${k}" d="${d}"/>`).join('')}` : ''}<path class="p" d="${d}" stroke="var(--${c})"/><path class="f" pathLength="1" d="${d}" stroke="var(--${c})"/><path class="g" d="${d}"/><path class="d" d="${d}"/></g>`;
  const puerta = ([x, n]) => `<g class="solo-grande" transform="translate(${x} ${L ? 272 : 10})"><rect class="ficha" width="168" height="106" rx="10"/>${
    texto(11, 24, `${loc({ es: 'Puerta', en: 'Door' })} ${n}`, 'm')}<text x="11" y="46" data-r="p${n}"></text><path d="M11 57H157" stroke="var(--lin)" stroke-width="1.5"/><text class="m t15" x="11" y="76" data-r="es${n}"></text><text x="11" y="97" data-r="ep${n}"></text></g>`;
  const grandes = L ? [[loc({ es: 'Temp. cámara', en: 'Chamber temp.' }), 'lt'], [loc({ es: 'Temp. referencia', en: 'Reference temp.' }), 'lr'],
    [loc({ es: 'Presión cámara', en: 'Chamber pressure' }), 'lp'], [loc({ es: 'Presión chaqueta', en: 'Jacket pressure' }), 'lj']]
    .map(([n, r], q) => `<g class="solo-grande"><rect class="ficha" x="20" y="${396 + q * 98}" width="285" height="86" rx="12"/>${texto(36, 423 + q * 98, n, 'm')}<text class="num gr" x="36" y="${465 + q * 98}" data-r="${r}"></text></g>`).join('') : '';
  const [bx, by] = L ? [640, 900] : [1040, 300];
  const [b1, b2] = loc({ es: ['Bomba', 'de vacío'], en: ['Vacuum', 'pump'] });
  return `<defs><linearGradient id="${u}gm" x2="0" y2="1"><stop stop-color="var(--mB)"/><stop offset=".5" stop-color="var(--tH)"/><stop offset="1" stop-color="var(--mB)"/></linearGradient>
<radialGradient id="${u}gs"><stop stop-color="var(--steam)" stop-opacity=".34"/><stop offset="1" stop-color="var(--steam)" stop-opacity="0"/></radialGradient>
<radialGradient id="${u}ga"><stop stop-color="var(--air)" stop-opacity=".28"/><stop offset="1" stop-color="var(--air)" stop-opacity="0"/></radialGradient>
<clipPath id="${u}cc"><rect x="434" y="284" width="292" height="222" rx="16"/></clipPath></defs>
${entrada(220, loc({ es: 'Vapor', en: 'Steam' }))}${entrada(60, loc({ es: 'Aire red', en: 'Air line' }))}${entrada(140, loc({ es: 'Aire', en: 'Air' }))}${entrada(L ? 1360 : 768, loc({ es: 'Agua', en: 'Water' }))}
<g class="tubes">${['e', 'b', 'h'].map((c) => `<g class="tube">${T.map((x) => (x[5] ? '' : `<path class="${c}" d="${x[1]}"/>`)).join('')}</g>`).join('')}${T.map(tramo).join('')}</g>
<rect x="400" y="250" width="360" height="290" rx="38" fill="url(#${u}gm)" stroke="var(--mE)" stroke-width="3"/>
<rect data-r="jk" x="408" y="258" width="344" height="274" rx="31" fill="var(--steam)" opacity="0"/><path data-r="jw" d="" fill="var(--water)" opacity=".75"/>
<rect x="430" y="280" width="300" height="230" rx="19" fill="var(--mE)"/><rect x="434" y="284" width="292" height="222" rx="16" fill="var(--glass)"/>
<rect data-r="ch" x="434" y="284" width="292" height="222" rx="16" fill="var(--steam)" opacity="0"/>
<g clip-path="url(#${u}cc)" data-r="pt">${`<circle r="62" fill="url(#${u}gs)" opacity="0"/>`.repeat(N_PUNTOS)}</g>
<g data-r="load" stroke="var(--mE)" stroke-width="2.5" fill="var(--mB)"><path d="M462 482H698" stroke-width="4"/><rect x="478" y="446" width="66" height="34" rx="5"/><rect x="552" y="446" width="56" height="34" rx="5"/><rect x="616" y="446" width="66" height="34" rx="5"/><path d="M478 457H544M552 457H608M616 457H682" stroke-width="1.5"/></g>
<g data-r="bot" stroke="var(--mE)" stroke-width="2.5" fill="var(--water)" display="none"><path d="M462 482H698" stroke-width="4"/>${[492, 546, 600, 654].map((x) => `<path d="M${x - 14} 480V446L${x - 6} 436V424H${x + 6}V436L${x + 14} 446V480Z" fill-opacity=".45"/>`).join('')}</g>
<text x="580" y="328" text-anchor="middle" class="num" data-r="xt"></text><text x="580" y="364" text-anchor="middle" class="num" data-r="xp"></text>${texto(580, 394, loc({ es: 'Cámara', en: 'Chamber' }), 'm', 'middle')}
<text x="580" y="527" text-anchor="middle" class="t16" data-r="xj"></text>
<g transform="translate(180 140)"><rect x="-26" y="-24" width="52" height="48" rx="10" fill="var(--mB)" stroke="var(--mE)" stroke-width="2.5"/><path d="M-14-14L-6 14L0-14L6 14L14-14" fill="none" stroke="var(--atm)" stroke-width="3"/>${texto(0, 41, loc({ es: 'Filtro', en: 'Filter' }), 'm', 'middle')}</g>
${intercambiador}
<g class="valve" data-k="bomba_vacio" tabindex="0" role="button" aria-label="${loc({ es: BOMBA[0], en: BOMBA[1] })}" transform="translate(${bx} ${by})"><circle class="halo" r="50"/><circle r="36" fill="url(#${u}gm)" stroke="var(--mE)" stroke-width="3"/><g class="rot" data-r="rot"><circle r="26" fill="none"/>${[0, 60, 120, 180, 240, 300].map((a) => `<path transform="rotate(${a})" d="M0 0Q10-10 3-24" fill="none" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>`).join('')}</g><circle r="6" fill="var(--ink)"/>${texto(0, -76, b1, '', 'middle')}${texto(0, -54, b2, '', 'middle')}</g>
${L ? tanque(444, 1270, 132) : tanque(1084, 692, 106)}${drenaje(L ? 480 : 968, L ? 960 : 574, 1, loc({ es: 'en contacto', en: 'in contact' }))}${
  drenaje(390, L ? 1145 : 646, 2, loc({ es: 'sin contacto', en: 'no contact' }), `<text x="450" y="${L ? 1231 : 732}" class="t18" data-r="xd"></text>`)}
${(L ? [[12, 1], [188, 2]] : [[924, 1], [1100, 2]]).map(puerta).join('')}${grandes}
<g class="solo-grande">${Object.entries(FLUIDOS()).map(([k, n], i) => `<rect x="20" y="${(L ? 1010 : 352) + i * 32}" width="34" height="12" rx="6" fill="var(--${k})"/>${texto(64, (L ? 1022 : 364) + i * 32, n, 'm')}`).join('')}</g>
${Object.keys(VALVULAS).map(valvula).join('')}`;
}

export function crearDiagramaTuberia({ pantallaCompleta = false, alAmpliar = null, alCerrar = null } = {}) {
  const u = `dtb${++serieIds}_`;
  const quitar = [];
  const ranuraTitulo = h('div', { class: 'fc-gr-titulo' });
  const sub = h('div', { class: 'fc-gr-leyenda dtb-sub' });
  const extra = h('div', { class: 'fc-gr-extra' });
  const boton = pantallaCompleta
    ? h('button', { class: 'fc-gr-boton fc-gr-cerrar', onclick: () => alCerrar?.() }, h('span', { text: t('acciones.cerrar') }))
    : h('button', { class: 'fc-gr-boton fc-gr-completa', 'aria-label': loc({ es: 'Pantalla completa', en: 'Full screen' }), onclick: () => alAmpliar?.() },
      mascara('assets/iconos/mono/pantalla_completa.svg', null, 'var(--c-grafica-titulo)'));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'dtb-svg');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', loc({ es: 'Diagrama de tubería del autoclave', en: 'Autoclave piping diagram' }));
  const caja = h('div', { class: 'dtb-caja', 'data-solape-permitido': '' }, svg);
  const pista = pantallaCompleta ? h('div', { class: 'dtb-pista oculto', text: loc({ es: 'Separe dos dedos para ampliar. Toque una válvula para ver su salida.', en: 'Spread two fingers to zoom in. Tap a valve to see its output.' }) }) : null;
  const el = h('div', { class: 'fc-grafica fc-tuberia' },
    h('div', { class: 'fc-gr-cab' }, h('div', { class: 'fc-gr-cab-izq' }, ranuraTitulo, sub), extra, h('div', { class: 'fc-gr-botones' }, boton)),
    h('div', { class: 'fc-gr-sep' }), caja, pista);

  // ---- estado que se dibuja ----
  const ultimaOrden = {};
  let est = null, conDatos = false, cicloId = null, fluido = 'air', nivelJ = 0;
  let T = APAISADO, L = null, W = 1276, H = 800, mini = false;
  let R = {}, nTramos = [], nValvulas = {}, puntos = [], puntosHx = [], hxStops = [], hxAgua = [], hxPuntosAgua = [];
  let hf = 0, hk = 0, hw = 0, ho = 0;
  const on = (k) => conDatos && performance.now() - (ultimaOrden[k] ?? -1e9) < SOSTEN_MS;
  const vista = () => ({ on, pj: est?.sensores?.pres_chaqueta ?? 0, vapor: est?.entradas?.vapor_suministro !== false, aire: est?.entradas?.aire_comprimido !== false });
  const poner = (r, s) => { const n = R[r]; if (n && n.textContent !== s) n.textContent = s; };
  const val = (v, dec, un) => (!conDatos || v == null || !isFinite(v) ? t('sistema.sin_lectura') : `${v.toFixed(dec)} ${un}`);

  function montar(vertical) {
    L = vertical; T = L ? VERTICAL : APAISADO; [W, H] = L ? [900, 1400] : [1276, 800];
    svg.innerHTML = dibujo(L, u, T);
    R = {}; svg.querySelectorAll('[data-r]').forEach((n) => { R[n.dataset.r] = n; });
    nTramos = [...svg.querySelectorAll('[data-t]')].map((n) => ({ n, f: n.querySelector('.f'), prev: '' }));
    nValvulas = {}; svg.querySelectorAll('[data-k]').forEach((n) => { nValvulas[n.dataset.k] = n; });
    puntos = [...R.pt.children].map((e) => ({ e, x: 434 + Math.random() * 292, y: 284 + Math.random() * 222, v: 0.4 + Math.random() }));
    puntosHx = [...svg.querySelectorAll('.hp')].map((e, j) => ({ e, u: j / N_HX, d: Math.random() - 0.5, v: 0.85 + Math.random() * 0.3 }));
    hxStops = [...svg.querySelectorAll(`#${u}hv stop`)]; hxAgua = [...svg.querySelectorAll('.wf')]; hxPuntosAgua = [...svg.querySelectorAll('.wd')];
    zoom = { x: 0, y: 0, k: 1 }; encuadrar();
    pintar();
  }

  // ---- encuadre: distribución que da el dibujo más grande; zoom y desplazamiento en pantalla completa ----
  let zoom = { x: 0, y: 0, k: 1 };
  const encuadrar = () => {
    const w = W / zoom.k, a = H / zoom.k;
    // el viewBox toma la proporción de la caja para aprovecharla entera al ampliar
    const cw = caja.clientWidth || 1, ch = caja.clientHeight || 1, esc = Math.min(cw / w, ch / a);
    const vw = zoom.k > 1 ? Math.min(W, cw / esc) : W, vh = zoom.k > 1 ? Math.min(H, ch / esc) : H;
    zoom.x = Math.max(0, Math.min(W - vw, zoom.x)); zoom.y = Math.max(0, Math.min(H - vh, zoom.y));
    svg.setAttribute('viewBox', `${zoom.x.toFixed(1)} ${zoom.y.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`);
  };
  function medir() {
    const cw = caja.clientWidth, ch = caja.clientHeight;
    if (!cw || !ch) return;
    el.classList.toggle('estrecha', el.clientWidth < 620);
    const eA = Math.min(cw / 1276, ch / 800), eV = Math.min(cw / 900, ch / 1400);
    // la tarjeta usa siempre la apaisada; en vertical solo cabe bien a pantalla completa
    const vertical = pantallaCompleta && eV > eA;
    const letra = 18 * (vertical ? eV : eA);
    mini = !pantallaCompleta && letra * 1.2 < 9.5;
    svg.style.setProperty('--ft', letra >= 11.5 ? 1 : 1.2); svg.style.setProperty('--fh', letra >= 11.5 ? 1 : 1.1);
    pista?.classList.toggle('oculto', letra * 1.2 >= 11.5);
    if (vertical !== L) montar(vertical); else encuadrar();
    svg.classList.toggle('mini', mini);
    R.xt?.setAttribute('y', mini ? 340 : 328); R.xp?.setAttribute('y', mini ? 396 : 364);
  }
  quitar.push(observarTamano(caja, medir));

  const dedos = new Map();
  let movio = false, previo = null, ultimoToque = 0, kInicio = null;
  const aSvg = (x, y) => { const m = svg.getScreenCTM(); return m ? { x: (x - m.e) / m.a, y: (y - m.f) / m.d } : { x: 0, y: 0 }; };
  const ampliarEn = (x, y, k) => { const p = aSvg(x, y); zoom.k = Math.max(1, Math.min(ZOOM_MAX, k)); encuadrar();
    const q = aSvg(x, y); zoom.x += p.x - q.x; zoom.y += p.y - q.y; encuadrar(); };
  const gesto = () => { const a = [...dedos.values()]; const n = a.length;
    return { n, x: a.reduce((s, p) => s + p.x, 0) / n, y: a.reduce((s, p) => s + p.y, 0) / n, d: n > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }; };
  caja.addEventListener('pointerdown', (e) => {
    if (!dedos.size) { movio = false; kInicio = e.target.closest('[data-k]')?.dataset.k ?? null; }
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    if (dedos.size > 1) movio = true;
    previo = gesto();
  });
  caja.addEventListener('pointermove', (e) => {
    const d = dedos.get(e.pointerId); if (!d) return;
    d.x = e.clientX; d.y = e.clientY;
    if (Math.hypot(d.x - d.x0, d.y - d.y0) > 8) movio = true;
    if (!pantallaCompleta || !movio) return;
    const g = gesto(), a = aSvg(previo.x, previo.y);
    if (g.n > 1 && previo.d > 20) zoom.k = Math.max(1, Math.min(ZOOM_MAX, zoom.k * g.d / previo.d));
    encuadrar();
    const b = aSvg(g.x, g.y); zoom.x += a.x - b.x; zoom.y += a.y - b.y; encuadrar();
    previo = g;
  });
  const soltar = (e) => {
    if (!dedos.delete(e.pointerId)) return;
    if (dedos.size) { previo = gesto(); return; }
  };
  // en el click (no al soltar): el velo del modal no recibe el mismo toque
  caja.addEventListener('click', (e) => {
    if (movio) return;
    if (mini) { alAmpliar?.(); return; }
    if (kInicio) { abrirDetalle(kInicio); return; }
    if (!pantallaCompleta) return;
    const ahora = performance.now();
    if (ahora - ultimoToque < 320) { ultimoToque = 0; ampliarEn(e.clientX, e.clientY, zoom.k > 1.05 ? 1 : 2.4); } else ultimoToque = ahora;
  });
  caja.addEventListener('pointerup', soltar);
  caja.addEventListener('pointercancel', soltar);
  caja.addEventListener('pointerleave', soltar);
  caja.addEventListener('wheel', (e) => { if (!pantallaCompleta) return; e.preventDefault(); ampliarEn(e.clientX, e.clientY, zoom.k * (e.deltaY < 0 ? 1.25 : 0.8)); }, { passive: false });
  caja.addEventListener('keydown', (e) => { const k = e.target.closest?.('[data-k]')?.dataset.k;
    if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); abrirDetalle(k); } });

  // ---- detalle de una válvula o de la bomba ----
  let detalle = null;
  const textoEstado = (k) => (!conDatos ? loc({ es: 'Sin datos', en: 'No data' }) : k === 'bomba_vacio'
    ? (on(k) ? loc({ es: 'Encendida', en: 'On' }) : loc({ es: 'Apagada', en: 'Off' }))
    : (on(k) ? loc({ es: 'Abierta', en: 'Open' }) : loc({ es: 'Cerrada', en: 'Closed' })));
  function abrirDetalle(k) {
    if (detalle) return;
    const v = k === 'bomba_vacio' ? BOMBA : VALVULAS[k];
    const valor = h('div', { class: 'v', text: textoEstado(k) });
    const p = abrirPanelModal({ titulo: loc({ es: v[0], en: v[1] }), ajustarAlto: true, alCerrar: () => { detalle = null; },
      contenido: h('div', { class: 'dtb-detalle' },
        h('div', { class: 'r', text: loc({ es: 'Estado', en: 'State' }) }), valor,
        h('div', { class: 'r', text: loc({ es: 'Salida', en: 'Output' }) }), h('div', { class: 'v', text: `DO ${String(v[2]).padStart(2, '0')}` }),
        h('p', { text: k === 'bomba_vacio' ? loc({ es: 'Muestra la salida del módulo E/S. El equipo no mide el giro real de la bomba.', en: 'Shows the I/O module output. The equipment does not measure whether the pump is actually turning.' })
          : loc({ es: 'Muestra la salida del módulo E/S. El equipo no mide la posición real de la válvula.', en: 'Shows the I/O module output. The equipment does not measure the actual valve position.' }) })) });
    detalle = { k, valor, cerrar: p.cerrar };
  }

  // ---- textos de la fase ----
  function descripcion(c) {
    const s = est.salidas || {}, f = c.faseCiclo;
    const aire = on('aire_atmosferico_camara'), bomba = on('bomba_vacio');
    if (c.resultado) return aire ? loc({ es: 'Entrada de aire filtrado a la cámara', en: 'Filtered air into the chamber' }) : '';
    if (f === 'PRECALENTAMIENTO') return loc({ es: 'El vapor llena la chaqueta', en: 'Steam fills the jacket' });
    if (f === 'PRE_VACIO') return bomba || s.vacio_camara ? loc({ es: 'La bomba extrae el aire de la cámara', en: 'The pump removes air from the chamber' })
      : on('vapor_camara') ? loc({ es: 'Entra vapor desde la chaqueta', en: 'Steam enters from the jacket' })
        : loc({ es: 'La cámara se descarga al drenaje 1', en: 'The chamber vents to drain 1' });
    if (f === 'CALENTAMIENTO') return loc({ es: 'La chaqueta alimenta la cámara', en: 'The jacket feeds the chamber' });
    if (f === 'ESTERILIZACION') return loc({ es: 'Vapor de chaqueta por pulsos', en: 'Pulsed steam from the jacket' });
    if (f === 'DESCOMPRESION') return s.agua_chaqueta || s.aire_comprimido_camara
      ? loc({ es: 'Aire en la cámara y agua en la chaqueta', en: 'Air in the chamber, water in the jacket' })
      : on('descompresion_rapida') ? loc({ es: 'La cámara se vacía por la válvula rápida', en: 'The chamber vents through the fast valve' })
        : loc({ es: 'La cámara se vacía por la válvula lenta', en: 'The chamber vents through the slow valve' });
    if (f === 'SECADO') return bomba ? loc({ es: 'Vacío sostenido con la chaqueta caliente', en: 'Held vacuum with a hot jacket' })
      : aire ? loc({ es: 'Aire filtrado hasta la presión atmosférica', en: 'Filtered air up to atmospheric pressure' }) : '';
    return '';
  }
  const CLAVE_FASE = { PRECALENTAMIENTO: 'precalentamiento', PRE_VACIO: 'vacio', CALENTAMIENTO: 'calentamiento', ESTERILIZACION: 'esterilizacion', DESCOMPRESION: 'descompresion', SECADO: 'secado' };
  const nPuerta = (p) => loc({ es: { CERRADA: 'Cerrada', ABIERTA: 'Abierta', ABRIENDO: 'Abriendo', CERRANDO: 'Cerrando', ERROR: 'Error' },
    en: { CERRADA: 'Closed', ABIERTA: 'Open', ABRIENDO: 'Opening', CERRANDO: 'Closing', ERROR: 'Error' } })[p] ?? t('sistema.sin_lectura');

  function fijar(e) {
    est = e;
    const ahora = performance.now(), c = e.ciclo, s = e.salidas || {};
    const comPerdida = e.entradas?.suministro_electrico === false && (e.alarmas || []).some((a) => a.codigo === 'COM-02');
    conDatos = e.datosVigentes !== false && !comPerdida;
    if (c && c.id !== cicloId) { cicloId = c.id; fluido = ['PRECALENTAMIENTO', 'PRE_VACIO', undefined, null].includes(c.faseCiclo) ? 'air' : 'steam'; }
    for (const k of [...Object.keys(VALVULAS), 'bomba_vacio']) if (s[k]) ultimaOrden[k] = ahora;
    // el sostén nunca muestra juntas órdenes que el equipo no da a la vez (vacío contra vapor, aire o escapes)
    const contrarias = s.vacio_camara ? ['vapor_camara', 'descompresion_rapida', 'descompresion_lenta', 'aire_comprimido_camara', 'aire_atmosferico_camara']
      : s.vapor_camara || s.aire_atmosferico_camara || s.aire_comprimido_camara ? ['vacio_camara'] : [];
    for (const k of contrarias) if (!s[k]) delete ultimaOrden[k];
    // qué hay en la cámara: lo último que entró
    if (s.aire_comprimido_camara || s.aire_atmosferico_camara) fluido = 'air'; else if (s.vapor_camara) fluido = 'steam';
  }

  /** Repinta válvulas, tramos y textos (unas 10 veces por segundo). */
  function pintar() {
    if (!est || L === null) return;
    const s = vista(), sen = est.sensores || {}, c = est.ciclo, uT = t('unidades.temperatura'), uP = t('unidades.presion');
    svg.classList.toggle('nd', !conDatos);
    T.forEach((x, i) => { const n = nTramos[i], a = conDatos && x[2](s), p = conDatos && x[3](s), cl = `tube${a ? ' on' : ''}${p ? ' pres' : ''}`;
      if (n.prev !== cl) { n.prev = cl; n.n.setAttribute('class', cl); n.f.style.transitionDelay = a ? `${x[4] * 0.2}s` : '0s'; } });
    for (const k in nValvulas) nValvulas[k].classList.toggle('open', on(k));
    R.rot.classList.toggle('spin', on('bomba_vacio'));
    const liquido = c?.tipoCarga === 'liquido';
    R.load.setAttribute('display', liquido ? 'none' : ''); R.bot.setAttribute('display', liquido ? '' : 'none');
    const chaq = loc({ es: 'Chaqueta', en: 'Jacket' });
    poner('xt', val(sen.temp_camara, 1, uT)); poner('xp', val(sen.pres_camara, 1, uP)); poner('xj', `${chaq} ${val(sen.pres_chaqueta, 0, uP)}`);
    poner('xd', `Temp. ${val(sen.temp_drenaje, 0, uT)}`);
    poner('lt', val(sen.temp_camara, 1, uT)); poner('lr', val(sen.temp_ref, 1, uT)); poner('lp', val(sen.pres_camara, 1, uP)); poner('lj', val(sen.pres_chaqueta, 0, uP));
    for (const n of [1, 2]) {
      const pe = conDatos ? sen[`pres_empaque_${n}`] : null;
      poner(`p${n}`, conDatos ? nPuerta(est.puertas?.[n]) : t('sistema.sin_lectura'));
      poner(`es${n}`, pe == null ? loc({ es: 'Empaque', en: 'Gasket' }) : pe >= EMPAQUE_SELLADO ? loc({ es: 'Empaque sellado', en: 'Gasket sealed' })
        : pe <= EMPAQUE_LIBERADO ? loc({ es: 'Empaque liberado', en: 'Gasket released' }) : loc({ es: 'Empaque', en: 'Gasket' }));
      poner(`ep${n}`, val(pe, 0, uP));
    }
    const fase = !conDatos ? loc({ es: 'Sin datos del módulo E/S', en: 'No data from the I/O module' }) : !c ? '' : c.resultado ? t(`estados.${c.resultado}`)
      : CLAVE_FASE[c.faseCiclo] ? t(`fases.${CLAVE_FASE[c.faseCiclo]}`) : '';
    const desc = conDatos && c ? descripcion(c) : loc({ es: 'No se muestra ningún estado', en: 'No state is shown' });
    if (pantallaCompleta) { if (ranuraTitulo.textContent !== fase) ranuraTitulo.textContent = fase; if (sub.textContent !== desc) sub.textContent = desc; }
    else { const s2 = `${fase}|${desc}`; if (sub.dataset.k !== s2) { sub.dataset.k = s2; sub.replaceChildren(h('span', {}, h('b', { text: fase }), desc ? `: ${desc}` : '')); } }
    if (detalle) { const x = textoEstado(detalle.k); if (detalle.valor.textContent !== x) detalle.valor.textContent = x; }
  }

  /** Un cuadro de la animación: intercambiador, chaqueta y contenido de la cámara. */
  function cuadro(dt) {
    if (!est || L === null) return;
    const sen = est.sensores || {}, vacio = on('vacio_camara'), agua = on('agua_intercambiador');
    // intercambiador
    hf = conDatos ? lim(hf, vacio ? 1 : 0, dt / 0.8) : 0; hw = conDatos ? lim(hw, agua ? 1 : 0, dt / 0.6) : 0;
    hk = lim(hk, agua && hw > 0.6 ? 1 : 0, dt / 1); if (agua) ho -= dt * 28;
    hxStops.forEach((e, j) => e.setAttribute('stop-color', tono(j / 4 * hk)));
    R.hlv.setAttribute('height', 420 * (vacio ? hf : 1)); R.hvf.setAttribute('opacity', 0.62 * (vacio ? 1 : hf));
    svg.style.setProperty('--vac', tono(hk));
    hxAgua.forEach((e) => { e.style.strokeDashoffset = 1 - hw; e.setAttribute('opacity', hw ? 1 : 0); });
    hxPuntosAgua.forEach((e) => { e.style.strokeDashoffset = ho; e.setAttribute('opacity', agua && hw > 0.95 ? 0.9 : 0); });
    R.hps.setAttribute('display', hf > 0 ? '' : 'none');
    if (hf > 0) { const rec = recorrido();
      for (const p of puntosHx) { if (vacio) p.u = (p.u + dt * 0.16 * p.v) % 1;
        const [x, y] = rec[Math.round(p.u * 200)];
        p.e.setAttribute('cx', x + p.d * 12); p.e.setAttribute('cy', y + p.d * 14);
        p.e.style.fill = tono((y - HX_INI) / (HX_FIN - HX_INI) * hk); p.e.style.opacity = p.u < hf ? 0.8 * Math.min(1, hf * 2) : 0; } }
    // chaqueta: vapor según su presión, o agua que sube
    nivelJ += ((on('agua_chaqueta') ? 1 : 0) - nivelJ) * (1 - Math.exp(-dt / 0.9));
    R.jk.setAttribute('opacity', conDatos ? Math.max(0, Math.min(0.6, ((sen.pres_chaqueta ?? 0) - 90) / 400)) * (1 - nivelJ) : 0);
    const y = 532 - nivelJ * 200;
    R.jw.setAttribute('d', conDatos && nivelJ > 0.02 ? `M408 ${y}V501A31 31 0 0 0 439 532H721A31 31 0 0 0 752 501V${y}Z` : '');
    // cámara
    const pc = conDatos ? sen.pres_camara ?? 0 : 0, dens = Math.min(1, Math.max(0, (pc - 15) / 290)), aire = fluido === 'air';
    R.ch.setAttribute('opacity', aire ? 0 : dens * 0.22);
    const sale = vacio || on('descompresion_rapida');
    puntos.forEach((q, i) => { q.y -= q.v * 22 * dt;
      if (sale) { q.y += 120 * dt; q.x += (600 - q.x) * dt; }
      if (q.y < 250 || q.x > 760 || q.y > 540) { q.x = 440 + Math.random() * 280; q.y = sale ? 300 : 530; }
      q.e.setAttribute('cx', q.x.toFixed(1)); q.e.setAttribute('cy', q.y.toFixed(1)); q.e.setAttribute('fill', `url(#${u}${aire ? 'ga' : 'gs'})`);
      q.e.setAttribute('opacity', (i / N_PUNTOS < Math.max(dens, vacio && pc > 25 ? 0.4 : 0) ? 1 : 0) * (aire && !on('aire_comprimido_camara') ? 0.35 : 1)); });
  }

  // ---- animación: solo mientras la vista se ve ----
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0, visible = false, tCuadro = 0, tPintado = 0;
  const lazo = (n) => { raf = requestAnimationFrame(lazo);
    if (n - tPintado > 100) { tPintado = n; pintar(); }
    if (n - tCuadro < (quieto.matches ? 500 : CUADRO_MS - 4)) return;
    const dt = Math.min(quieto.matches ? 0.5 : 0.1, (n - tCuadro) / 1000); tCuadro = n; cuadro(dt); };
  function fijarVisible(v) {
    if (v === visible) return;
    visible = v;
    cancelAnimationFrame(raf); raf = 0;
    if (v) { medir(); pintar(); raf = requestAnimationFrame(lazo); }
  }
  return { el, extra, ranuraTitulo, fijar, fijarVisible,
    destruir() { fijarVisible(false); detalle?.cerrar(); quitar.forEach((q) => q()); } };
}
