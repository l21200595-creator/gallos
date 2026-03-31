// ============================================================
// ESTADO GLOBAL — sessionStorage (sin base de datos)
// ROLES: superadmin | admin | user
//   superadmin  → palenque, ciudades, estados, gestión global
//   admin       → equipos, peleas, control en vivo, usuarios
//   user        → ver peleas, apostar en chat
// ============================================================

const DB = {
  load() {
    const raw = sessionStorage.getItem('gallos_db');
    if (raw) return JSON.parse(raw);

    const inicial = {
      users: [
        { id:1, username:'superadmin', password:'super123',  nombre:'Super Admin',  role:'superadmin', credits:999999 },
        { id:2, username:'admin',      password:'admin123',  nombre:'Administrador',role:'admin',      credits:999999 },
        { id:3, username:'juan',       password:'123456',    nombre:'Juan Pérez',   role:'user',       credits:5000   },
        { id:4, username:'carlos',     password:'123456',    nombre:'Carlos Ruiz',  role:'user',       credits:0      },
        { id:5, username:'maria',      password:'123456',    nombre:'María López',  role:'user',       credits:12000  },
      ],
      nextUserId: 6,

      // ── Configuración del palenque (gestionada por superadmin)
      palenque: {
        nombre:    'Palenque Municipal',
        estado:    'Hidalgo',
        ciudad:    'Pachuca de Soto',
        direccion: 'Av. Principal #100',
        temporada: '2025',
        logoTexto: '🐓',
      },

      // ── Catálogos gestionados por superadmin
      estados: [
        'Aguascalientes','Baja California','Baja California Sur','Campeche',
        'Chiapas','Chihuahua','Ciudad de México','Coahuila','Colima','Durango',
        'Guanajuato','Guerrero','Hidalgo','Jalisco','México','Michoacán',
        'Morelos','Nayarit','Nuevo León','Oaxaca','Puebla','Querétaro',
        'Quintana Roo','San Luis Potosí','Sinaloa','Sonora','Tabasco',
        'Tamaulipas','Tlaxcala','Veracruz','Yucatán','Zacatecas',
      ],
      ciudades: [], // ciudades registradas por superadmin
      palenques: [], // otros palenques registrados

      // ── Datos de peleas
      equipos: [],
      nextEquipoId: 1,
      peleas: [],
      apuestas: [],
      chat: [],
      casaTotal: 0,
      config: { tolerancia: 80, ptsVictoria: 3, ptsEmpate: 1 },
    };

    // Equipos de ejemplo
    const eqDef = [
      { nombre:'Los Guerreros',  gallos:[[2000,'A-001'],[2150,'A-002'],[2300,'A-003'],[2450,'A-004']] },
      { nombre:'Águilas Reales', gallos:[[2050,'B-001'],[2200,'B-002'],[2350,'B-003'],[2500,'B-004']] },
      { nombre:'Sombras Negras', gallos:[[2010,'C-001'],[2160,'C-002'],[2310,'C-003'],[2460,'C-004']] },
      { nombre:'Fuego Rojo',     gallos:[[2030,'D-001'],[2180,'D-002'],[2330,'D-003'],[2480,'D-004']] },
    ];
    eqDef.forEach((eq, i) => {
      inicial.equipos.push({
        id: i+1, nombre: eq.nombre, puntos:0, victorias:0, derrotas:0, empates:0,
        gallos: eq.gallos.map(([peso,anillo], j) => ({ id:(i+1)*100+j, anillo, peso, estado:'disponible' }))
      });
    });
    inicial.nextEquipoId = 5;

    DB._save(inicial);
    return inicial;
  },
  _save(state) { sessionStorage.setItem('gallos_db', JSON.stringify(state)); },
  save(state)  { DB._save(state); },
  getSession() { const s = sessionStorage.getItem('gallos_session'); return s ? JSON.parse(s) : null; },
  setSession(u){ sessionStorage.setItem('gallos_session', JSON.stringify(u)); },
  clearSession(){ sessionStorage.removeItem('gallos_session'); },
};

// ── Helpers
function pesoFmt(g) {
  const kg = Math.floor(g/1000), gr = g%1000;
  return gr===0 ? `${kg} kg` : `${kg} kg ${gr}g`;
}
function creditosFmt(n) { return Number(n).toLocaleString('es-MX'); }

function toast(msg, tipo='info') {
  let wrap = document.getElementById('toast-wrap');
  if (!wrap) { wrap=document.createElement('div'); wrap.id='toast-wrap'; document.body.appendChild(wrap); }
  const t = document.createElement('div');
  t.className=`toast ${tipo}`; t.textContent=msg;
  wrap.appendChild(t);
  setTimeout(()=>t.remove(), 3400);
}

function openModal(id)  { document.getElementById(id)?.classList.add('open'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('open'); }

// ── Guard de autenticación
// role puede ser: 'superadmin' | 'admin' | 'any_admin' | 'user' | null
function requireAuth(role) {
  const s = DB.getSession();
  if (!s) { window.location.href = '../index.html'; return null; }

  if (role === 'any_admin') {
    if (s.role !== 'admin' && s.role !== 'superadmin') {
      window.location.href = '../user/arena.html'; return null;
    }
    return s;
  }
  if (role && s.role !== role) {
    if (s.role === 'superadmin') { window.location.href = '../superadmin/palenque.html'; return null; }
    if (s.role === 'admin')      { window.location.href = '../admin/equipos.html'; return null; }
    window.location.href = '../user/arena.html'; return null;
  }
  return s;
}

function refreshSession() {
  const s = DB.getSession();
  if (!s) return null;
  const state = DB.load();
  const user = state.users.find(u => u.id===s.id);
  if (user) DB.setSession(user);
  return user;
}

// ── Parsear apuesta del chat
function parsearApuesta(texto) {
  const t = texto.toLowerCase().trim();
  let m;
  m = t.match(/^(?:voy\s+)?(\d+)\s*([rv])$/);
  if (m) return { monto:parseInt(m[1]), lado:m[2]==='r'?'rojo':'verde' };
  m = t.match(/^(?:voy\s+)?(\d+)\s+(?:al\s+)?(rojo|verde)$/);
  if (m) return { monto:parseInt(m[1]), lado:m[2] };
  return null;
}

// ══════════════════════════════════════════════════════════════
// APUESTAS — Pool cruzado con casa 10%
// Ejemplo: Juan 5000 rojo · María 3000 verde
//   Enfrentado = min(5000,3000) = 3000
//   Excedente rojo = 2000 → devuelto a Juan
//   Casa (10% de 3000) = 300
//   Pago neto = 2700 → a ganadores proporcional
//   Juan recibe: 5000 + 2700 = 7700 (ganó 2700 neto)
//   Si empate → todos recuperan lo apostado, casa = 0
// ══════════════════════════════════════════════════════════════
function resolverApuestas(state, peleaId, resultado) {
  const aps = (state.apuestas||[]).filter(a => a.peleaId===peleaId);
  if (!aps.length) return { casa:0 };

  const apsR = aps.filter(a=>a.lado==='rojo');
  const apsV = aps.filter(a=>a.lado==='verde');
  const poolR = apsR.reduce((s,a)=>s+a.monto,0);
  const poolV = apsV.reduce((s,a)=>s+a.monto,0);

  if (resultado==='empate') {
    aps.forEach(a => {
      const u = state.users.find(u=>u.id===a.userId);
      if (u) u.credits += a.monto;
      a.resuelta=true; a.ganancia=0; a.totalRecibido=a.monto;
    });
    return { casa:0, descripcion:'Empate — apuestas devueltas al 100%' };
  }

  const apsGan  = resultado==='rojo' ? apsR : apsV;
  const apsPer  = resultado==='rojo' ? apsV : apsR;
  const poolGan = resultado==='rojo' ? poolR : poolV;
  const poolPer = resultado==='rojo' ? poolV : poolR;

  const enfrentado = Math.min(poolGan, poolPer);
  const casa       = Math.floor(enfrentado * 0.10);
  const pagoNeto   = enfrentado - casa;

  apsPer.forEach(a => { a.resuelta=true; a.ganancia=-a.monto; a.totalRecibido=0; });

  apsGan.forEach(a => {
    let ganancia = 0;
    if (poolGan>0 && enfrentado>0) ganancia = Math.floor((a.monto/poolGan)*pagoNeto);
    const total = a.monto + ganancia;
    const u = state.users.find(u=>u.id===a.userId);
    if (u) u.credits += total;
    a.resuelta=true; a.ganancia=ganancia; a.totalRecibido=total;
  });

  state.casaTotal = (state.casaTotal||0) + casa;
  return { casa, enfrentado, pagoNeto };
}

function calcularResumen(apuestas, peleaId) {
  const aps  = apuestas.filter(a=>a.peleaId===peleaId);
  const poolR= aps.filter(a=>a.lado==='rojo').reduce((s,a)=>s+a.monto,0);
  const poolV= aps.filter(a=>a.lado==='verde').reduce((s,a)=>s+a.monto,0);
  const enf  = Math.min(poolR,poolV);
  const casa = Math.floor(enf*0.10);
  return { poolR, poolV, enfrentado:enf, casa, pagoNeto:enf-casa,
           cntR:aps.filter(a=>a.lado==='rojo').length,
           cntV:aps.filter(a=>a.lado==='verde').length };
}