// ============================================================
// ESTADO GLOBAL — compartido entre todas las páginas via
// sessionStorage (simula una "sesión" sin base de datos)
// ============================================================

const DB = {
  load() {
    const raw = sessionStorage.getItem('gallos_db');
    if (raw) return JSON.parse(raw);
    const inicial = {
      users: [
        { id:1, username:'admin',  password:'admin123', nombre:'Administrador', role:'admin',  credits:999999 },
        { id:2, username:'juan',   password:'123456',   nombre:'Juan Pérez',    role:'user',   credits:5000   },
        { id:3, username:'carlos', password:'123456',   nombre:'Carlos Ruiz',   role:'user',   credits:0      },
        { id:4, username:'maria',  password:'123456',   nombre:'María López',   role:'user',   credits:12000  },
      ],
      nextUserId: 5,
      equipos: [],
      nextEquipoId: 1,
      peleas: [],
      apuestas: [],
      chat: [],
      casaTotal: 0,
      peleaActivaId: null,
    };
    const ids = [1,2,3,4];
    const nombres = ['Los Guerreros','Águilas Reales','Sombras Negras','Fuego Rojo'];
    const gallosDef = [
      [[2000,'A-001'],[2150,'A-002'],[2300,'A-003'],[2450,'A-004']],
      [[2050,'B-001'],[2200,'B-002'],[2350,'B-003'],[2500,'B-004']],
      [[2010,'C-001'],[2160,'C-002'],[2310,'C-003'],[2460,'C-004']],
      [[2030,'D-001'],[2180,'D-002'],[2330,'D-003'],[2480,'D-004']],
    ];
    ids.forEach((id,i) => {
      const gallos = gallosDef[i].map(([peso,anillo],j) => ({
        id: id*100+j, anillo, peso, estado:'disponible'
      }));
      inicial.equipos.push({ id, nombre:nombres[i], gallos, puntos:0, victorias:0, derrotas:0, empates:0 });
    });
    inicial.nextEquipoId = 5;
    DB._save(inicial);
    return inicial;
  },
  _save(state) { sessionStorage.setItem('gallos_db', JSON.stringify(state)); },
  save(state)  { DB._save(state); },
  getSession() { const s = sessionStorage.getItem('gallos_session'); return s ? JSON.parse(s) : null; },
  setSession(user) { sessionStorage.setItem('gallos_session', JSON.stringify(user)); },
  clearSession() { sessionStorage.removeItem('gallos_session'); },
};

// ── Helpers de formato
function pesoFmt(g) {
  const kg = Math.floor(g/1000), gr = g%1000;
  return gr === 0 ? `${kg} kg` : `${kg} kg ${gr}g`;
}
function creditosFmt(n) { return Number(n).toLocaleString('es-MX'); }

// ── Toast
function toast(msg, tipo='info') {
  let wrap = document.getElementById('toast-wrap');
  if (!wrap) { wrap = document.createElement('div'); wrap.id='toast-wrap'; document.body.appendChild(wrap); }
  const t = document.createElement('div');
  t.className = `toast ${tipo}`;
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(() => t.remove(), 3400);
}

// ── Modal helpers
function openModal(id)  { document.getElementById(id)?.classList.add('open');    }
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

// ── Guard: redirigir si no hay sesión
function requireAuth(role) {
  const s = DB.getSession();
  if (!s) { window.location.href = '../index.html'; return null; }
  if (role && s.role !== role) {
    window.location.href = s.role === 'admin' ? '../admin/equipos.html' : '../user/arena.html';
    return null;
  }
  return s;
}

// ── Actualizar sesión
function refreshSession() {
  const s = DB.getSession();
  if (!s) return null;
  const state = DB.load();
  const user = state.users.find(u => u.id === s.id);
  if (user) DB.setSession(user);
  return user;
}

// ── Parsear apuesta del chat
function parsearApuesta(texto) {
  const t = texto.toLowerCase().trim();
  let m;
  m = t.match(/^(?:voy\s+)?(\d+)\s*([rv])$/);
  if (m) return { monto: parseInt(m[1]), lado: m[2]==='r'?'rojo':'verde' };
  m = t.match(/^(?:voy\s+)?(\d+)\s+(?:al\s+)?(rojo|verde)$/);
  if (m) return { monto: parseInt(m[1]), lado: m[2] };
  return null;
}

// ══════════════════════════════════════════════════════════════
// LÓGICA DE APUESTAS — Pool cruzado con casa 10%
//
//  Ejemplo: Juan apuesta 5,000 al rojo · María 3,000 al verde
//
//  Pool rojo  = 5,000   Pool verde = 3,000
//  Monto enfrentado = min(5000, 3000) = 3,000
//  Excedente rojo   = 5,000 - 3,000  = 2,000  → devuelto a Juan
//
//  Del pool perdedor enfrentado (3,000 verde):
//    Casa (10%)   = 300
//    Pago neto    = 2,700  → a los ganadores (rojo)
//
//  Juan (único apostador rojo):
//    Recibe: 3,000 (su apuesta efectiva) + 2,700 (ganancia) + 2,000 (excedente) = 7,700
//    Ganó neto: 2,700
//
//  Si EMPATE → todos recuperan exactamente lo apostado, casa 0.
// ══════════════════════════════════════════════════════════════

function resolverApuestas(state, peleaId, resultado) {
  const apuestas = (state.apuestas || []).filter(a => a.peleaId === peleaId);
  if (apuestas.length === 0) return { casa: 0, descripcion: 'Sin apuestas' };

  const apsRojo  = apuestas.filter(a => a.lado === 'rojo');
  const apsVerde = apuestas.filter(a => a.lado === 'verde');
  const poolRojo  = apsRojo.reduce((s, a) => s + a.monto, 0);
  const poolVerde = apsVerde.reduce((s, a) => s + a.monto, 0);

  // ── EMPATE: devolver todo, casa no cobra
  if (resultado === 'empate') {
    apuestas.forEach(a => {
      const u = state.users.find(u => u.id === a.userId);
      if (u) u.credits += a.monto;
      a.resuelta = true; a.ganancia = 0; a.totalRecibido = a.monto;
    });
    return { casa: 0, descripcion: 'Empate — apuestas devueltas al 100%' };
  }

  const apsGanador  = resultado === 'rojo' ? apsRojo   : apsVerde;
  const apsPerdedor = resultado === 'rojo' ? apsVerde  : apsRojo;
  const poolGanador = resultado === 'rojo' ? poolRojo  : poolVerde;
  const poolPerdedor= resultado === 'rojo' ? poolVerde : poolRojo;

  // Monto real que se cruza entre los dos lados
  const enfrentado = Math.min(poolGanador, poolPerdedor);
  // Excedente del lado que apostó más (se devuelve)
  const excedente  = poolGanador - enfrentado;

  // Casa cobra 10% del pool perdedor enfrentado
  const casa    = Math.floor(enfrentado * 0.10);
  const pagoNeto= enfrentado - casa;

  // ── Perdedores: ya perdieron su apuesta (fue descontada al apostar)
  apsPerdedor.forEach(a => {
    a.resuelta = true; a.ganancia = -a.monto; a.totalRecibido = 0;
  });

  // ── Ganadores: apuesta efectiva + ganancia proporcional
  //    Si poolGanador === 0 no hay ganadores (raro, pero seguro)
  apsGanador.forEach(a => {
    let totalRecibido = a.monto; // siempre recuperan lo que pusieron
    let ganancia = 0;
    if (poolGanador > 0 && enfrentado > 0) {
      // proporción de este apostador dentro del pool ganador total
      const proporcion = a.monto / poolGanador;
      ganancia = Math.floor(proporcion * pagoNeto);
      totalRecibido = a.monto + ganancia;
    }
    const u = state.users.find(u => u.id === a.userId);
    if (u) u.credits += totalRecibido;
    a.resuelta = true; a.ganancia = ganancia; a.totalRecibido = totalRecibido;
  });

  state.casaTotal = (state.casaTotal || 0) + casa;
  return {
    casa,
    enfrentado,
    excedente,
    pagoNeto,
    descripcion: `Pool: ${creditosFmt(poolRojo)}r / ${creditosFmt(poolVerde)}v · Enfrentado: ${creditosFmt(enfrentado)} · Casa: ${creditosFmt(casa)}`
  };
}

// Calcular resumen de apuestas para mostrar en UI (sin modificar estado)
function calcularResumen(apuestas, peleaId) {
  const aps      = apuestas.filter(a => a.peleaId === peleaId);
  const apsRojo  = aps.filter(a => a.lado === 'rojo');
  const apsVerde = aps.filter(a => a.lado === 'verde');
  const poolR    = apsRojo.reduce((s,a) => s+a.monto, 0);
  const poolV    = apsVerde.reduce((s,a) => s+a.monto, 0);
  const enfrentado = Math.min(poolR, poolV);
  const casa       = Math.floor(enfrentado * 0.10);
  const pagoNeto   = enfrentado - casa;
  // Ganancia potencial para cada lado si ganara
  const potencialR = poolR > 0 ? Math.floor((poolR / poolR) * pagoNeto) : 0; // proporcional
  return { poolR, poolV, enfrentado, casa, pagoNeto,
           cntR: apsRojo.length, cntV: apsVerde.length };
}