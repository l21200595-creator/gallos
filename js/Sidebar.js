// Inyecta el sidebar correcto según el rol
function injectSidebar(activePage) {
  const s = DB.getSession();
  if (!s) return;

  const isSuperAdmin = s.role === 'superadmin';
  const isAdmin      = s.role === 'admin';

  // Links según rol
  const linksAdmin = [
    { page:'equipos',  icon:'🏟',  label:'Equipos',         href:'equipos.html'  },
    { page:'armar',    icon:'⚔️',  label:'Armar Peleas',    href:'armar.html'    },
    { page:'vivo',     icon:'🎥',  label:'Control En Vivo', href:'vivo.html'     },
    { page:'tabla',    icon:'📊',  label:'Tabla General',   href:'tabla.html'    },
    { page:'usuarios', icon:'👥',  label:'Usuarios',        href:'usuarios.html' },
    { page:'videos',   icon:'📹',  label:'Videos',          href:'videos.html'   },
  ];

  const linksSuperAdmin = [
    { page:'palenque',  icon:'🏛',  label:'Palenque',        href:'palenque.html'  },
    { page:'ciudades',  icon:'🏙',  label:'Ciudades',         href:'ciudades.html'  },
    { page:'temporada', icon:'📅',  label:'Temporadas',       href:'temporada.html' },
    { page:'admins',    icon:'👑',  label:'Administradores',  href:'admins.html'    },
    { page:'reportes',  icon:'📈',  label:'Reportes',          href:'reportes.html'  },
  ];

  const links = isSuperAdmin ? linksSuperAdmin : linksAdmin;
  const basePath = isSuperAdmin ? '../superadmin/' : '../admin/';

  const nav = links.map(l => `
    <a href="${l.href}" class="sidebar-link ${activePage===l.page?'active':''}">
      <span class="s-icon">${l.icon}</span> ${l.label}
    </a>`).join('');

  const rolLabel = isSuperAdmin ? 'Super Administrador' : 'Administrador de Peleas';
  const rolBadgeColor = isSuperAdmin ? 'var(--rojo-bright)' : 'var(--oro)';

  document.getElementById('sidebar-host').innerHTML = `
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="s-logo">🐓 Gallos</div>
        <div class="s-role" style="color:${rolBadgeColor}">${rolLabel}</div>
      </div>
      <nav class="sidebar-nav">${nav}</nav>
      <div class="sidebar-footer">
        <div class="sidebar-user-name">${s.nombre}</div>
        <div class="sidebar-user-role">${rolLabel}</div>
        <button class="btn btn-ghost btn-sm w-full" onclick="logout()">↩ Cerrar Sesión</button>
      </div>
    </aside>`;
}

function logout() {
  DB.clearSession();
  window.location.href = '../index.html';
}