// Opens the screens and handles every tap.
const $ = id => document.getElementById(id);
let tab = 'Home', type = '', filter = '', old = null, installEvent = null, onYes = null, drawn = '';
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function toast(text, error) {
  $('toast').textContent = text;
  $('toast').className = error ? 'show error' : 'show';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').className = ''; }, error ? 6000 : 2500);
}
function openSheet(html) { $('sheet').innerHTML = html; if (!$('sheet').open) $('sheet').showModal(); }

function showLogin() {
  $('top').hidden = $('tabs').hidden = true;
  if ($('sheet').open) $('sheet').close();
  drawn = type = '';
  $('page').className = '';
  $('page').innerHTML = loginScreen();
  showGoogleButton();
}

// ---------- draw ----------
function show() {
  if (!data) return;
  const form = tab === 'Add' && type;
  $('top').hidden = false;
  $('tabs').hidden = !!form;
  $('tabs').innerHTML = tabBar(tab);
  drawTop();
  const html = form ? formScreen(type, old) : { Home: homeScreen, Stock: stockScreen, Add: chooseScreen, History: () => historyScreen(filter) }[tab]();
  $('page').className = form ? 'form' : '';
  $('page').innerHTML = drawn = html;
  if (form) total();
}
function drawTop() {
  const form = tab === 'Add' && type;
  $('top').innerHTML = topBar(form ? TYPES[type].name : { Home: 'CSGPL Stock', Stock: 'Stock now', Add: 'New entry', History: 'History' }[tab], form);
}
// New numbers came. An open form is never drawn again, so nothing typed is lost.
function changed(onlyTop) {
  if (!data || !signedIn()) return;
  drawTop();
  if (onlyTop || (tab === 'Add' && type)) return;
  const html = { Home: homeScreen, Stock: stockScreen, Add: chooseScreen, History: () => historyScreen(filter) }[tab]();
  if (html !== drawn) show();
}
function go(to, newType = '', values = null) {
  tab = to; type = newType; old = values;
  show();
  scrollTo(0, 0);
}
// The back button of the phone closes the form first.
function openForm(t, values) { history.pushState({ form: 1 }, ''); go('Add', t, values); }

// ---------- form ----------
const readRows = () => [...document.querySelectorAll('[data-what]')].filter(i => i.value !== '' && !(Number(i.value) === 0 && type !== 'count')).map(i => ({ what: i.dataset.what, qty: Number(i.value) }));
function total() {
  const rows = readRows(), boxes = type === 'made' || type === 'sent';
  $('total').innerHTML = boxes ? `<b>${num(sum(rows, 'qty'))}</b> boxes` : `<b>${rows.length}</b> ${rows.length === 1 ? 'item' : 'items'}`;
  if (type !== 'sent') return;
  const person = peopleNow().find(p => p.name === ($('name') ? $('name').value : data.user.name));
  document.querySelectorAll('[data-row]').forEach(r => {
    const box = person && person.boxes.find(b => b.product === r.dataset.row);
    r.querySelector('small').textContent = box ? 'Left: ' + num(box.left) : '';
    r.classList.toggle('wrong', !!box && Number(r.querySelector('input').value) > box.left);
  });
}
function save() {
  const rows = readRows();
  if (!rows.length) return toast(type === 'count' ? 'Enter at least one count' : 'Enter at least one quantity', true);
  if (document.querySelector('.wrong')) return toast('You cannot send more boxes than are left', true);
  const body = { action: 'add', type, request: old ? old.request : newRequest(), date: $('date').value, rows };
  if ($('name')) body.name = $('name').value;
  if ($('vendor')) body.vendor = $('vendor').value.trim();
  $('toast').className = '';
  go('Home');
  addToQueue(body);
  show();
}

// ---------- sign in ----------
async function enter(body) {
  const button = document.querySelector('#login .main');
  button.disabled = true;
  button.textContent = 'Signing in';
  try {
    const res = await call(body);
    localStorage.setItem('session', res.session);
    go('Home');
    sendQueue();
  } catch (e) {
    toast(e.message, true);
    button.disabled = false;
    button.textContent = 'Sign in';
  }
}
function showGoogleButton() {
  if (!CLIENT_ID || !$('signin')) return;
  if (!window.google) {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = showGoogleButton;
    return document.head.append(s);
  }
  google.accounts.id.initialize({ client_id: CLIENT_ID, callback: a => enter({ action: 'login', credential: a.credential }) });
  google.accounts.id.renderButton($('signin'), { theme: 'filled_blue', size: 'large', text: 'signin_with' });
}

// ---------- taps ----------
const actions = {
  refresh: () => refresh().then(() => toast('Updated')).catch(e => toast(e.message, true)),
  profile: () => openSheet(profileSheet()),
  install: () => openSheet(installSheet(!!installEvent)),
  askInstall: () => { installEvent.prompt(); installEvent = null; $('sheet').close(); },
  close: () => $('sheet').close(),
  yes: () => { $('sheet').close(); onYes(); },
  logout: () => {
    const wait = myQueue().length;
    if (!wait) return signOut();
    onYes = () => { setQueue(queue.filter(q => q.email !== data.user.email)); signOut(); };
    openSheet(confirmSheet('Sign out?', [wait + (wait === 1 ? ' entry is' : ' entries are') + ' not saved yet and will be lost.'], 'Sign out'));
  }
};
function removeEntry(id) {
  const rows = data.history.filter(h => h.request === id);
  onYes = async () => {
    const button = document.querySelector(`[data-cancel="${id}"]`);
    if (button) button.closest('.card').classList.add('fade');
    try { await call({ action: 'cancel', request: id }); toast('Removed'); } catch (e) { toast(e.message, true); }
    if (data) show();
  };
  openSheet(confirmSheet('Remove this entry?', rows.map(h => h.what + ': ' + num(h.qty)), 'Remove'));
}

document.addEventListener('click', e => {
  if (e.target === $('sheet')) return $('sheet').close();
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.do) actions[d.do]();
  if (d.go === 'back') { if (history.state && history.state.form) history.back(); else go('Home'); } else if (d.go === 'Add' && data.canAdd.length === 1) openForm(data.canAdd[0]); else if (d.go) go(d.go);
  if (d.add) openForm(d.add);
  if (d.filter !== undefined) { filter = d.filter; show(); }
  if (d.cancel) removeEntry(d.cancel);
  if (d.fix) { const q = queue.find(x => x.body.request === d.fix); openForm(q.body.type, q.body); }
  if (d.drop) { setQueue(queue.filter(q => q.body.request !== d.drop)); show(); }
  if (d.date) { $('date').value = d.date; markDate(); }
  if (d.step) {
    const input = b.parentNode.querySelector('input'), v = Math.max(0, (Number(input.value) || 0) + Number(d.step));
    input.value = v || '';
    total();
  }
});
const markDate = () => document.querySelectorAll('[data-date]').forEach(b => b.classList.toggle('on', b.dataset.date === $('date').value));
document.addEventListener('input', e => {
  if (e.target.id === 'date') markDate();
  if (e.target.id === 'find') {
    const words = e.target.value.trim().toLowerCase();
    document.querySelectorAll('[data-row]').forEach(r => { r.hidden = !r.dataset.row.toLowerCase().includes(words); });
  }
  if (e.target.dataset.what || e.target.id === 'name') total();
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'login') enter({ action: 'loginPin', email: $('email').value, pin: $('pin').value });
  else save();
});

// ---------- start ----------
addEventListener('popstate', () => { if (data && signedIn() && type) go('Home'); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if ($('sheet').open && $('sheet').querySelector('ol')) actions.install(); });
addEventListener('online', () => { offline = false; changed(); sendQueue(); });
const wake = () => { if (document.hidden || !signedIn()) return; sendQueue(); if (Date.now() - loadedAt > 30000) refresh().catch(() => {}); };
document.addEventListener('visibilitychange', wake);
setInterval(() => { if (!document.hidden && myQueue().some(q => !q.error)) sendQueue(); }, RETRY_SECONDS * 1000);
setInterval(() => { if (Date.now() - loadedAt > 120000) wake(); }, 30000);

if ('serviceWorker' in navigator) {
  const first = !navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(e => console.warn(e.message));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!first && !(tab === 'Add' && type) && !(!signedIn() && $('email') && $('email').value)) location.reload(); });
}
if (!signedIn()) showLogin();
else if (data) { show(); if (myQueue().some(q => !q.error)) sendQueue(); else refresh().catch(e => toast(e.message, true)); }
else {
  $('page').innerHTML = '<div class="start"><img src="mark.png" alt="" width="72"><p>Loading</p></div>';
  refresh().then(show).catch(e => { if (signedIn()) $('page').innerHTML = `<div class="start"><img src="mark.png" alt="" width="72"><p>${esc(e.message)}</p><button class="main" onclick="location.reload()">Try again</button></div>`; });
}
// The link with ?install is for sending to staff: it opens the install steps.
if (location.search.includes('install') && !isInstalled()) actions.install();
