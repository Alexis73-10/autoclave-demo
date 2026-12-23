// Tirilla del ciclo: el ticket de la impresora térmica (hasta 32 columnas) sobre
// un papel blanco con fuente mono, desplazable. No existe como pantalla en el
// software (allí se imprime); es un agregado de la demo. params: {registro} o
// {cicloId}; sin registro guardado y con el ciclo en curso, se arma del ciclo vivo
// y se actualiza cada segundo.
import { h } from '../../core/dom.js';
import { t } from '../../core/i18n.js';
import { on } from '../../core/eventos.js';
import * as router from '../../core/router.js';
import { sim } from '../../sim/motor.js';
import { crearFondo } from '../componentes/_comun_pantalla_ciclo.js';
import { mascara, loc } from '../componentes/_ciclo_util.js';

let modTirilla = null, modHistorial = null;
async function cargarModulos() {
  if (!modTirilla) { try { modTirilla = await import('../../sim/tirilla.js'); } catch { modTirilla = {}; } }
  if (!modHistorial) { try { modHistorial = await import('../../sim/historial.js'); } catch { modHistorial = {}; } }
}

export function crear(params = {}) {
  // Composición adaptable: título, papel centrado (32 columnas, la letra se ajusta al ancho
  // en vertical y al alto en horizontal; se desplaza solo el rollo) y barra con Volver.
  const papel = h('pre', { class: 'fc-papel' });
  const rollo = h('div', { class: 'fc-rollo desplazable' }, h('div', { class: 'fc-papel-borde' }), papel, h('div', { class: 'fc-papel-corte' }));
  const volver = h('button', { class: 'fc-tir-volver', 'aria-label': t('acciones.cerrar') },
    mascara('assets/iconos/color/back_icon.svg', null, 'var(--c-icono-barra-menu)'));
  volver.addEventListener('click', () => router.pop());
  const titulo = h('div', { class: 'fc-tir-titulo', text: loc({ es: 'TIRILLA DEL CICLO', en: 'CYCLE TICKET' }) });
  const barra = h('div', { class: 'fc-tir-barra' }, volver, h('span', { class: 'marca-demo fc-tir-demo', text: 'DEMO' }));
  const raiz = h('div', { class: 'pantalla fc-pantalla fc-tirilla' }, crearFondo(), titulo, h('div', { class: 'fc-tir-centro' }, rollo), barra);

  let quitar = null, ultimo = '', enVivo = false;
  const pintar = (lineas) => {
    const txt = lineas.join('\n');
    if (txt === ultimo) return;
    const alFinal = rollo.scrollTop + rollo.clientHeight >= rollo.scrollHeight - 8;
    ultimo = txt; papel.textContent = txt;
    if (enVivo && alFinal) rollo.scrollTop = rollo.scrollHeight;
  };
  const generar = (r) => { const l = modTirilla?.generarTirilla ? modTirilla.generarTirilla(r) : (r.tirilla || []); return l || []; };

  cargarModulos().then(() => {
    let reg = params.registro || null;
    const id = params.cicloId ?? null;
    if (!reg && id != null) reg = modHistorial?.obtener?.(id) || null;
    const vivo = () => { const c = sim.estado.ciclo; return c && (id == null || c.id === id) ? c : null; };
    if (!reg && vivo()) {
      enVivo = true;
      let t0 = 0;
      const act = () => { const c = vivo(); if (c && Date.now() - t0 > 1000) { t0 = Date.now(); const r = sim.registroEnCurso(); if (r) pintar(generar(r)); } };
      act();
      quitar = on('sim', act);
      return;
    }
    if (!reg) reg = sim.estado.ultimoCiclo || modHistorial?.listar?.()[0] || null;
    if (reg) pintar(reg.tirilla && reg.tirilla.length ? reg.tirilla : generar(reg));
    else papel.textContent = t('sistema.sin_lectura');
  });

  return { el: raiz, destruir() { quitar?.(); } };
}
