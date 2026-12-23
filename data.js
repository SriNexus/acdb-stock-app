// Data of the app: it is kept on the phone, so screens open at once and entries are sent in the background.
const RETRY_SECONDS = 15, CALL_SECONDS = 45;
const store = {
  get: key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set: (key, value) => localStorage.setItem(key, JSON.stringify(value))
};
let data = store.get('home');         // last numbers from the server
let queue = store.get('queue') || []; // entries that are not in the sheet yet
let calls = 0, applied = 0, sending = false, loading = false, offline = false, loadedAt = 0;

// India time, same as the server
const todayDate = (back = 0) => new Date(Date.now() + 19800000 - back * 86400000).toISOString().slice(0, 10);
const newRequest = () => Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16)).join('');
const signedIn = () => !!localStorage.getItem('session');
const myQueue = () => data ? queue.filter(q => q.email === data.user.email) : [];

async function call(body) {
  const no = ++calls, stop = new AbortController(), timer = setTimeout(() => stop.abort(), CALL_SECONDS * 1000);
  body.session = localStorage.getItem('session') || '';
  let res;
  try {
    // text/plain keeps the request simple, Apps Script cannot answer a CORS pre-check
    const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: stop.signal });
    res = await r.json();
  } catch (e) {
    offline = true;
    const error = new Error('No connection. Check the internet.');
    error.later = true;
    throw error;
  } finally { clearTimeout(timer); }
  offline = false;
  if (!res.ok) {
    const error = new Error(res.error);
    error.later = !!res.busy;
    error.login = !!res.login;
    if (error.login && signedIn()) signOut();
    throw error;
  }
  // an older answer must not replace a newer one
  const home = body.action === 'home' ? res.data : res.data.home;
  if (home && no > applied && (signedIn() || res.data.session)) {
    applied = no;
    loadedAt = Date.now();
    data = home;
    store.set('home', data);
  }
  return res.data;
}

async function refresh() {
  if (loading || sending || !signedIn()) return;
  loading = true;
  changed(true);
  try { await call({ action: 'home' }); } finally { loading = false; changed(); }
}

// ---------- entries waiting to be sent ----------
function setQueue(list) { queue = list; store.set('queue', queue); }

function addToQueue(body) {
  setQueue([...queue.filter(q => q.body.request !== body.request), { email: data.user.email, body, error: '' }]);
  sendQueue();
}

async function sendQueue() {
  if (sending || !signedIn() || !data) return;
  sending = true;
  let item;
  while (signedIn() && (item = myQueue().find(q => !q.error))) {
    changed(true);
    const id = item.body.request;
    try {
      const res = await call({ ...item.body });
      setQueue(queue.filter(q => q.body.request !== id));
      toast(res.already ? 'This was already saved before' : 'Saved in the sheet');
    } catch (e) {
      if (e.later || e.login) break; // stays in the list and is sent again later
      setQueue(queue.map(q => q.body.request === id ? { ...q, error: e.message } : q));
      toast('Not saved: ' + e.message, true);
    }
  }
  sending = false;
  changed();
}

function signOut() {
  ['session', 'home'].forEach(k => localStorage.removeItem(k));
  data = null;
  applied = calls;
  showLogin();
}

// Numbers on the screen include the entries that are still on the way.
function peopleNow() {
  const people = data.people.map(p => ({ name: p.name, boxes: p.boxes.map(b => ({ ...b })) }));
  myQueue().filter(q => !q.error && (q.body.type === 'made' || q.body.type === 'sent')).forEach(q => {
    const person = people.find(p => p.name === (q.body.name || data.user.name));
    if (person) q.body.rows.forEach(r => {
      const box = person.boxes.find(b => b.product === r.what);
      box[q.body.type] += r.qty;
      box.left += q.body.type === 'made' ? r.qty : -r.qty;
    });
  });
  return people;
}
function madeNow() {
  const today = todayDate(), same = data.today === today, month = data.today.slice(0, 7) === today.slice(0, 7);
  const add = test => myQueue().filter(q => !q.error && q.body.type === 'made' && test(q.body.date)).reduce((t, q) => t + q.body.rows.reduce((s, r) => s + r.qty, 0), 0);
  return { today: (same ? data.madeToday : 0) + add(d => d === today), month: (month ? data.madeMonth : 0) + add(d => d.slice(0, 7) === today.slice(0, 7)) };
}
