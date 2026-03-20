// Inyecta el sidebar en el elemento #sidebar-host
function injectSidebar(activePage) {
  const s = DB.getSession();
  if (!s) return;
  const base = '../'; // todas las páginas admin están en /admin/
  const links = [
    { page:'equipos',    icon:'🏟',  label:'Equipos',        href:'equipos.html'  },
    { page:'armar',      icon:'⚔️',  label:'Armar Peleas',   href:'armar.html'    },
    { page:'vivo',       icon:'🎥',  label:'Control En Vivo',href:'vivo.html'     },
    { page:'tabla',      icon:'📊',  label:'Tabla General',  href:'tabla.html'    },
    { page:'usuarios',   icon:'👥',  label:'Usuarios',       href:'usuarios.html' },
  ];
  const nav = links.map(l => `
    <a href="${l.href}" class="sidebar-link ${activePage===l.page?'active':''}">
      <span class="s-icon">${l.icon}</span> ${l.label}
    </a>`).join('');

  document.getElementById('sidebar-host').innerHTML = `
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="s-logo">🐓 Gallos</div>
        <div class="s-role">Administrador</div>
      </div>
      <nav class="sidebar-nav">${nav}</nav>
      <div class="sidebar-footer">
        <div class="sidebar-user-name">${s.nombre}</div>
        <div class="sidebar-user-role">Administrador</div>
        <button class="btn btn-ghost btn-sm w-full" onclick="logout()">↩ Cerrar Sesión</button>
      </div>
    </aside>`;
}

function logout() {
  DB.clearSession();
  window.location.href = '../index.html';
}