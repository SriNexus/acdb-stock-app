// All screens of the app. The server decides what each person can see and add.
const TYPE_NAME = { made: 'Boxes made', sent: 'Sent to warehouse', count: 'Stock count', purchase: 'Purchase' };
const TYPE_SHORT = { made: 'Made', sent: 'Sent', count: 'Count', purchase: 'Purchase' };
let data = null, tab = 'Home', type = '', request = '', busy = false;

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const n = v => Number(v).toLocaleString('en-IN');
const day = d => d ? d.split('-').reverse().join('-') : '';
const newRequest = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16)).join('');

async function call(body) {
  body.session = localStorage.getItem('session') || '';
  let res;
  try {
    // text/plain keeps the request simple, Apps Script cannot answer a CORS pre-check
    const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    res = await r.json();
  } catch (e) { throw new Error('No connection. Check the internet and try again.'); }
  if (!res.ok) {
    if (res.login) showLogin();
    throw new Error(res.error);
  }
  return res.data;
}

function toast(text, error) {
  $('toast').textContent = text;
  $('toast').className = error ? 'show error' : 'show';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').className = ''; }, error ? 6000 : 3000);
}

// ---------- login ----------
function showLogin() {
  localStorage.removeItem('session');
  data = null;
  $('top').hidden = $('tabs').hidden = true;
  $('page').innerHTML = '<div class="card login"><h1>ACDB DCDB Stock</h1><form id="login"><label for="email">Gmail</label><input id="email" type="email" required autocomplete="username"><label for="pin">PIN</label><input id="pin" type="password" inputmode="numeric" maxlength="6" required autocomplete="current-password"><button class="save">Sign in</button></form><div id="signin"></div></div>';
  showGoogleButton();
}
function showGoogleButton() {
  if (!CLIENT_ID || !$('signin') || !window.google) return;
  google.accounts.id.initialize({ client_id: CLIENT_ID, callback: signedIn });
  google.accounts.id.renderButton($('signin'), { theme: 'filled_blue', size: 'large', text: 'signin_with' });
}
async function signedIn(answer) {
  try { await enter({ action: 'login', credential: answer.credential }); } catch (e) { toast(e.message, true); }
}
async function enter(body) {
  const res = await call(body);
  localStorage.setItem('session', res.session);
  tab = 'Home'; type = request = '';
  await load();
}

// ---------- screens ----------
async function load() {
  if (!data) $('page').innerHTML = '<p class="wait">Loading...</p>';
  try {
    data = await call({ action: 'home' });
    show();
  } catch (e) {
    toast(e.message, true);
    if (!data && localStorage.getItem('session')) $('page').innerHTML = '<p class="wait">Could not load. Press Refresh.</p>';
    if (localStorage.getItem('session')) $('top').hidden = false;
  }
}

function show() {
  $('top').hidden = $('tabs').hidden = false;
  $('who').textContent = data.user.name;
  $('role').textContent = data.user.role;
  $('tabs').innerHTML = ['Home', 'Add', 'Stock', 'History'].map(t => `<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${t}</button>`).join('');
  if (tab === 'Home') $('page').innerHTML = homePage();
  if (tab === 'Add') $('page').innerHTML = addPage();
  if (tab === 'Stock') $('page').innerHTML = stockPage();
  if (tab === 'History') $('page').innerHTML = historyPage();
}

function boxTable(boxes) {
  const sum = k => boxes.reduce((t, b) => t + b[k], 0);
  const line = b => `<td>${n(b.made)}</td><td>${n(b.moved)}</td><td>${n(b.sent)}</td><td><b class="${b.left < 0 ? 'bad' : ''}">${n(b.left)}</b></td></tr>`;
  return '<div class="card"><table><tr><th>Box</th><th>Made</th><th>Received / Given</th><th>Sent</th><th>Left</th></tr>'
    + boxes.map(b => `<tr><td>${esc(b.product)}</td>` + line(b)).join('')
    + '<tr class="total"><td>Total</td>' + line({ made: sum('made'), moved: sum('moved'), sent: sum('sent'), left: sum('left') }) + '</table></div>';
}

function homePage() {
  const left = data.people.reduce((t, p) => t + p.boxes.reduce((s, b) => s + b.left, 0), 0);
  return `<div class="big"><div>Made today<b>${n(data.madeToday)}</b></div><div>This month<b>${n(data.madeMonth)}</b></div><div>Boxes left<b>${n(left)}</b></div></div>`
    + data.people.map(p => `<h2>${esc(p.name)}</h2>` + boxTable(p.boxes)).join('')
    + '<h2>Boxes possible from stock</h2><div class="card"><table><tr><th>Box</th><th>Boxes</th></tr>'
    + data.possible.map(p => `<tr><td>${esc(p.product)}<small>${p.item ? 'Least stock: ' + esc(p.item) : ''}</small></td><td><b>${p.boxes === null ? '-' : n(p.boxes)}</b></td></tr>`).join('') + '</table></div>';
}

function stockPage() {
  return '<h1>Stock now</h1><p class="soft">Last count + purchase - used in boxes</p><div class="card"><table><tr><th>Item</th><th>Stock</th></tr>'
    + data.stock.map(s => `<tr><td>${esc(s.item)}<small>${s.counted ? 'Counted ' + day(s.counted) : 'Not counted'}</small></td><td><b class="${s.now < 0 ? 'bad' : ''}">${s.now === null ? '-' : n(s.now)}</b> ${esc(s.unit)}</td></tr>`).join('') + '</table></div>';
}

function addPage() {
  if (!type) type = data.canAdd[0];
  if (!request) request = newRequest();
  const boxes = type === 'made' || type === 'sent', admin = data.user.role === 'Admin';
  const list = boxes ? data.products.map(p => ({ name: p, unit: '' })) : data.items;
  const mine = admin ? null : data.people[0];
  const leftOf = p => type === 'sent' && mine ? `<small>Left: ${n(mine.boxes.find(b => b.product === p).left)}</small>` : '';
  return (data.canAdd.length > 1 ? '<div class="types">' + data.canAdd.map(t => `<button data-type="${t}" class="${t === type ? 'on' : ''}">${TYPE_SHORT[t]}</button>`).join('') + '</div>' : '')
    + `<h1>${TYPE_NAME[type]}</h1><form id="form"><label for="date">Date</label><input id="date" type="date" required value="${data.today}" max="${data.today}">`
    + (boxes && admin ? `<label for="name">Name</label><select id="name" required><option value="">Choose</option>${data.people.map(p => `<option>${esc(p.name)}</option>`).join('')}</select>` : '')
    + (type === 'purchase' ? `<label for="vendor">Vendor</label><input id="vendor" list="vendors" required maxlength="80" autocomplete="off"><datalist id="vendors">${data.vendors.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : '')
    + `<h2>Quantity</h2><p class="soft">${type === 'count' ? 'Write the counted stock at the end of the day. Leave blank if not counted.' : 'Leave blank if none.'}</p><div class="card">`
    + list.map(i => `<label class="qty"><span>${esc(i.name)}${i.unit ? `<small>${esc(i.unit)}</small>` : leftOf(i.name)}</span><input data-what="${esc(i.name)}" type="number" min="0" step="${i.unit === 'MTR' ? '0.01' : '1'}" inputmode="${i.unit === 'MTR' ? 'decimal' : 'numeric'}"></label>`).join('')
    + '</div><button class="save">Save</button></form>';
}

function historyPage() {
  if (!data.history.length) return '<h1>History</h1><p class="wait">No entries yet</p>';
  return '<h1>History</h1><p class="soft">Last 100 entries. A wrong entry can be removed within 48 hours.</p><div class="card">'
    + data.history.map(h => `<div class="item"><div>${esc(h.what)}<small>${day(h.date)} · ${h.transfer ? 'Received / Given' : TYPE_NAME[h.type]}${h.name ? ' · ' + esc(h.name) : ''}</small></div><b>${n(h.qty)} ${esc(h.unit)}</b>${h.request ? `<button data-cancel="${esc(h.request)}">Remove</button>` : ''}</div>`).join('') + '</div>';
}

// ---------- actions ----------
async function save() {
  const rows = [...document.querySelectorAll('[data-what]')].filter(i => i.value !== '').map(i => ({ what: i.dataset.what, qty: Number(i.value) }));
  if (!rows.length) return toast('Enter at least one quantity', true);
  const body = { action: 'add', type, request, date: $('date').value, rows };
  if ($('name')) body.name = $('name').value;
  if ($('vendor')) body.vendor = $('vendor').value;
  await work(document.querySelector('.save'), 'Saving...', async () => {
    const res = await call(body);
    request = '';
    toast(res.already ? 'This was already saved. Check it below.' : 'Saved');
    tab = 'History';
    await load();
  });
}

async function cancel(button) {
  const id = button.dataset.cancel, rows = data.history.filter(h => h.request === id);
  if (!confirm('Remove this entry?\n' + rows.map(h => h.what + ': ' + h.qty).join('\n'))) return;
  await work(button, '...', async () => {
    await call({ action: 'cancel', request: id });
    toast('Removed');
    await load();
  });
}

async function work(button, text, job) {
  if (busy) return;
  const old = button.textContent;
  busy = button.disabled = true;
  button.textContent = text;
  try { await job(); } catch (e) { toast(e.message, true); }
  busy = button.disabled = false;
  button.textContent = old;
}

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  if (b.dataset.tab) { tab = b.dataset.tab; show(); scrollTo(0, 0); }
  if (b.dataset.type) { type = b.dataset.type; request = ''; show(); }
  if (b.dataset.cancel) cancel(b);
  if (b.id === 'refresh') work(b, '...', load);
  if (b.id === 'logout') { if (window.google) google.accounts.id.disableAutoSelect(); showLogin(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'login') work(e.target.querySelector('.save'), 'Please wait...', () => enter({ action: 'loginPin', email: $('email').value, pin: $('pin').value }));
  else save();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (localStorage.getItem('session')) load(); else showLogin();
