(() => {
  const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
  const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

  const SECTION_TITLES = {
    home: 'Home',
    helpdesk: 'Helpdesk & Complaints',
    notices: 'Notices & Announcements',
    'lost-found': 'Lost & Found',
    facilities: 'Facility Directory',
    'bus-routes': 'Bus & Routes',
    sports: 'Sports Equipment',
    library: 'Library Desk',
    attendance: 'Attendance Help',
    'my-requests': 'My Requests'
  };

  const DEMO_EXAMPLES = {
    wifi: {
      title: 'Wi-Fi completely down in Library 2nd floor',
      location: 'Central Library, 2nd Floor',
      description:
        'None of the laptops on the 2nd floor can connect to campus Wi-Fi for the past 2 hours and we have an online quiz starting soon.'
    },
    pipe: {
      title: 'Water pipe leaking in Hostel B washroom',
      location: 'Hostel B, 2nd Floor Washroom',
      description:
        'A ceiling pipe is dripping heavily since morning and water is spreading into the hallway near Room 204.'
    },
    lock: {
      title: 'Seminar Hall rear door lock jammed',
      location: 'Academic Block A, Main Seminar Hall',
      description:
        'The electronic lock on the rear exit door is jammed and the hall cannot be locked after evening classes.'
    }
  };

  const state = {
    user: null,
    meta: {
      categories: ['IT Support', 'Facilities', 'Hostel & Mess', 'Academics & Exams', 'Campus Security', 'Library', 'Sports & Athletics', 'General'],
      priorities: ['Urgent', 'High', 'Medium', 'Low'],
      statuses: ['Open', 'In Progress', 'Resolved', 'Closed'],
      aiConfigured: false
    },
    activeSection: 'home',
    helpdeskTab: 'submit',
    selectedEvidenceFile: null,
    selectedEvidenceUrl: null,
    ticketsCache: [],
    geminiApiKey: sessionStorage.getItem('campus_gemini_key') || ''
  };

  // --- Helpers ---

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function badgeClass(value) {
    return `badge-${String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}`;
  }

  function showToast(message, isError = false) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.style.background = isError ? '#be123c' : '#2563eb';
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('show'), 3600);
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (state.geminiApiKey) {
      headers['x-gemini-api-key'] = state.geminiApiKey;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  // --- Sidebar & Navigation ---

  function setupSidebar() {
    const toggle = document.getElementById('sidebar-toggle');
    const sidebar = document.getElementById('portal-sidebar');
    const main = document.getElementById('portal-main');
    const backdrop = document.getElementById('sidebar-backdrop');

    function isDesktop() {
      return window.innerWidth >= 1024;
    }

    function closeDrawer() {
      sidebar.classList.remove('open');
      backdrop.classList.remove('visible');
      toggle.setAttribute('aria-expanded', 'false');
    }

    toggle.addEventListener('click', () => {
      if (isDesktop()) {
        const pinned = sidebar.classList.toggle('desktop-pinned');
        main.classList.toggle('with-pinned-sidebar', pinned);
        toggle.setAttribute('aria-expanded', String(pinned));
      } else {
        const isOpen = sidebar.classList.toggle('open');
        backdrop.classList.toggle('visible', isOpen);
        toggle.setAttribute('aria-expanded', String(isOpen));
      }
    });

    backdrop.addEventListener('click', closeDrawer);

    document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigate(btn.dataset.section);
        if (!isDesktop()) closeDrawer();
      });
    });
  }

  function navigate(section) {
    if (!SECTION_TITLES[section]) section = 'home';
    state.activeSection = section;

    document.querySelectorAll('.portal-section').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `section-${section}`);
    });
    document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === section);
    });
    document.getElementById('header-section-pill').textContent = SECTION_TITLES[section];

    refreshActiveSection();
  }

  function refreshActiveSection() {
    switch (state.activeSection) {
      case 'home':
        loadPortalSummary();
        break;
      case 'helpdesk':
        renderHelpdeskSection();
        break;
      case 'notices':
        loadNotices();
        break;
      case 'lost-found':
        loadLostFound();
        break;
      case 'facilities':
        loadFacilities();
        break;
      case 'bus-routes':
        loadBusRoutes();
        break;
      case 'sports':
        loadSports();
        break;
      case 'library':
        renderLibrarySection();
        break;
      case 'attendance':
        calculateAttendance();
        break;
      case 'my-requests':
        renderMyRequestsSection();
        break;
      default:
        break;
    }
  }

  // --- Auth UI & Session Management ---

  function openAuthModal(tab = 'student') {
    const modal = document.getElementById('auth-modal');
    modal.classList.add('open');
    switchAuthTab(tab);
  }

  function closeAuthModal() {
    document.getElementById('auth-modal').classList.remove('open');
  }

  function switchAuthTab(tab) {
    document.querySelectorAll('.auth-tab-btn').forEach((btn) => {
      const active = btn.dataset.authTab === tab;
      btn.className = active
        ? 'auth-tab-btn py-1.5 rounded-lg text-xs font-semibold bg-white text-blue-700 shadow-sm'
        : 'auth-tab-btn py-1.5 rounded-lg text-xs font-semibold text-slate-600';
    });
    document.getElementById('student-login-form').classList.toggle('hidden', tab !== 'student');
    document.getElementById('student-register-form').classList.toggle('hidden', tab !== 'register');
    document.getElementById('staff-login-form').classList.toggle('hidden', tab !== 'staff');
  }

  function renderAuthChrome() {
    const headerArea = document.getElementById('header-auth-area');
    const sidebarBox = document.getElementById('sidebar-account-box');
    const homeBanner = document.getElementById('home-auth-status-banner');
    const homeCta = document.getElementById('home-signin-cta');

    if (!state.user) {
      headerArea.innerHTML = `
        <button id="open-auth-btn" type="button" class="px-3.5 py-1.5 rounded-lg border border-blue-300 bg-sky-50 text-blue-700 hover:bg-sky-100 text-xs sm:text-sm font-semibold transition">
          Sign In
        </button>
      `;
      document.getElementById('open-auth-btn').addEventListener('click', () => openAuthModal('student'));

      sidebarBox.innerHTML = `
        <div class="p-3 rounded-xl bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-200 space-y-2">
          <div class="text-xs font-semibold text-slate-800">Not Signed In</div>
          <p class="text-[11px] text-slate-500">Sign in to submit complaints, upload evidence, and view your request history.</p>
          <div class="flex gap-1.5">
            <button type="button" onclick="window.portalApp.openAuthModal('student')" class="flex-1 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">Student</button>
            <button type="button" onclick="window.portalApp.openAuthModal('staff')" class="flex-1 py-1.5 rounded-lg border border-violet-300 bg-white text-violet-700 hover:bg-violet-50 text-xs font-semibold">Staff</button>
          </div>
        </div>
      `;

      homeBanner.innerHTML = `
        <div class="demo-banner flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <strong>Security &amp; Role Access:</strong> Public modules (Notices, Directory, Bus Routes, Sports availability) are open. Personal complaints, evidence photos, and Staff Triage require authenticated login.
          </div>
          <button type="button" onclick="window.portalApp.openAuthModal('student')" class="shrink-0 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
            Sign In Now
          </button>
        </div>
      `;
      homeCta.textContent = 'Student / Staff Login';
      homeCta.onclick = () => openAuthModal('student');
    } else {
      const isStaff = state.user.role === 'staff';
      const roleLabel = isStaff ? 'Staff / Admin' : 'Student';
      const badgeTone = isStaff ? 'bg-violet-100 text-violet-800 border-violet-200' : 'bg-sky-100 text-blue-800 border-sky-200';

      headerArea.innerHTML = `
        <button id="open-profile-btn" type="button" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-sky-200 bg-white hover:bg-sky-50 text-xs font-semibold text-slate-800">
          <span class="truncate max-w-[120px]">${escapeHtml(state.user.name)}</span>
          <span class="badge ${badgeTone}">${roleLabel}</span>
        </button>
        <button id="header-logout-btn" type="button" class="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold">
          Logout
        </button>
      `;
      document.getElementById('open-profile-btn').addEventListener('click', openProfileModal);
      document.getElementById('header-logout-btn').addEventListener('click', handleLogout);

      sidebarBox.innerHTML = `
        <div class="p-3 rounded-xl bg-gradient-to-br from-sky-50 via-white to-violet-50 border border-sky-200 space-y-1.5">
          <div class="flex items-center justify-between gap-1">
            <span class="text-xs font-bold text-slate-900 truncate">${escapeHtml(state.user.name)}</span>
            <span class="badge ${badgeTone}">${roleLabel}</span>
          </div>
          <div class="text-[11px] text-slate-600 truncate">${escapeHtml(state.user.email)}</div>
          <div class="flex gap-1.5 pt-1">
            <button type="button" id="sidebar-profile-btn" class="flex-1 py-1 rounded-lg bg-white border border-sky-200 text-blue-700 text-[11px] font-semibold">Profile</button>
            <button type="button" id="sidebar-logout-btn" class="flex-1 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold">Logout</button>
          </div>
        </div>
      `;
      document.getElementById('sidebar-profile-btn').addEventListener('click', openProfileModal);
      document.getElementById('sidebar-logout-btn').addEventListener('click', handleLogout);

      homeBanner.innerHTML = `
        <div class="card p-3.5 border-blue-200 bg-blue-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-blue-900">
          <div>
            Signed in as <strong>${escapeHtml(state.user.name)}</strong> (${escapeHtml(state.user.email)}) • Role: <strong>${roleLabel}</strong>
            ${state.user.isDemoAccount ? '<span class="ml-1 badge badge-sample">DEMO ACCOUNT</span>' : ''}
          </div>
          <button type="button" onclick="window.portalApp.navigate('my-requests')" class="shrink-0 px-3 py-1 rounded-lg bg-blue-600 text-white font-semibold">
            View My Requests
          </button>
        </div>
      `;
      homeCta.textContent = isStaff ? 'Open Staff Dashboard' : 'My Request History';
      homeCta.onclick = () => {
        if (isStaff) {
          state.helpdeskTab = 'staff';
          navigate('helpdesk');
        } else {
          navigate('my-requests');
        }
      };
    }
  }

  async function refreshSession() {
    const data = await apiFetch('/api/auth/me');
    state.user = data.authenticated ? data.user : null;
    if (state.user?.role === 'staff' && state.helpdeskTab === 'student-history') {
      state.helpdeskTab = 'staff';
    } else if (state.user?.role === 'student' && state.helpdeskTab === 'staff') {
      state.helpdeskTab = 'submit';
    }
    renderAuthChrome();
    populateProfileFields();
  }

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      state.user = null;
      state.ticketsCache = [];
      state.helpdeskTab = 'submit';
      renderAuthChrome();
      refreshActiveSection();
      showToast('Signed out securely.');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function openProfileModal() {
    if (!state.user) return openAuthModal('student');
    document.getElementById('prof-name').value = state.user.name || '';
    document.getElementById('prof-email').value = state.user.email || '';
    document.getElementById('prof-phone').value = state.user.phone || '';
    document.getElementById('prof-role-info').textContent =
      `Account Role: ${state.user.role === 'staff' ? 'Staff / Admin' : 'Student'}${state.user.department ? ' • ' + state.user.department : ''}`;
    document.getElementById('profile-modal').classList.add('open');
  }

  function populateProfileFields() {
    const nameEl = document.getElementById('ticket-name');
    const emailEl = document.getElementById('ticket-email');
    const phoneEl = document.getElementById('ticket-phone');
    if (state.user) {
      if (nameEl) nameEl.value = state.user.name || '';
      if (emailEl) emailEl.value = state.user.email || '';
      if (phoneEl && !phoneEl.value) phoneEl.value = state.user.phone || '';
    } else {
      if (nameEl) nameEl.value = '';
      if (emailEl) emailEl.value = '';
    }
  }

  function setupAuthHandlers() {
    document.getElementById('close-auth-modal').addEventListener('click', closeAuthModal);
    document.querySelectorAll('.auth-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
    });

    document.querySelectorAll('.fill-demo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.role === 'staff') {
          document.getElementById('staff-login-email').value = btn.dataset.email;
          document.getElementById('staff-login-password').value = btn.dataset.pass;
        } else {
          document.getElementById('stu-login-email').value = btn.dataset.email;
          document.getElementById('stu-login-password').value = btn.dataset.pass;
        }
      });
    });

    document.getElementById('student-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('stu-login-error');
      errEl.classList.add('hidden');
      try {
        const email = document.getElementById('stu-login-email').value.trim();
        const password = document.getElementById('stu-login-password').value;
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, portalType: 'student' })
        });
        state.user = data.user;
        state.helpdeskTab = 'submit';
        closeAuthModal();
        renderAuthChrome();
        populateProfileFields();
        refreshActiveSection();
        showToast(`Welcome back, ${data.user.name}!`);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    });

    document.getElementById('student-register-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('reg-error');
      errEl.classList.add('hidden');
      try {
        const payload = {
          name: document.getElementById('reg-name').value.trim(),
          email: document.getElementById('reg-email').value.trim(),
          phone: document.getElementById('reg-phone').value.trim(),
          password: document.getElementById('reg-password').value
        };
        const data = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        state.user = data.user;
        state.helpdeskTab = 'submit';
        closeAuthModal();
        renderAuthChrome();
        populateProfileFields();
        refreshActiveSection();
        showToast('Student account created and signed in!');
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    });

    document.getElementById('staff-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('staff-login-error');
      errEl.classList.add('hidden');
      try {
        const email = document.getElementById('staff-login-email').value.trim();
        const password = document.getElementById('staff-login-password').value;
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password, portalType: 'staff' })
        });
        state.user = data.user;
        state.helpdeskTab = 'staff';
        closeAuthModal();
        renderAuthChrome();
        populateProfileFields();
        refreshActiveSection();
        showToast(`Signed in as Staff: ${data.user.name}`);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    });

    document.getElementById('close-profile-modal').addEventListener('click', () => {
      document.getElementById('profile-modal').classList.remove('open');
    });
    document.getElementById('profile-logout-btn').addEventListener('click', () => {
      document.getElementById('profile-modal').classList.remove('open');
      handleLogout();
    });
    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const name = document.getElementById('prof-name').value.trim();
        const phone = document.getElementById('prof-phone').value.trim();
        const data = await apiFetch('/api/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify({ name, phone })
        });
        state.user = data.user;
        renderAuthChrome();
        populateProfileFields();
        document.getElementById('profile-modal').classList.remove('open');
        showToast('Profile updated.');
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  // --- Home KPIs ---

  async function loadPortalSummary() {
    try {
      const s = await apiFetch('/api/portal-summary');
      document.getElementById('kpi-active-helpdesk').textContent = s.activeHelpdeskCount;
      document.getElementById('kpi-urgent-helpdesk').textContent = s.urgentHelpdeskCount;
      document.getElementById('kpi-notices').textContent = s.noticesCount;
      document.getElementById('kpi-lost-found').textContent = s.unclaimedLostFoundCount;
      document.getElementById('kpi-sports').textContent = `${s.availableSportsCount}/${s.totalSportsCount}`;
    } catch {
      // Ignore transient errors on home summary
    }
  }

  // --- Helpdesk, Photo Evidence & RBAC ---

  function clearEvidenceFile() {
    state.selectedEvidenceFile = null;
    if (state.selectedEvidenceUrl) {
      URL.revokeObjectURL(state.selectedEvidenceUrl);
      state.selectedEvidenceUrl = null;
    }
    const input = document.getElementById('ticket-evidence');
    if (input) input.value = '';
    document.getElementById('evidence-preview-box').classList.add('hidden');
    document.getElementById('evidence-error').classList.add('hidden');
  }

  function setupEvidenceUpload() {
    const fileInput = document.getElementById('ticket-evidence');
    const errEl = document.getElementById('evidence-error');
    const previewBox = document.getElementById('evidence-preview-box');
    const previewImg = document.getElementById('evidence-preview-img');
    const metaEl = document.getElementById('evidence-file-meta');

    fileInput.addEventListener('change', () => {
      errEl.classList.add('hidden');
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        clearEvidenceFile();
        return;
      }
      if (!ALLOWED_MIMES.has(file.type)) {
        clearEvidenceFile();
        errEl.textContent = 'Invalid format. Please choose a JPG, PNG, or WEBP image.';
        errEl.classList.remove('hidden');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        clearEvidenceFile();
        errEl.textContent = `Image exceeds 3 MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`;
        errEl.classList.remove('hidden');
        return;
      }

      if (state.selectedEvidenceUrl) {
        URL.revokeObjectURL(state.selectedEvidenceUrl);
      }
      state.selectedEvidenceFile = file;
      state.selectedEvidenceUrl = URL.createObjectURL(file);
      previewImg.src = state.selectedEvidenceUrl;
      metaEl.textContent = `${file.name} • ${(file.size / 1024).toFixed(1)} KB`;
      previewBox.classList.remove('hidden');
    });

    document.getElementById('remove-evidence-btn').addEventListener('click', clearEvidenceFile);
  }

  function renderHelpdeskSection() {
    const subtabsEl = document.getElementById('helpdesk-subtabs');
    const gateEl = document.getElementById('helpdesk-auth-gate');
    const submitView = document.getElementById('helpdesk-submit-view');
    const stuHistoryView = document.getElementById('helpdesk-student-history-view');
    const staffView = document.getElementById('helpdesk-staff-view');

    if (!state.user) {
      subtabsEl.innerHTML = '';
      gateEl.classList.remove('hidden');
      submitView.classList.add('hidden');
      stuHistoryView.classList.add('hidden');
      staffView.classList.add('hidden');
      return;
    }

    gateEl.classList.add('hidden');
    populateProfileFields();

    const isStaff = state.user.role === 'staff';
    // Never expose staff tab or controls to students!
    const tabs = isStaff
      ? [
          { id: 'staff', label: 'Staff Triage Dashboard' },
          { id: 'submit', label: 'Submit Complaint' }
        ]
      : [
          { id: 'submit', label: 'Submit Complaint' },
          { id: 'student-history', label: 'My Request History' }
        ];

    if (!tabs.some((t) => t.id === state.helpdeskTab)) {
      state.helpdeskTab = tabs[0].id;
    }

    subtabsEl.innerHTML = tabs
      .map((t) => {
        const active = state.helpdeskTab === t.id;
        return `<button type="button" data-htab="${t.id}" class="px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition ${
          active
            ? 'bg-blue-600 text-white shadow-sm'
            : 'bg-white border border-slate-200 text-slate-700 hover:bg-blue-50'
        }">${escapeHtml(t.label)}</button>`;
      })
      .join('');

    subtabsEl.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.helpdeskTab = btn.dataset.htab;
        renderHelpdeskSection();
      });
    });

    submitView.classList.toggle('hidden', state.helpdeskTab !== 'submit');
    stuHistoryView.classList.toggle('hidden', isStaff || state.helpdeskTab !== 'student-history');
    staffView.classList.toggle('hidden', !isStaff || state.helpdeskTab !== 'staff');

    if (!isStaff && state.helpdeskTab === 'student-history') {
      loadStudentTickets();
    } else if (isStaff && state.helpdeskTab === 'staff') {
      loadStaffTickets();
    }
  }

  function renderHistoryTimeline(history = []) {
    if (!history.length) return '';
    return `
      <div class="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
        <div class="text-[11px] font-bold uppercase tracking-wide text-slate-400">Activity &amp; Staff Updates</div>
        ${history
          .map(
            (h) => `
          <div class="text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 bg-slate-50 rounded-lg px-2.5 py-1.5">
            <span><strong>${escapeHtml(h.actor)}:</strong> ${escapeHtml(h.action)}</span>
            <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(formatDate(h.at))}</span>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  async function loadStudentTickets() {
    const container = document.getElementById('student-tickets-list');
    container.innerHTML = '<div class="card p-5 text-sm text-slate-500">Loading your request history...</div>';
    try {
      const data = await apiFetch('/api/tickets');
      const tickets = data.tickets || [];
      if (!tickets.length) {
        container.innerHTML =
          '<div class="card p-6 text-sm text-slate-500">You have not submitted any complaints yet. Switch to <strong>Submit Complaint</strong> to create one.</div>';
        return;
      }
      container.innerHTML = tickets
        .map(
          (t) => `
        <article class="card p-5 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800">${escapeHtml(t.id)}</span>
              <span class="badge ${badgeClass(t.priority)}">${escapeHtml(t.priority)}</span>
              <span class="badge ${badgeClass(t.status)}">${escapeHtml(t.status)}</span>
              <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(t.category)}</span>
            </div>
            <span class="text-xs text-slate-400">${escapeHtml(formatDate(t.createdAt))}</span>
          </div>
          <h3 class="font-bold text-slate-900">${escapeHtml(t.title)}</h3>
          <p class="text-sm text-slate-600">${escapeHtml(t.description)}</p>
          <div class="text-xs text-slate-500">
            <strong>Location:</strong> ${escapeHtml(t.location)} • <strong>AI Summary:</strong> ${escapeHtml(t.aiSummary)}
          </div>
          ${
            t.staffNote
              ? `<div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"><strong>Latest Staff Update:</strong> ${escapeHtml(t.staffNote)}</div>`
              : ''
          }
          ${
            t.evidence
              ? `<div class="pt-1">
                  <button type="button" onclick="window.portalApp.openEvidenceModal('${escapeHtml(t.id)}', '${escapeHtml(t.evidence.url)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100">
                    &#128247; View Attached Photo Evidence (${escapeHtml(t.evidence.originalName)})
                  </button>
                </div>`
              : ''
          }
          ${renderHistoryTimeline(t.history)}
        </article>
      `
        )
        .join('');
    } catch (err) {
      container.innerHTML = `<div class="card p-5 text-sm text-rose-600">${escapeHtml(err.message)}</div>`;
    }
  }

  async function loadStaffTickets() {
    if (state.user?.role !== 'staff') return;
    const container = document.getElementById('staff-tickets-list');
    const q = document.getElementById('staff-filter-q').value.trim();
    const category = document.getElementById('staff-filter-category').value || 'All';
    const priority = document.getElementById('staff-filter-priority').value || 'All';
    const status = document.getElementById('staff-filter-status').value || 'All';

    const params = new URLSearchParams({ category, priority, status });
    if (q) params.set('q', q);

    try {
      const [filteredData, allData] = await Promise.all([
        apiFetch(`/api/tickets?${params.toString()}`),
        apiFetch('/api/tickets')
      ]);
      const allTickets = allData.tickets || [];
      state.ticketsCache = filteredData.tickets || [];

      document.getElementById('staff-kpi-total').textContent = allTickets.length;
      document.getElementById('staff-kpi-open').textContent = allTickets.filter(
        (t) => t.status === 'Open' || t.status === 'In Progress'
      ).length;
      document.getElementById('staff-kpi-urgent').textContent = allTickets.filter(
        (t) => (t.priority === 'Urgent' || t.priority === 'High') && t.status !== 'Resolved' && t.status !== 'Closed'
      ).length;
      document.getElementById('staff-kpi-resolved').textContent = allTickets.filter(
        (t) => t.status === 'Resolved' || t.status === 'Closed'
      ).length;

      if (!state.ticketsCache.length) {
        container.innerHTML = '<div class="card p-6 text-sm text-slate-500">No tickets match the current filters.</div>';
        return;
      }

      container.innerHTML = state.ticketsCache
        .map(
          (t) => `
        <article class="card p-5 space-y-2.5">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-900 text-white">${escapeHtml(t.id)}</span>
              <span class="badge ${badgeClass(t.priority)}">${escapeHtml(t.priority)}</span>
              <span class="badge ${badgeClass(t.status)}">${escapeHtml(t.status)}</span>
              <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(t.category)}</span>
            </div>
            <button type="button" onclick="window.portalApp.openManageTicketModal('${escapeHtml(t.id)}')" class="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">
              Manage Ticket
            </button>
          </div>
          <h3 class="font-bold text-slate-900">${escapeHtml(t.title)}</h3>
          <p class="text-sm text-slate-600">${escapeHtml(t.description)}</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
            <div><strong>Reporter:</strong> ${escapeHtml(t.reporterName)} (${escapeHtml(t.reporterEmail)})${t.reporterPhone ? ` • ${escapeHtml(t.reporterPhone)}` : ''}</div>
            <div><strong>Location:</strong> ${escapeHtml(t.location)} • <strong>Submitted:</strong> ${escapeHtml(formatDate(t.createdAt))}</div>
            <div class="sm:col-span-2"><strong>AI Triage:</strong> ${escapeHtml(t.aiSummary)} — <em>Suggested:</em> ${escapeHtml(t.suggestedAction)}</div>
          </div>
          ${
            t.evidence
              ? `<div>
                  <button type="button" onclick="window.portalApp.openEvidenceModal('${escapeHtml(t.id)}', '${escapeHtml(t.evidence.url)}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100">
                    &#128247; Inspect Photo Evidence (${escapeHtml(t.evidence.originalName)})
                  </button>
                </div>`
              : ''
          }
          ${renderHistoryTimeline(t.history)}
        </article>
      `
        )
        .join('');
    } catch (err) {
      container.innerHTML = `<div class="card p-5 text-sm text-rose-600">${escapeHtml(err.message)}</div>`;
    }
  }

  function openEvidenceModal(ticketId, url) {
    document.getElementById('evidence-modal-title').textContent = `Photo Evidence — ${ticketId}`;
    document.getElementById('evidence-modal-img').src = `${url}?t=${Date.now()}`;
    document.getElementById('evidence-modal').classList.add('open');
  }

  function openManageTicketModal(ticketId) {
    if (state.user?.role !== 'staff') return;
    const t = state.ticketsCache.find((item) => item.id === ticketId);
    if (!t) return;
    document.getElementById('manage-ticket-id').value = t.id;
    document.getElementById('manage-modal-title').textContent = `Manage ${t.id}`;
    document.getElementById('manage-ticket-meta').innerHTML = `
      <div><strong>Title:</strong> ${escapeHtml(t.title)}</div>
      <div><strong>Reporter:</strong> ${escapeHtml(t.reporterName)} (${escapeHtml(t.reporterEmail)})</div>
      <div><strong>Location:</strong> ${escapeHtml(t.location)}</div>
    `;
    document.getElementById('manage-status').value = t.status;
    document.getElementById('manage-priority').value = t.priority;
    document.getElementById('manage-category').value = t.category;
    document.getElementById('manage-note').value = t.staffNote || '';
    document.getElementById('manage-ticket-modal').classList.add('open');
  }

  function setupHelpdeskForms() {
    document.querySelectorAll('.demo-example-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ex = DEMO_EXAMPLES[btn.dataset.example];
        if (!ex) return;
        document.getElementById('ticket-title').value = ex.title;
        document.getElementById('ticket-location').value = ex.location;
        document.getElementById('ticket-description').value = ex.description;
      });
    });

    document.getElementById('preview-triage-btn').addEventListener('click', async () => {
      const title = document.getElementById('ticket-title').value.trim();
      const location = document.getElementById('ticket-location').value.trim();
      const description = document.getElementById('ticket-description').value.trim();
      const outEl = document.getElementById('triage-preview-output');
      try {
        const triage = await apiFetch('/api/triage-preview', {
          method: 'POST',
          body: JSON.stringify({ title, location, description })
        });
        outEl.innerHTML = `
          <div class="flex flex-wrap gap-1.5">
            <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(triage.category)}</span>
            <span class="badge ${badgeClass(triage.priority)}">${escapeHtml(triage.priority)}</span>
            <span class="badge badge-sample">${escapeHtml(triage.mode)}</span>
          </div>
          <div><strong>Summary:</strong> ${escapeHtml(triage.summary)}</div>
          <div class="text-xs text-slate-600"><strong>Suggested Action:</strong> ${escapeHtml(triage.suggestedAction)}</div>
        `;
        outEl.classList.remove('hidden');
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById('ticket-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('ticket-form-error');
      errEl.classList.add('hidden');

      const title = document.getElementById('ticket-title').value.trim();
      const location = document.getElementById('ticket-location').value.trim();
      const description = document.getElementById('ticket-description').value.trim();
      const reporterPhone = document.getElementById('ticket-phone').value.trim();

      if (reporterPhone && !/^[+\d][\d\s\-()]{6,19}$/.test(reporterPhone)) {
        errEl.textContent = 'Optional phone number format looks invalid (7–15 digits).';
        errEl.classList.remove('hidden');
        return;
      }

      const formData = new FormData();
      formData.append('title', title);
      formData.append('location', location);
      formData.append('description', description);
      formData.append('reporterPhone', reporterPhone);
      if (state.selectedEvidenceFile) {
        formData.append('evidence', state.selectedEvidenceFile);
      }

      try {
        const data = await apiFetch('/api/tickets', {
          method: 'POST',
          body: formData
        });
        const t = data.ticket;
        const conf = document.getElementById('ticket-confirmation-card');
        conf.innerHTML = `
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase text-emerald-800">Ticket Created</span>
            <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-700 text-white">${escapeHtml(t.id)}</span>
          </div>
          <div class="text-sm font-bold text-slate-900">${escapeHtml(t.title)}</div>
          <div class="text-xs text-slate-700">Assigned to <strong>${escapeHtml(t.category)}</strong> • Priority: <strong>${escapeHtml(t.priority)}</strong></div>
          ${t.evidence ? `<div class="text-xs text-emerald-800">&#128247; Photo evidence attached (${escapeHtml(t.evidence.originalName)})</div>` : ''}
        `;
        conf.classList.remove('hidden');
        document.getElementById('ticket-title').value = '';
        document.getElementById('ticket-location').value = '';
        document.getElementById('ticket-description').value = '';
        clearEvidenceFile();
        showToast(`Submitted ${t.id} to ${t.category}!`);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove('hidden');
      }
    });

    document.getElementById('refresh-student-history-btn').addEventListener('click', loadStudentTickets);

    ['staff-filter-q', 'staff-filter-category', 'staff-filter-priority', 'staff-filter-status'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener(id === 'staff-filter-q' ? 'input' : 'change', loadStaffTickets);
    });

    document.getElementById('staff-reset-demo-btn').addEventListener('click', async () => {
      try {
        await apiFetch('/api/admin/reset', { method: 'POST' });
        showToast('Sample dataset restored.');
        loadStaffTickets();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById('close-manage-modal').addEventListener('click', () => {
      document.getElementById('manage-ticket-modal').classList.remove('open');
    });
    document.getElementById('cancel-manage-btn').addEventListener('click', () => {
      document.getElementById('manage-ticket-modal').classList.remove('open');
    });
    document.getElementById('manage-ticket-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('manage-ticket-id').value;
      try {
        await apiFetch(`/api/tickets/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: document.getElementById('manage-status').value,
            priority: document.getElementById('manage-priority').value,
            category: document.getElementById('manage-category').value,
            staffNote: document.getElementById('manage-note').value
          })
        });
        document.getElementById('manage-ticket-modal').classList.remove('open');
        showToast(`Updated ${id}.`);
        loadStaffTickets();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById('close-evidence-modal').addEventListener('click', () => {
      document.getElementById('evidence-modal').classList.remove('open');
    });
  }

  // --- Notices ---

  async function loadNotices() {
    const actionsEl = document.getElementById('notices-staff-actions');
    const isStaff = state.user?.role === 'staff';
    actionsEl.innerHTML = isStaff
      ? `<button type="button" id="open-notice-form-btn" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold">+ Post Notice</button>`
      : '';
    if (isStaff) {
      document.getElementById('open-notice-form-btn').addEventListener('click', () => {
        document.getElementById('notice-create-form').classList.toggle('hidden');
      });
    } else {
      document.getElementById('notice-create-form').classList.add('hidden');
    }

    const q = document.getElementById('notices-search').value.trim();
    const category = document.getElementById('notices-filter-category').value;
    const params = new URLSearchParams({ category });
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/notices?${params.toString()}`);
    const list = data.notices || [];
    const el = document.getElementById('notices-list');
    if (!list.length) {
      el.innerHTML = '<div class="card p-5 text-sm text-slate-500">No matching notices found.</div>';
      return;
    }
    el.innerHTML = list
      .map(
        (n) => `
      <article class="card p-5 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(n.category)}</span>
          <div class="flex items-center gap-1.5">
            ${n.isSample ? '<span class="badge badge-sample">Sample</span>' : ''}
            <span class="text-xs text-slate-400">${escapeHtml(n.date)}</span>
          </div>
        </div>
        <h3 class="font-bold text-slate-900">${escapeHtml(n.title)}</h3>
        <p class="text-sm text-slate-600">${escapeHtml(n.description)}</p>
        <div class="text-xs text-slate-400">Posted by ${escapeHtml(n.postedBy)}</div>
      </article>
    `
      )
      .join('');
  }

  // --- Lost & Found ---

  async function loadLostFound() {
    const q = document.getElementById('lf-search').value.trim();
    const type = document.getElementById('lf-filter-type').value;
    const status = document.getElementById('lf-filter-status').value;
    const params = new URLSearchParams({ type, status });
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/lost-found?${params.toString()}`);
    const items = data.items || [];
    const el = document.getElementById('lf-list');
    if (!items.length) {
      el.innerHTML = '<div class="card p-5 text-sm text-slate-500">No matching Lost &amp; Found items.</div>';
      return;
    }
    const isStaff = state.user?.role === 'staff';
    el.innerHTML = items
      .map((item) => {
        const canToggle = Boolean(state.user && (isStaff || item.isOwner));
        const nextStatus = item.status === 'Claimed' ? 'Unclaimed' : 'Claimed';
        return `
        <article class="card p-5 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span class="font-mono text-xs font-bold text-slate-700">${escapeHtml(item.id)}</span>
              <span class="badge ${badgeClass(item.type)}">${escapeHtml(item.type)}</span>
              <span class="badge ${badgeClass(item.status)}">${escapeHtml(item.status)}</span>
              ${item.isSample ? '<span class="badge badge-sample">Sample</span>' : ''}
            </div>
            <span class="text-xs text-slate-400">${escapeHtml(item.date)}</span>
          </div>
          <h3 class="font-bold text-slate-900">${escapeHtml(item.itemName)}</h3>
          <p class="text-sm text-slate-600">${escapeHtml(item.description || 'No additional notes.')}</p>
          <div class="text-xs text-slate-500">
            <strong>Location:</strong> ${escapeHtml(item.location)} • <strong>Reported by:</strong> ${escapeHtml(item.reporterLabel)}
          </div>
          ${
            canToggle
              ? `<div class="pt-1">
                  <button type="button" onclick="window.portalApp.toggleLostFound('${escapeHtml(item.id)}', '${nextStatus}')" class="px-3 py-1.5 rounded-lg border border-blue-300 text-blue-700 hover:bg-blue-50 text-xs font-semibold">
                    ${item.status === 'Claimed' ? 'Reopen as Unclaimed' : 'Mark Claimed'}
                  </button>
                </div>`
              : ''
          }
        </article>
      `;
      })
      .join('');
  }

  async function toggleLostFound(id, status) {
    try {
      await apiFetch(`/api/lost-found/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      showToast(`Updated ${id} to ${status}.`);
      loadLostFound();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // --- Facilities ---

  async function loadFacilities() {
    const q = document.getElementById('facilities-search').value.trim();
    const data = await apiFetch(`/api/facilities${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    const list = data.facilities || [];
    const el = document.getElementById('facilities-list');
    if (!list.length) {
      el.innerHTML = '<div class="card p-5 text-sm text-slate-500">No departments matched your search.</div>';
      return;
    }
    el.innerHTML = list
      .map(
        (f) => `
      <article class="card p-5 space-y-2.5 flex flex-col justify-between">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(f.category)}</span>
            ${f.isSample ? '<span class="badge badge-sample">Sample</span>' : ''}
          </div>
          <h3 class="font-bold text-slate-900">${escapeHtml(f.name)}</h3>
          <div class="text-xs text-slate-600 space-y-1">
            <div><strong>Location:</strong> ${escapeHtml(f.location)}</div>
            <div><strong>Contact:</strong> ${escapeHtml(f.contactPerson)} (${escapeHtml(f.contactInfo)})</div>
            <div><strong>Hours:</strong> ${escapeHtml(f.hours)}</div>
          </div>
          <div class="flex flex-wrap gap-1.5 pt-1">
            ${(f.handles || [])
              .map((h) => `<span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">${escapeHtml(h)}</span>`)
              .join('')}
          </div>
        </div>
        <div class="pt-2">
          <button type="button" onclick="window.portalApp.reportIssueAt('${escapeHtml(f.location)}')" class="text-xs font-semibold text-blue-700 hover:underline">
            Report an Issue Here &rarr;
          </button>
        </div>
      </article>
    `
      )
      .join('');
  }

  function reportIssueAt(location) {
    state.helpdeskTab = 'submit';
    navigate('helpdesk');
    const locInput = document.getElementById('ticket-location');
    if (locInput) locInput.value = location;
  }

  // --- Bus & Routes ---

  async function loadBusRoutes() {
    const data = await apiFetch('/api/bus-routes');
    const routes = data.routes || [];
    document.getElementById('bus-routes-list').innerHTML = routes
      .map(
        (r) => `
      <article class="card p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <span class="font-mono text-xs font-bold text-blue-700">${escapeHtml(r.id)}</span>
          <span class="badge badge-sample">Sample Static</span>
        </div>
        <h3 class="font-bold text-slate-900">${escapeHtml(r.routeName)}</h3>
        <div class="text-xs text-slate-600">
          <strong>Stops:</strong> ${(r.stops || []).map(escapeHtml).join(' &rarr; ')}
        </div>
        <div class="text-xs space-y-1 bg-slate-50 rounded-xl p-3">
          <div><strong>Morning:</strong> ${(r.morningDepartures || []).map(escapeHtml).join(', ')}</div>
          <div><strong>Evening:</strong> ${(r.eveningDepartures || []).map(escapeHtml).join(', ')}</div>
        </div>
        <p class="text-[11px] text-slate-400">${escapeHtml(r.notes)}</p>
      </article>
    `
      )
      .join('');
  }

  // --- Sports Equipment ---

  async function loadSports() {
    const q = document.getElementById('sports-search').value.trim();
    const status = document.getElementById('sports-filter-status').value;
    const params = new URLSearchParams({ status });
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/sports?${params.toString()}`);
    const summary = data.summary || { total: 0, available: 0, issued: 0 };
    document.getElementById('sports-total').textContent = summary.total;
    document.getElementById('sports-available').textContent = summary.available;
    document.getElementById('sports-issued').textContent = summary.issued;

    const isStaff = state.user?.role === 'staff';
    const items = data.items || [];
    const el = document.getElementById('sports-list');
    if (!items.length) {
      el.innerHTML = '<div class="card p-5 text-sm text-slate-500">No sports equipment matched.</div>';
      return;
    }
    el.innerHTML = items
      .map(
        (item) => `
      <article class="card p-5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span class="font-mono text-xs font-bold text-slate-700">${escapeHtml(item.id)}</span>
            <span class="badge ${badgeClass(item.status)}">${escapeHtml(item.status)}</span>
            ${item.isSample ? '<span class="badge badge-sample">Sample</span>' : ''}
          </div>
          <span class="text-xs text-slate-500">${escapeHtml(item.category)}</span>
        </div>
        <h3 class="font-bold text-slate-900">${escapeHtml(item.name)}</h3>
        <div class="text-xs text-slate-600">
          <strong>Desk:</strong> ${escapeHtml(item.counter)}
          ${item.borrower ? ` • <strong>Issued to:</strong> ${escapeHtml(item.borrower)}` : ''}
        </div>
        ${
          isStaff
            ? `<div class="pt-1 flex flex-wrap gap-2">
                ${
                  item.status === 'Available'
                    ? `<button type="button" onclick="window.portalApp.toggleSports('${escapeHtml(item.id)}', 'Issued')" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">Mark Issued (Staff)</button>`
                    : `<button type="button" onclick="window.portalApp.toggleSports('${escapeHtml(item.id)}', 'Available')" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Mark Available (Returned)</button>`
                }
              </div>`
            : ''
        }
      </article>
    `
      )
      .join('');
  }

  async function toggleSports(id, nextStatus) {
    let borrower = '';
    if (nextStatus === 'Issued') {
      borrower = window.prompt('Enter borrower name / team (optional):', 'Campus Student') || 'Campus Student';
    }
    try {
      await apiFetch(`/api/sports/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, borrower })
      });
      showToast(`Updated ${id} to ${nextStatus}.`);
      loadSports();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // --- Library Desk ---

  async function renderLibrarySection() {
    const gate = document.getElementById('library-auth-gate');
    const content = document.getElementById('library-authed-content');
    if (!state.user) {
      gate.classList.remove('hidden');
      content.classList.add('hidden');
      return;
    }
    gate.classList.add('hidden');
    content.classList.remove('hidden');
    loadLibraryRequests();
  }

  async function loadLibraryRequests() {
    if (!state.user) return;
    const q = document.getElementById('lib-search').value.trim();
    const status = document.getElementById('lib-filter-status').value;
    const params = new URLSearchParams({ status });
    if (q) params.set('q', q);

    const data = await apiFetch(`/api/library-requests?${params.toString()}`);
    const list = data.requests || [];
    const el = document.getElementById('library-requests-list');
    const isStaff = state.user.role === 'staff';

    if (!list.length) {
      el.innerHTML = '<div class="card p-5 text-sm text-slate-500">No library requests found for your account.</div>';
      return;
    }

    el.innerHTML = list
      .map(
        (r) => `
      <article class="card p-5 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono text-xs font-bold text-slate-800">${escapeHtml(r.id)}</span>
            <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(r.requestType)}</span>
            <span class="badge ${badgeClass(r.status)}">${escapeHtml(r.status)}</span>
            ${r.isSample ? '<span class="badge badge-sample">Sample</span>' : ''}
          </div>
          <span class="text-xs text-slate-400">${escapeHtml(formatDate(r.createdAt))}</span>
        </div>
        <h3 class="font-bold text-slate-900">${escapeHtml(r.bookTitle)}</h3>
        <div class="text-xs text-slate-600">
          ${r.bookCode ? `<strong>Code:</strong> ${escapeHtml(r.bookCode)} • ` : ''}
          <strong>Student:</strong> ${escapeHtml(r.studentName)} (${escapeHtml(r.studentEmail)})
        </div>
        ${r.notes ? `<p class="text-xs text-slate-600">${escapeHtml(r.notes)}</p>` : ''}
        ${
          r.librarianNote
            ? `<div class="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"><strong>Librarian Note:</strong> ${escapeHtml(r.librarianNote)}</div>`
            : ''
        }
        ${
          isStaff
            ? `<details class="pt-1 text-xs">
                <summary class="cursor-pointer font-semibold text-blue-700">Desk Staff Update (Staff Only)</summary>
                <form class="mt-2 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2" onsubmit="window.portalApp.updateLibraryStatus(event, '${escapeHtml(r.id)}')">
                  <div class="flex flex-wrap gap-2">
                    <select name="status" class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white">
                      ${['Pending', 'Approved', 'Completed', 'Rejected']
                        .map((s) => `<option value="${s}" ${r.status === s ? 'selected' : ''}>${s}</option>`)
                        .join('')}
                    </select>
                    <input name="note" type="text" value="${escapeHtml(r.librarianNote || '')}" placeholder="Librarian note..." class="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white" />
                    <button type="submit" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Save</button>
                  </div>
                </form>
              </details>`
            : ''
        }
      </article>
    `
      )
      .join('');
  }

  async function updateLibraryStatus(e, id) {
    e.preventDefault();
    const form = e.target;
    try {
      await apiFetch(`/api/library-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: form.status.value,
          librarianNote: form.note.value
        })
      });
      showToast(`Updated ${id}.`);
      loadLibraryRequests();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // --- Attendance Calculator ---

  function calculateAttendance() {
    const attended = Math.max(0, Number(document.getElementById('att-attended').value) || 0);
    const total = Math.max(1, Number(document.getElementById('att-total').value) || 1);
    const pct = Math.min(100, (attended / total) * 100);
    const box = document.getElementById('att-result-box');

    let guidance = '';
    if (pct >= 75) {
      const canMiss = Math.floor(attended / 0.75 - total);
      guidance = `You meet the sample 75% requirement. You can miss up to <strong>${Math.max(0, canMiss)}</strong> upcoming classes and remain at 75%.`;
    } else {
      const need = Math.ceil((0.75 * total - attended) / 0.25);
      guidance = `Below the sample 75% benchmark. Attend the next <strong>${Math.max(1, need)}</strong> consecutive classes to reach 75%.`;
    }
    box.innerHTML = `
      <div class="text-lg font-bold text-blue-900">Current Attendance: ${pct.toFixed(1)}%</div>
      <div class="text-xs text-blue-800 mt-1">${guidance}</div>
    `;
  }

  // --- My Requests (Unified Personal History) ---

  async function renderMyRequestsSection() {
    const gate = document.getElementById('my-requests-auth-gate');
    const content = document.getElementById('my-requests-content');
    if (!state.user) {
      gate.classList.remove('hidden');
      content.classList.add('hidden');
      return;
    }
    gate.classList.add('hidden');
    content.classList.remove('hidden');
    loadMyRequests();
  }

  async function loadMyRequests() {
    if (!state.user) return;
    const listEl = document.getElementById('my-requests-list');
    listEl.innerHTML = '<div class="card p-5 text-sm text-slate-500">Loading your history...</div>';

    try {
      const [ticketData, libData, lfData] = await Promise.all([
        apiFetch('/api/tickets'),
        apiFetch('/api/library-requests'),
        apiFetch('/api/lost-found')
      ]);

      const ownEmail = state.user.email.toLowerCase();
      const myTickets = (ticketData.tickets || [])
        .filter((t) => state.user.role === 'staff' || String(t.reporterEmail).toLowerCase() === ownEmail)
        .map((t) => ({
          kind: 'helpdesk',
          id: t.id,
          title: t.title,
          subtitle: `${t.category} • ${t.priority} • ${t.location}`,
          status: t.status,
          date: t.createdAt,
          note: t.staffNote,
          history: t.history,
          evidence: t.evidence
        }));

      const myLib = (libData.requests || []).map((r) => ({
        kind: 'library',
        id: r.id,
        title: `${r.requestType}: ${r.bookTitle}`,
        subtitle: r.bookCode ? `Call #${r.bookCode}` : 'Central Library Desk',
        status: r.status,
        date: r.createdAt,
        note: r.librarianNote,
        history: r.history
      }));

      const myLf = (lfData.items || [])
        .filter((i) => i.isOwner)
        .map((i) => ({
          kind: 'lost-found',
          id: i.id,
          title: `${i.type}: ${i.itemName}`,
          subtitle: i.location,
          status: i.status,
          date: i.createdAt,
          note: i.description,
          history: []
        }));

      const q = document.getElementById('my-req-search').value.trim().toLowerCase();
      const kindFilter = document.getElementById('my-req-kind').value;

      const combined = [...myTickets, ...myLib, ...myLf]
        .filter((item) => kindFilter === 'All' || item.kind === kindFilter)
        .filter(
          (item) =>
            !q ||
            [item.id, item.title, item.subtitle, item.status, item.note || '']
              .join(' ')
              .toLowerCase()
              .includes(q)
        )
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      if (!combined.length) {
        listEl.innerHTML = '<div class="card p-6 text-sm text-slate-500">No requests matched your filter.</div>';
        return;
      }

      listEl.innerHTML = combined
        .map(
          (item) => `
        <article class="card p-5 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-slate-100 text-slate-800">${escapeHtml(item.id)}</span>
              <span class="badge ${badgeClass(item.status)}">${escapeHtml(item.status)}</span>
              <span class="badge bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(item.kind)}</span>
            </div>
            <span class="text-xs text-slate-400">${escapeHtml(formatDate(item.date))}</span>
          </div>
          <h3 class="font-bold text-slate-900">${escapeHtml(item.title)}</h3>
          <div class="text-xs text-slate-500">${escapeHtml(item.subtitle)}</div>
          ${
            item.note
              ? `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700"><strong>Update / Details:</strong> ${escapeHtml(item.note)}</div>`
              : ''
          }
          ${
            item.evidence
              ? `<div>
                  <button type="button" onclick="window.portalApp.openEvidenceModal('${escapeHtml(item.id)}', '${escapeHtml(item.evidence.url)}')" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold">
                    &#128247; View Photo Evidence
                  </button>
                </div>`
              : ''
          }
          ${renderHistoryTimeline(item.history)}
        </article>
      `
        )
        .join('');
    } catch (err) {
      listEl.innerHTML = `<div class="card p-5 text-sm text-rose-600">${escapeHtml(err.message)}</div>`;
    }
  }

  // --- Module Event Listeners & Meta ---

  function setupModuleListeners() {
    document.getElementById('header-new-complaint-btn').addEventListener('click', () => {
      if (!state.user) {
        openAuthModal('student');
        return;
      }
      state.helpdeskTab = 'submit';
      navigate('helpdesk');
    });

    // Notices
    document.getElementById('notices-search').addEventListener('input', loadNotices);
    document.getElementById('notices-filter-category').addEventListener('change', loadNotices);
    document.getElementById('cancel-notice-btn').addEventListener('click', () => {
      document.getElementById('notice-create-form').classList.add('hidden');
    });
    document.getElementById('notice-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/notices', {
          method: 'POST',
          body: JSON.stringify({
            title: document.getElementById('notice-title').value,
            category: document.getElementById('notice-category').value,
            date: document.getElementById('notice-date').value,
            description: document.getElementById('notice-desc').value
          })
        });
        e.target.reset();
        e.target.classList.add('hidden');
        showToast('Notice published.');
        loadNotices();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Lost & Found
    document.getElementById('toggle-lf-form-btn').addEventListener('click', () => {
      if (!state.user) return openAuthModal('student');
      document.getElementById('lf-form').classList.toggle('hidden');
    });
    document.getElementById('cancel-lf-btn').addEventListener('click', () => {
      document.getElementById('lf-form').classList.add('hidden');
    });
    document.getElementById('lf-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/lost-found', {
          method: 'POST',
          body: JSON.stringify({
            type: document.getElementById('lf-type').value,
            itemName: document.getElementById('lf-item-name').value,
            location: document.getElementById('lf-location').value,
            date: document.getElementById('lf-date').value,
            description: document.getElementById('lf-description').value
          })
        });
        e.target.reset();
        e.target.classList.add('hidden');
        showToast('Lost & Found listing posted.');
        loadLostFound();
      } catch (err) {
        showToast(err.message, true);
      }
    });
    ['lf-search', 'lf-filter-type', 'lf-filter-status'].forEach((id) => {
      const el = document.getElementById(id);
      el.addEventListener(id === 'lf-search' ? 'input' : 'change', loadLostFound);
    });

    // Facilities
    document.getElementById('facilities-search').addEventListener('input', loadFacilities);

    // Sports
    document.getElementById('sports-search').addEventListener('input', loadSports);
    document.getElementById('sports-filter-status').addEventListener('change', loadSports);

    // Library
    document.getElementById('lib-search').addEventListener('input', loadLibraryRequests);
    document.getElementById('lib-filter-status').addEventListener('change', loadLibraryRequests);
    document.getElementById('library-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch('/api/library-requests', {
          method: 'POST',
          body: JSON.stringify({
            requestType: document.getElementById('lib-type').value,
            bookTitle: document.getElementById('lib-title').value,
            bookCode: document.getElementById('lib-code').value,
            notes: document.getElementById('lib-notes').value
          })
        });
        e.target.reset();
        showToast(`Library request ${res.request.id} submitted.`);
        loadLibraryRequests();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Attendance
    document.getElementById('att-attended').addEventListener('input', calculateAttendance);
    document.getElementById('att-total').addEventListener('input', calculateAttendance);
    document.getElementById('att-raise-ticket-btn').addEventListener('click', () => {
      if (!state.user) return openAuthModal('student');
      state.helpdeskTab = 'submit';
      navigate('helpdesk');
      document.getElementById('ticket-title').value = 'Attendance record / biometric discrepancy';
      document.getElementById('ticket-location').value = 'Academic Affairs & Exam Cell';
    });

    // My Requests
    document.getElementById('my-requests-refresh-btn').addEventListener('click', loadMyRequests);
    document.getElementById('my-req-search').addEventListener('input', loadMyRequests);
    document.getElementById('my-req-kind').addEventListener('change', loadMyRequests);

    // AI Config Modal
    const updateAiLabel = () => {
      const active = Boolean(state.geminiApiKey || state.meta.aiConfigured);
      document.getElementById('ai-status-label').textContent = active ? 'AI: Gemini Active' : 'AI: Smart Fallback';
    };
    document.getElementById('ai-config-btn').addEventListener('click', () => {
      document.getElementById('gemini-key-input').value = state.geminiApiKey;
      document.getElementById('ai-modal').classList.add('open');
    });
    document.getElementById('close-ai-modal').addEventListener('click', () => {
      document.getElementById('ai-modal').classList.remove('open');
    });
    document.getElementById('save-ai-key-btn').addEventListener('click', () => {
      state.geminiApiKey = document.getElementById('gemini-key-input').value.trim();
      if (state.geminiApiKey) sessionStorage.setItem('campus_gemini_key', state.geminiApiKey);
      else sessionStorage.removeItem('campus_gemini_key');
      updateAiLabel();
      document.getElementById('ai-modal').classList.remove('open');
      showToast(state.geminiApiKey ? 'Gemini API key saved for this session.' : 'Using Smart Fallback mode.');
    });
    document.getElementById('clear-ai-key-btn').addEventListener('click', () => {
      state.geminiApiKey = '';
      sessionStorage.removeItem('campus_gemini_key');
      document.getElementById('gemini-key-input').value = '';
      updateAiLabel();
      document.getElementById('ai-modal').classList.remove('open');
      showToast('Switched to Smart Fallback mode.');
    });
  }

  function populateMetaSelects() {
    const { categories, priorities, statuses } = state.meta;
    const fill = (id, items, includeAll) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = `${includeAll ? '<option value="All">All</option>' : ''}${items
        .map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)
        .join('')}`;
    };
    fill('staff-filter-category', categories, true);
    fill('staff-filter-priority', priorities, true);
    fill('staff-filter-status', statuses, true);
    fill('manage-category', categories, false);
    fill('manage-priority', priorities, false);
    fill('manage-status', statuses, false);

    const active = Boolean(state.geminiApiKey || state.meta.aiConfigured);
    document.getElementById('ai-status-label').textContent = active ? 'AI: Gemini Active' : 'AI: Smart Fallback';
  }

  // Expose public handlers needed by inline card buttons
  window.portalApp = {
    navigate,
    openAuthModal,
    openManageTicketModal,
    openEvidenceModal,
    reportIssueAt,
    toggleLostFound,
    toggleSports,
    updateLibraryStatus
  };

  async function init() {
    setupSidebar();
    setupAuthHandlers();
    setupEvidenceUpload();
    setupHelpdeskForms();
    setupModuleListeners();

    try {
      state.meta = await apiFetch('/api/meta');
    } catch {
      // keep defaults
    }
    populateMetaSelects();
    await refreshSession();
    navigate('home');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
