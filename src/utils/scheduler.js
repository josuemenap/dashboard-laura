'use strict';
// scheduler.js — Programa el sync incremental ERP todos los dias a las 22:00
// No requiere dependencias adicionales (usa setTimeout nativo).

const { runIncrementalSync } = require('./sync-incremental');

const HORA_SYNC    = 22;
const MINUTO_SYNC  = 0;

function msHastaSiguienteEjecucion() {
  const now    = new Date();
  const target = new Date(now);
  target.setHours(HORA_SYNC, MINUTO_SYNC, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);
  return target - now;
}

function formatHHMM(ms) {
  const totalSeg = Math.round(ms / 1000);
  const h = Math.floor(totalSeg / 3600);
  const m = Math.floor((totalSeg % 3600) / 60);
  return `${h}h ${m}m`;
}

function programarSync() {
  const ms         = msHastaSiguienteEjecucion();
  const proximaVez = new Date(Date.now() + ms);

  console.log(
    `📅  Sync nocturno programado: ${proximaVez.toLocaleString('es-DO')} ` +
    `(en ${formatHHMM(ms)})`
  );

  setTimeout(async () => {
    console.log('\n🔄  Iniciando sync incremental nocturno...');
    try {
      const resultado = await runIncrementalSync();
      console.log(
        `✅  Sync nocturno completado — ` +
        `${resultado.totalNuevas.toLocaleString('es-DO')} filas nuevas en ${resultado.seg}s`
      );
    } catch (err) {
      console.error('❌  Error en sync nocturno:', err.message);
    }
    programarSync();
  }, ms);
}

module.exports = { programarSync };
