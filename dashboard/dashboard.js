import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  get,
  getDatabase,
  onValue,
  ref,
  remove,
  set,
  update,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBYw7X0oQzIfzW3NeFjRX_kA1yjM1-ySF8',
  authDomain: 'ssss-de880.firebaseapp.com',
  databaseURL: 'https://ssss-de880-default-rtdb.firebaseio.com',
  projectId: 'ssss-de880',
  storageBucket: 'ssss-de880.firebasestorage.app',
  messagingSenderId: '435440127705',
  appId: '1:435440127705:web:0de52fbaf5a83cb62b78c8',
  measurementId: 'G-43959VXYMB',
};

const DEFAULT_SETTINGS = {
  platformName: '1XBET',
  minDeposit: 350,
  maxDeposit: 30000,
  minBet: 10,
  maxBet: 5000,
  minDepositForWithdraw: 350,
  showPredictions: true,
  crashNextPoint: null,
  appleRigMode: 'fair',
  maintenanceMode: false,
  announcement: '',
};

const DEFAULT_METHODS = [
  { id: 'pm-vodafone', key: 'vodafone_cash', label: 'فودافون كاش', wallet_value: '01285728192', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 50, accentColor: '#e60000' },
  { id: 'pm-orange', key: 'orange_cash', label: 'أورانج كاش', wallet_value: '01283746519', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 50, accentColor: '#ff7900' },
  { id: 'pm-etisalat', key: 'etisalat_cash', label: 'اتصالات كاش', wallet_value: '01159283746', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 50, accentColor: '#6db33f' },
  { id: 'pm-binance', key: 'binance', label: 'بينانس', wallet_value: '482910384', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 100, accentColor: '#f3ba2f' },
  { id: 'pm-instapay', key: 'instapay', label: 'انستاباي', wallet_value: 'teamcash.eg@instapay', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 100, accentColor: '#5f259f' },
  { id: 'pm-wepay', key: 'we_pay', label: 'وي باي', wallet_value: '01552839104', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 50, accentColor: '#7b2cbf' },
  { id: 'pm-telda', key: 'telda', label: 'تيلدا', wallet_value: '@1xbet.eg', category: 'recommended', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 50, accentColor: '#0f172a' },
  { id: 'pm-meeza', key: 'meeza', label: 'ميزة', wallet_value: '5078 0310 8824 1902', category: 'bank', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 100, accentColor: '#005baa' },
  { id: 'pm-bank', key: 'bank_transfer', label: 'تحويل بنكي', wallet_value: 'EG3800170001001847291053', category: 'bank', allow_deposit: true, allow_withdraw: true, min_deposit: 350, min_withdraw: 200, accentColor: '#1b3a53' },
];

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

const state = {
  players: {},
  deposits: {},
  withdrawals: {},
  settings: { ...DEFAULT_SETTINGS },
  paymentMethods: {},
  transactions: {},
  depFilter: 'all',
  wdFilter: 'all',
  playerQuery: '',
  activeProfileId: null,
};

const $ = (id) => document.getElementById(id);

function showToast(msg, type = 'ok') {
  const root = $('toast-root');
  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function fmtMoney(n) {
  const num = Number(n) || 0;
  return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setConnStatus(ok, text) {
  const pill = $('conn-status');
  pill.classList.remove('ok', 'err');
  pill.classList.add(ok ? 'ok' : 'err');
  $('conn-text').textContent = text;
  if (!ok) {
    $('rtdb-warning').classList.remove('hidden');
  } else {
    $('rtdb-warning').classList.add('hidden');
  }
}

async function logTx(title, amount, targetId, kind) {
  const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  await set(ref(db, `transactions/${txId}`), {
    id: txId,
    title,
    amount: Number(amount) || 0,
    targetId: targetId || '-',
    kind: kind || 'info',
    created_at: new Date().toISOString(),
  }).catch(() => {});
}

async function pushPlayerNotif(accountNumber, title, body, kind = 'info') {
  const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const path = accountNumber
    ? `notifications/${accountNumber}/${id}`
    : `notifications/broadcast/${id}`;
  await set(ref(db, path), {
    id,
    title,
    body,
    kind,
    read_at: null,
    created_at: new Date().toISOString(),
  });
}

// Navigation Tabs
const tabTitles = {
  overview: 'نظرة عامة وشحن عبر الآي دي',
  players: 'إدارة اللاعبين والبروفايلات',
  deposits: 'طلبات الإيداع',
  withdrawals: 'طلبات السحب',
  settings: 'إعدادات وأرقام المنصة',
  wallets: 'المحافظ ووسائل الدفع',
  notifications: 'الإشعارات وسجل العمليات',
};

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    $(`tab-${tab}`).classList.add('active');
    $('page-title').textContent = tabTitles[tab] || 'لوحة التحكم';
    $('sidebar').classList.remove('open');
  });
});

$('mobile-menu-btn').addEventListener('click', () => {
  $('sidebar').classList.toggle('open');
});

// Seed defaults if RTDB empty
async function ensureDefaults() {
  try {
    const sSnap = await get(ref(db, 'settings'));
    if (!sSnap.exists()) {
      await set(ref(db, 'settings'), DEFAULT_SETTINGS);
    }
    const mSnap = await get(ref(db, 'paymentMethods'));
    if (!mSnap.exists()) {
      const map = {};
      DEFAULT_METHODS.forEach((m) => {
        map[m.id] = m;
      });
      await set(ref(db, 'paymentMethods'), map);
    }
    setConnStatus(true, 'متصل بالسيرفر الفوري');
  } catch (err) {
    setConnStatus(false, 'خطأ في الاتصال بـ Firebase');
  }
}

ensureDefaults();

// Live Subscriptions
onValue(
  ref(db, 'players'),
  (snap) => {
    state.players = snap.exists() ? snap.val() : {};
    setConnStatus(true, 'متصل بالسيرفر الفوري');
    renderAll();
  },
  () => setConnStatus(false, 'تعذر القراءة من Firebase')
);

onValue(ref(db, 'deposits'), (snap) => {
  state.deposits = snap.exists() ? snap.val() : {};
  renderAll();
});

onValue(ref(db, 'withdrawals'), (snap) => {
  state.withdrawals = snap.exists() ? snap.val() : {};
  renderAll();
});

onValue(ref(db, 'settings'), (snap) => {
  if (snap.exists()) {
    state.settings = { ...DEFAULT_SETTINGS, ...snap.val() };
  }
  syncSettingsInputs();
  renderKPIs();
});

onValue(ref(db, 'paymentMethods'), (snap) => {
  if (snap.exists()) {
    state.paymentMethods = snap.val();
  }
  renderWallets();
});

onValue(ref(db, 'transactions'), (snap) => {
  state.transactions = snap.exists() ? snap.val() : {};
  renderTxLogs();
});

function renderAll() {
  renderKPIs();
  renderDatalist();
  renderIdPreview();
  renderPlayersTable();
  renderDeposits();
  renderWithdrawals();
  if (state.activeProfileId) {
    renderProfileModal(state.activeProfileId);
  }
}

function renderKPIs() {
  const players = Object.values(state.players);
  const deps = Object.values(state.deposits);
  const wds = Object.values(state.withdrawals);

  const totalBal = players.reduce((s, p) => s + (Number(p.balance) || 0), 0);
  const pendingDep = deps.filter((d) => d.status === 'pending').length;
  const pendingWd = wds.filter((w) => w.status === 'pending').length;
  const approvedDepSum = deps
    .filter((d) => d.status === 'approved')
    .reduce((s, d) => s + (Number(d.amount) || 0), 0);

  $('kpi-players').textContent = String(players.length);
  $('kpi-balances').textContent = `${fmtMoney(totalBal)} ج.م`;
  $('kpi-pending-dep').textContent = String(pendingDep);
  $('kpi-pending-wd').textContent = String(pendingWd);
  $('kpi-approved-dep').textContent = `${fmtMoney(approvedDepSum)} ج.م`;
  $('kpi-min-deposit').textContent = `${state.settings.minDeposit} ج.م`;

  $('nav-players-count').textContent = String(players.length);
  $('nav-deposits-pending').textContent = String(pendingDep);
  $('nav-withdrawals-pending').textContent = String(pendingWd);
}

function renderDatalist() {
  const dl = $('players-datalist');
  const players = Object.values(state.players);
  dl.innerHTML = players
    .map(
      (p) =>
        `<option value="${escapeHtml(p.account_number)}">${escapeHtml(p.username)} — ${fmtMoney(
          p.balance
        )} ج.م</option>`
    )
    .join('');
}

function renderIdPreview() {
  const id = $('id-input').value.trim();
  const box = $('id-player-preview');
  const p = state.players[id];
  if (!id || !p) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');
  box.innerHTML = `
    <div>
      <strong>${escapeHtml(p.username)}</strong>
      <span class="muted">(${escapeHtml(p.phone || p.email || p.country || 'EG')})</span>
    </div>
    <div class="mono tabular-nums" style="color:#4ade80;font-weight:800;">
      الرصيد: ${fmtMoney(p.balance)} ج.م
    </div>
  `;
}

$('id-input').addEventListener('input', renderIdPreview);

// Deposit / Balance by ID
$('id-deposit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('id-input').value.trim();
  const action = $('id-action').value;
  const amount = parseFloat($('id-amount').value);
  const note = $('id-note').value.trim();
  const player = state.players[id];

  if (!player) {
    showToast('رقم الحساب (ID) غير مسجل في النظام', 'err');
    return;
  }
  if (isNaN(amount) || amount < 0) {
    showToast('أدخل مبلغاً صحيحاً', 'err');
    return;
  }

  const oldBal = Number(player.balance) || 0;
  let newBal = oldBal;
  if (action === 'add') newBal = Math.round((oldBal + amount) * 100) / 100;
  else if (action === 'deduct') newBal = Math.max(0, Math.round((oldBal - amount) * 100) / 100);
  else newBal = Math.round(amount * 100) / 100;

  try {
    const patch = {
      balance: newBal,
      last_active_at: new Date().toISOString(),
    };
    if (action === 'add') {
      patch.total_deposited = (Number(player.total_deposited) || 0) + amount;
    }
    await update(ref(db, `players/${id}`), patch);

    if (action === 'add') {
      await pushPlayerNotif(
        id,
        'تم شحن رصيدك بنجاح',
        note || `تمت إضافة ${fmtMoney(amount)} ج.م إلى حسابك بواسطة الإدارة.`,
        'success'
      );
      await logTx(`إيداع عبر الـ ID (${id})`, amount, id, 'deposit');
    } else if (action === 'deduct') {
      await pushPlayerNotif(
        id,
        'تعديل في الرصيد',
        note || `تم خصم ${fmtMoney(amount)} ج.م من رصيدك.`,
        'warning'
      );
      await logTx(`خصم عبر الـ ID (${id})`, -amount, id, 'deduct');
    } else {
      await logTx(`تعيين رصيد (${id}) إلى ${fmtMoney(newBal)}`, newBal, id, 'set');
    }

    $('id-amount').value = '';
    $('id-note').value = '';
    showToast(`تم تحديث رصيد الحساب ${id} إلى ${fmtMoney(newBal)} ج.م`);
  } catch {
    showToast('فشل التحديث على Firebase', 'err');
  }
});

// Players Table
$('player-search').addEventListener('input', (e) => {
  state.playerQuery = e.target.value.trim().toLowerCase();
  renderPlayersTable();
});

function renderPlayersTable() {
  const tbody = $('players-tbody');
  let list = Object.values(state.players).sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
  $('players-total-label').textContent = String(list.length);

  if (state.playerQuery) {
    list = list.filter(
      (p) =>
        String(p.account_number || '').toLowerCase().includes(state.playerQuery) ||
        String(p.username || '').toLowerCase().includes(state.playerQuery) ||
        String(p.phone || '').toLowerCase().includes(state.playerQuery) ||
        String(p.email || '').toLowerCase().includes(state.playerQuery)
    );
  }

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:2rem;">لا يوجد لاعبين مطابقين حالياً</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map(
      (p) => `
      <tr>
        <td class="mono tabular-nums">${escapeHtml(p.account_number)}</td>
        <td><strong>${escapeHtml(p.username || '-')}</strong></td>
        <td dir="ltr">${escapeHtml(p.phone || p.email || p.country || '-')}</td>
        <td class="mono tabular-nums" style="color:#4ade80;font-weight:800;">${fmtMoney(p.balance)} ج.م</td>
        <td>
          ${
            p.isBanned
              ? '<span class="status-pill bad">محظور</span>'
              : '<span class="status-pill ok">نشط</span>'
          }
        </td>
        <td>
          <div class="btn-row">
            <button type="button" class="btn btn-primary btn-sm" data-open-profile="${escapeHtml(
              p.account_number
            )}">
              دخول البروفايل
            </button>
            <button type="button" class="btn btn-success btn-sm" data-quick-add="${escapeHtml(
              p.account_number
            )}">
              + شحن
            </button>
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  tbody.querySelectorAll('[data-open-profile]').forEach((btn) => {
    btn.addEventListener('click', () => openProfileModal(btn.dataset.openProfile));
  });
  tbody.querySelectorAll('[data-quick-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('id-input').value = btn.dataset.quickAdd;
      document.querySelector('[data-tab="overview"]').click();
      renderIdPreview();
      $('id-amount').focus();
    });
  });
}

// Player Profile Modal
function openProfileModal(accountNumber) {
  state.activeProfileId = accountNumber;
  $('player-modal').classList.remove('hidden');
  renderProfileModal(accountNumber);
}

function closeProfileModal() {
  state.activeProfileId = null;
  $('player-modal').classList.add('hidden');
}

$('pm-close').addEventListener('click', closeProfileModal);

function renderProfileModal(accountNumber) {
  const p = state.players[accountNumber];
  if (!p) {
    closeProfileModal();
    return;
  }
  $('pm-title').textContent = `بروفايل: ${p.username || p.account_number}`;
  $('pm-id').textContent = `ID: ${p.account_number}`;
  $('pm-balance').textContent = `${fmtMoney(p.balance)} ج.م`;
  $('pm-username').value = p.username || '';
  $('pm-password').value = p.password || '';
  $('pm-email').value = p.email || '';
  $('pm-phone').value = p.phone || '';
  $('pm-country').value = p.country || 'EG';
  $('pm-currency').value = p.currency || 'EGP';
  $('pm-banned').checked = !!p.isBanned;

  const pDeps = Object.values(state.deposits)
    .filter((d) => d.account_number === accountNumber)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  $('pm-deposits').innerHTML =
    pDeps.length === 0
      ? '<div class="muted">لا توجد إيداعات</div>'
      : pDeps
          .map(
            (d) => `<div class="tx-item">
          <span>${escapeHtml(d.methodLabel)} — <b>${fmtMoney(d.amount)} ج.م</b></span>
          <span class="status-pill ${
            d.status === 'approved' ? 'ok' : d.status === 'rejected' ? 'bad' : 'pending'
          }">${d.status}</span>
        </div>`
          )
          .join('');

  const pWds = Object.values(state.withdrawals)
    .filter((w) => w.account_number === accountNumber)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  $('pm-withdrawals').innerHTML =
    pWds.length === 0
      ? '<div class="muted">لا توجد سحوبات</div>'
      : pWds
          .map(
            (w) => `<div class="tx-item">
          <span>${escapeHtml(w.methodLabel)} — <b>${fmtMoney(w.amount)} ج.م</b></span>
          <span class="status-pill ${
            w.status === 'approved' ? 'ok' : w.status === 'rejected' ? 'bad' : 'pending'
          }">${w.status}</span>
        </div>`
          )
          .join('');
}

async function applyProfileBalance(mode) {
  const id = state.activeProfileId;
  const p = state.players[id];
  if (!id || !p) return;
  const val = parseFloat($('pm-bal-amount').value);
  if (isNaN(val) || val < 0) {
    showToast('أدخل مبلغاً صحيحاً', 'err');
    return;
  }
  const cur = Number(p.balance) || 0;
  let next = cur;
  if (mode === 'add') next = Math.round((cur + val) * 100) / 100;
  else if (mode === 'sub') next = Math.max(0, Math.round((cur - val) * 100) / 100);
  else next = Math.round(val * 100) / 100;

  await update(ref(db, `players/${id}`), { balance: next });
  await logTx(`تعديل رصيد بروفايل ${id}`, mode === 'sub' ? -val : val, id, mode);
  if (mode === 'add') {
    await pushPlayerNotif(id, 'تمت إضافة رصيد لحسابك', `تم شحن ${fmtMoney(val)} ج.م في حسابك.`, 'success');
  }
  $('pm-bal-amount').value = '';
  showToast(`تم تحديث الرصيد إلى ${fmtMoney(next)} ج.م`);
}

$('pm-add-bal').addEventListener('click', () => applyProfileBalance('add'));
$('pm-sub-bal').addEventListener('click', () => applyProfileBalance('sub'));
$('pm-set-bal').addEventListener('click', () => applyProfileBalance('set'));

$('pm-edit-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = state.activeProfileId;
  if (!id) return;
  await update(ref(db, `players/${id}`), {
    username: $('pm-username').value.trim(),
    password: $('pm-password').value.trim(),
    email: $('pm-email').value.trim(),
    phone: $('pm-phone').value.trim(),
    country: $('pm-country').value.trim() || 'EG',
    currency: $('pm-currency').value.trim() || 'EGP',
    isBanned: $('pm-banned').checked,
    isAdmin: false,
  });
  await logTx(`تحديث بيانات البروفايل ${id}`, 0, id, 'profile');
  showToast('تم حفظ بيانات اللاعب وتزامنها فوراً');
});

$('pm-delete-btn').addEventListener('click', async () => {
  const id = state.activeProfileId;
  if (!id) return;
  if ($('pm-delete-btn').dataset.confirm !== 'yes') {
    $('pm-delete-btn').dataset.confirm = 'yes';
    $('pm-delete-btn').textContent = 'اضغط مرة أخرى لتأكيد الحذف';
    setTimeout(() => {
      if ($('pm-delete-btn')) {
        $('pm-delete-btn').dataset.confirm = '';
        $('pm-delete-btn').textContent = 'حذف اللاعب';
      }
    }, 3000);
    return;
  }
  await remove(ref(db, `players/${id}`));
  await logTx(`حذف حساب اللاعب ${id}`, 0, id, 'delete');
  closeProfileModal();
  showToast('تم حذف حساب اللاعب');
});

// Create New Player Modal
$('open-create-player-btn').addEventListener('click', () => {
  $('create-player-modal').classList.remove('hidden');
});
$('cp-close').addEventListener('click', () => {
  $('create-player-modal').classList.add('hidden');
});

$('create-player-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const accountNumber =
    $('cp-id').value.trim() || String(Math.floor(10000000000 + Math.random() * 89999999999));
  const balance = Math.max(0, parseFloat($('cp-balance').value) || 0);
  const now = new Date().toISOString();
  await set(ref(db, `players/${accountNumber}`), {
    id: `usr-${Date.now()}`,
    account_number: accountNumber,
    username: $('cp-username').value.trim(),
    phone: $('cp-phone').value.trim(),
    password: $('cp-password').value.trim() || '123456',
    country: 'EG',
    currency: 'EGP',
    balance,
    isAdmin: false,
    isBanned: false,
    created_at: now,
    last_active_at: now,
    total_deposited: balance,
    total_withdrawn: 0,
  });
  await logTx(`إنشاء حساب لاعب (${accountNumber})`, balance, accountNumber, 'create');
  $('create-player-form').reset();
  $('cp-balance').value = '0';
  $('create-player-modal').classList.add('hidden');
  showToast(`تم إنشاء الحساب ${accountNumber} بنجاح`);
});

// Deposits Management
document.querySelectorAll('#dep-filters .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#dep-filters .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.depFilter = chip.dataset.filter;
    renderDeposits();
  });
});

function renderDeposits() {
  const container = $('deposits-list');
  let list = Object.values(state.deposits).sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
  if (state.depFilter !== 'all') {
    list = list.filter((d) => d.status === state.depFilter);
  }
  if (list.length === 0) {
    container.innerHTML = '<div class="muted">لا توجد طلبات إيداع</div>';
    return;
  }

  container.innerHTML = list
    .map(
      (d) => `
      <div class="req-card">
        <div class="req-top">
          <span class="req-amount tabular-nums">${fmtMoney(d.amount)} ج.م</span>
          <span class="status-pill ${
            d.status === 'approved' ? 'ok' : d.status === 'rejected' ? 'bad' : 'pending'
          }">
            ${d.status === 'pending' ? 'قيد المراجعة' : d.status === 'approved' ? 'مقبول' : 'مرفوض'}
          </span>
        </div>
        <div class="req-meta">
          <span>اللاعب: <b>${escapeHtml(d.username || '-')}</b> (<span class="mono" dir="ltr">${escapeHtml(
            d.account_number || '-'
          )}</span>)</span>
          <span>الوسيلة: ${escapeHtml(d.methodLabel)} | من محفظة: <b dir="ltr">${escapeHtml(
        d.sender_wallet
      )}</b></span>
        </div>
        ${
          d.proofPreview && String(d.proofPreview).startsWith('data:image')
            ? `<img src="${d.proofPreview}" alt="إثبات التحويل" class="proof-thumb" data-proof-src="${d.proofPreview}" />`
            : ''
        }
        ${
          d.status === 'pending'
            ? `<div class="btn-row">
                <button type="button" class="btn btn-success btn-sm" data-dep-approve="${escapeHtml(
                  d.id
                )}">قبول وإضافة الرصيد</button>
                <button type="button" class="btn btn-danger btn-sm" data-dep-reject="${escapeHtml(
                  d.id
                )}">رفض</button>
              </div>`
            : ''
        }
      </div>
    `
    )
    .join('');

  container.querySelectorAll('[data-proof-src]').forEach((img) => {
    img.addEventListener('click', () => {
      $('proof-full-img').src = img.dataset.proofSrc;
      $('proof-modal').classList.remove('hidden');
    });
  });

  container.querySelectorAll('[data-dep-approve]').forEach((btn) => {
    btn.addEventListener('click', () => reviewDeposit(btn.dataset.depApprove, 'approved'));
  });
  container.querySelectorAll('[data-dep-reject]').forEach((btn) => {
    btn.addEventListener('click', () => reviewDeposit(btn.dataset.depReject, 'rejected'));
  });
}

$('proof-close').addEventListener('click', () => $('proof-modal').classList.add('hidden'));

async function reviewDeposit(depId, status) {
  const dep = state.deposits[depId];
  if (!dep || dep.status !== 'pending') return;
  const now = new Date().toISOString();
  await update(ref(db, `deposits/${depId}`), { status, reviewed_at: now });

  const acct = dep.account_number;
  if (status === 'approved' && acct && state.players[acct]) {
    const p = state.players[acct];
    const nextBal = Math.round(((Number(p.balance) || 0) + Number(dep.amount)) * 100) / 100;
    await update(ref(db, `players/${acct}`), {
      balance: nextBal,
      total_deposited: (Number(p.total_deposited) || 0) + Number(dep.amount),
    });
    await pushPlayerNotif(
      acct,
      'تم قبول الإيداع',
      `تمت إضافة ${fmtMoney(dep.amount)} ج.م إلى رصيدك عبر ${dep.methodLabel}.`,
      'success'
    );
    await logTx(`اعتماد إيداع ${acct}`, dep.amount, acct, 'deposit-approve');
    showToast(`تم قبول الإيداع وإضافة ${fmtMoney(dep.amount)} ج.م لحساب ${acct}`);
  } else {
    if (acct) {
      await pushPlayerNotif(
        acct,
        'تم رفض طلب الإيداع',
        `تم رفض طلب الإيداع بمبلغ ${fmtMoney(dep.amount)} ج.م.`,
        'warning'
      );
    }
    showToast('تم رفض طلب الإيداع');
  }
}

// Withdrawals Management
document.querySelectorAll('#wd-filters .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#wd-filters .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.wdFilter = chip.dataset.filter;
    renderWithdrawals();
  });
});

function renderWithdrawals() {
  const container = $('withdrawals-list');
  let list = Object.values(state.withdrawals).sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
  if (state.wdFilter !== 'all') {
    list = list.filter((w) => w.status === state.wdFilter);
  }
  if (list.length === 0) {
    container.innerHTML = '<div class="muted">لا توجد طلبات سحب</div>';
    return;
  }

  container.innerHTML = list
    .map(
      (w) => `
      <div class="req-card">
        <div class="req-top">
          <span class="req-amount tabular-nums">${fmtMoney(w.amount)} ج.م</span>
          <span class="status-pill ${
            w.status === 'approved' ? 'ok' : w.status === 'rejected' ? 'bad' : 'pending'
          }">
            ${w.status === 'pending' ? 'قيد المراجعة' : w.status === 'approved' ? 'تم التحويل' : 'مرفوض'}
          </span>
        </div>
        <div class="req-meta">
          <span>اللاعب: <b>${escapeHtml(w.username || '-')}</b> (<span class="mono" dir="ltr">${escapeHtml(
            w.account_number || '-'
          )}</span>)</span>
          <span>الوسيلة: ${escapeHtml(w.methodLabel)} | إلى محفظة: <b dir="ltr">${escapeHtml(
        w.wallet_number
      )}</b></span>
        </div>
        ${
          w.status === 'pending'
            ? `<div class="btn-row">
                <button type="button" class="btn btn-success btn-sm" data-wd-approve="${escapeHtml(
                  w.id
                )}">تأكيد التحويل</button>
                <button type="button" class="btn btn-danger btn-sm" data-wd-reject="${escapeHtml(
                  w.id
                )}">رفض وإرجاع الرصيد</button>
              </div>`
            : ''
        }
      </div>
    `
    )
    .join('');

  container.querySelectorAll('[data-wd-approve]').forEach((btn) => {
    btn.addEventListener('click', () => reviewWithdrawal(btn.dataset.wdApprove, 'approved'));
  });
  container.querySelectorAll('[data-wd-reject]').forEach((btn) => {
    btn.addEventListener('click', () => reviewWithdrawal(btn.dataset.wdReject, 'rejected'));
  });
}

async function reviewWithdrawal(wdId, status) {
  const wd = state.withdrawals[wdId];
  if (!wd || wd.status !== 'pending') return;
  const now = new Date().toISOString();
  await update(ref(db, `withdrawals/${wdId}`), { status, reviewed_at: now });

  const acct = wd.account_number;
  if (status === 'rejected' && acct && state.players[acct]) {
    const p = state.players[acct];
    const nextBal = Math.round(((Number(p.balance) || 0) + Number(wd.amount)) * 100) / 100;
    await update(ref(db, `players/${acct}`), { balance: nextBal });
    await pushPlayerNotif(
      acct,
      'تم رفض السحب وإرجاع الرصيد',
      `تم رفض طلب السحب وإرجاع ${fmtMoney(wd.amount)} ج.م إلى رصيدك.`,
      'warning'
    );
    showToast('تم رفض السحب وإرجاع الرصيد للاعب');
  } else {
    if (acct && state.players[acct]) {
      const p = state.players[acct];
      await update(ref(db, `players/${acct}`), {
        total_withdrawn: (Number(p.total_withdrawn) || 0) + Number(wd.amount),
      });
      await pushPlayerNotif(
        acct,
        'تم تحويل السحب بنجاح',
        `تم إرسال مبلغ ${fmtMoney(wd.amount)} ج.م إلى ${wd.wallet_number}.`,
        'success'
      );
    }
    await logTx(`تأكيد سحب ${acct || ''}`, wd.amount, acct, 'withdraw-approve');
    showToast('تم تأكيد تحويل السحب');
  }
}

// Settings Sync
function syncSettingsInputs() {
  const s = state.settings;
  $('q-platform-name').value = s.platformName || '1XBET';
  $('q-min-deposit').value = s.minDeposit;
  $('q-max-deposit').value = s.maxDeposit;
  $('q-min-bet').value = s.minBet;
  $('q-max-bet').value = s.maxBet;
  $('q-predictions').checked = !!s.showPredictions;
  $('q-maintenance').checked = !!s.maintenanceMode;

  $('s-platform-name').value = s.platformName || '1XBET';
  $('s-min-deposit').value = s.minDeposit;
  $('s-max-deposit').value = s.maxDeposit;
  $('s-min-bet').value = s.minBet;
  $('s-max-bet').value = s.maxBet;
  $('s-min-withdraw-dep').value = s.minDepositForWithdraw;
  $('s-crash-next').value = s.crashNextPoint ?? '';
  $('s-apple-mode').value = s.appleRigMode || 'fair';
  $('s-announcement').value = s.announcement || '';
  $('s-predictions').checked = !!s.showPredictions;
  $('s-maintenance').checked = !!s.maintenanceMode;
}

$('quick-settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const minDeposit = Math.max(1, Number($('q-min-deposit').value) || 350);
  const platformName =
    $('q-platform-name').value.trim() || state.settings.platformName || '1XBET';
  const patch = {
    platformName,
    minDeposit,
    maxDeposit: Math.max(100, Number($('q-max-deposit').value) || 30000),
    minBet: Math.max(1, Number($('q-min-bet').value) || 10),
    maxBet: Math.max(10, Number($('q-max-bet').value) || 5000),
    showPredictions: $('q-predictions').checked,
    maintenanceMode: $('q-maintenance').checked,
  };
  await update(ref(db, 'settings'), patch);
  const methods = Object.values(state.paymentMethods);
  for (const m of methods) {
    await update(ref(db, `paymentMethods/${m.id}`), { min_deposit: minDeposit });
  }
  await logTx(`تحديث حدود المنصة (أقل إيداع: ${minDeposit})`, minDeposit, 'settings', 'settings');
  showToast('تم تحديث أرقام المنصة وتطبيقها فوراً');
});

$('full-settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const minDeposit = Math.max(1, Number($('s-min-deposit').value) || 350);
  const platformName =
    $('s-platform-name').value.trim() || state.settings.platformName || '1XBET';
  const crashVal = parseFloat($('s-crash-next').value);
  const patch = {
    platformName,
    minDeposit,
    maxDeposit: Math.max(100, Number($('s-max-deposit').value) || 30000),
    minBet: Math.max(1, Number($('s-min-bet').value) || 10),
    maxBet: Math.max(10, Number($('s-max-bet').value) || 5000),
    minDepositForWithdraw: Math.max(0, Number($('s-min-withdraw-dep').value) || 350),
    crashNextPoint: crashVal && crashVal >= 1 ? crashVal : null,
    appleRigMode: $('s-apple-mode').value,
    announcement: $('s-announcement').value.trim(),
    showPredictions: $('s-predictions').checked,
    maintenanceMode: $('s-maintenance').checked,
  };
  await update(ref(db, 'settings'), patch);
  if ($('s-sync-methods-min').checked) {
    const methods = Object.values(state.paymentMethods);
    for (const m of methods) {
      await update(ref(db, `paymentMethods/${m.id}`), { min_deposit: minDeposit });
    }
  }
  await logTx(`تحديث الإعدادات الكاملة (أقل إيداع: ${minDeposit})`, minDeposit, 'settings', 'settings');
  showToast('تم حفظ كافة الإعدادات وتطبيقها على المنصة');
});

// Wallets Management
function renderWallets() {
  const container = $('wallets-list');
  const list = Object.values(state.paymentMethods);
  if (list.length === 0) {
    container.innerHTML = '<div class="muted">جاري تحميل المحافظ...</div>';
    return;
  }
  container.innerHTML = list
    .map(
      (m) => `
      <form class="wallet-card" data-wallet-form="${escapeHtml(m.id)}">
        <div class="req-top">
          <strong>${escapeHtml(m.label)}</strong>
          <span class="mono muted">${escapeHtml(m.category)}</span>
        </div>
        <label class="field">
          <span>رقم المحفظة / الحساب</span>
          <input name="wallet_value" type="text" value="${escapeHtml(m.wallet_value)}" dir="ltr" />
        </label>
        <div class="field-row">
          <label class="field">
            <span>أقل إيداع</span>
            <input name="min_deposit" type="number" value="${Number(m.min_deposit) || 350}" dir="ltr" />
          </label>
          <label class="field">
            <span>أقل سحب</span>
            <input name="min_withdraw" type="number" value="${Number(m.min_withdraw) || 50}" dir="ltr" />
          </label>
        </div>
        <div class="toggle-row">
          <span>تفعيل الإيداع</span>
          <input name="allow_deposit" type="checkbox" ${m.allow_deposit ? 'checked' : ''} />
        </div>
        <div class="toggle-row">
          <span>تفعيل السحب</span>
          <input name="allow_withdraw" type="checkbox" ${m.allow_withdraw ? 'checked' : ''} />
        </div>
        <button type="submit" class="btn btn-primary btn-sm">حفظ تعديلات ${escapeHtml(m.label)}</button>
      </form>
    `
    )
    .join('');

  container.querySelectorAll('[data-wallet-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = form.dataset.walletForm;
      const fd = new FormData(form);
      await update(ref(db, `paymentMethods/${id}`), {
        wallet_value: String(fd.get('wallet_value') || '').trim(),
        min_deposit: Number(fd.get('min_deposit')) || 350,
        min_withdraw: Number(fd.get('min_withdraw')) || 50,
        allow_deposit: form.querySelector('[name="allow_deposit"]').checked,
        allow_withdraw: form.querySelector('[name="allow_withdraw"]').checked,
      });
      showToast('تم تحديث بيانات المحفظة بنجاح');
    });
  });
}

// Notifications & Logs
$('notif-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const target = $('n-target').value.trim();
  const title = $('n-title').value.trim();
  const body = $('n-body').value.trim();
  const kind = $('n-kind').value;
  if (!title) return;
  await pushPlayerNotif(target, title, body, kind);
  $('notif-form').reset();
  showToast(target ? `تم إرسال الإشعار للحساب ${target}` : 'تم إرسال إشعار عام لجميع اللاعبين');
});

function renderTxLogs() {
  const container = $('tx-log-list');
  const list = Object.values(state.transactions)
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, 40);
  if (list.length === 0) {
    container.innerHTML = '<div class="muted">لا توجد عمليات مسجلة بعد</div>';
    return;
  }
  container.innerHTML = list
    .map(
      (tx) => `
      <div class="tx-item">
        <div>
          <strong>${escapeHtml(tx.title)}</strong>
          <div class="muted mono">${new Date(tx.created_at).toLocaleString('ar-EG')}</div>
        </div>
        <span class="mono tabular-nums" style="font-weight:800;">${fmtMoney(tx.amount)}</span>
      </div>
    `
    )
    .join('');
}
