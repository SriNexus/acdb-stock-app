// The HTML of every screen.
const TYPES = {
  made: { name: 'Boxes made', short: 'Made', icon: 'box' },
  sent: { name: 'Sent to warehouse', short: 'Sent', icon: 'truck' },
  count: { name: 'Stock count', short: 'Count', icon: 'list' },
  purchase: { name: 'Purchase', short: 'Purchase', icon: 'cart' }
};
const ICONS = {
  home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  stock: '<path d="M4 5h16v5H4zM4 14h16v5H4zM10 7.5h4M10 16.5h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  box: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  list: '<path d="M6 4h12v17H6zM9 3h6v3H9zM9 11h6M9 15h4"/>',
  cart: '<path d="M3 4h2.5l2 11h10l2-8H6.5"/><circle cx="9" cy="19" r="1.6"/><circle cx="16" cy="19" r="1.6"/>',
  back: '<path d="m14 6-6 6 6 6"/>', next: '<path d="m10 6 6 6-6 6"/>',
  sync: '<path d="M19 8a8 8 0 0 0-14-1M5 3v4h4M5 16a8 8 0 0 0 14 1M19 21v-4h-4"/>',
  phone: '<path d="M7 3h10v18H7zM11 18h2"/>', out: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const esc = v => String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const num = v => v === null ? '-' : Number(v).toLocaleString('en-IN');
const sum = (list, key) => list.reduce((t, x) => t + x[key], 0);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dayName(d) {
  if (d === todayDate()) return 'Today';
  if (d === todayDate(1)) return 'Yesterday';
  const [y, m, k] = d.split('-');
  return Number(k) + ' ' + MONTHS[m - 1] + ' ' + y;
}

// ---------- parts used on every screen ----------
function topBar(title, back) {
  const wait = myQueue().filter(q => !q.error).length;
  const status = offline ? 'No internet' : sending ? 'Saving' : loading ? 'Updating' : '';
  return (back ? `<button class="round" data-go="back" aria-label="Back">${icon('back')}</button>` : '<img src="mark.png" alt="CSGPL" width="38" height="38">')
    + `<b>${esc(title)}</b>`
    + (status || wait ? `<span class="status${offline ? ' off' : ''}">${status || 'Waiting'}${wait ? ' ' + wait : ''}</span>` : '')
    + (back ? '' : `<button class="round" data-do="refresh" aria-label="Refresh">${icon('sync')}</button><button class="me" data-do="profile" aria-label="My account">${esc(data.user.name.slice(0, 1).toUpperCase())}</button>`);
}
function tabBar(now) {
  return [['Home', 'home'], ['Stock', 'stock'], ['Add', 'plus'], ['History', 'clock']]
    .map(([t, i]) => `<button data-go="${t}" class="${t === now ? 'on' : ''}${t === 'Add' ? ' add' : ''}"${t === now ? ' aria-current="page"' : ''}><span>${icon(i)}</span>${t}</button>`).join('');
}
const productLabel = p => { const [kind, make] = p.split(' '); return `<span class="kind ${kind.toLowerCase()}">${kind}</span>${esc(make)}`; };

// ---------- sign in ----------
function loginScreen() {
  return `<section class="login"><img src="logo.png" alt="Chaitanyasri Greentech Private Limited" width="280">
    <h1>ACDB DCDB Stock</h1>
    <form id="login"><label for="email">Gmail</label><input id="email" type="email" required autocomplete="username" placeholder="name@gmail.com">
    <label for="pin">6 digit PIN</label><input id="pin" type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="current-password">
    <button class="main">Sign in</button></form><div id="signin"></div>
    ${isInstalled() ? '' : `<button class="plain" data-do="install">${icon('phone')}Install on this phone</button>`}</section>`;
}

// ---------- home ----------
function homeScreen() {
  const people = peopleNow().sort((a, b) => sum(b.boxes, 'left') - sum(a.boxes, 'left')), made = madeNow(), maker = data.user.role === 'Maker';
  const left = people.reduce((t, p) => t + sum(p.boxes, 'left'), 0);
  return `<section class="hero"><p>${maker ? 'Boxes left with you' : 'Boxes left with all'}</p><strong>${num(left)}</strong>
      <div><span>Made today<b>${num(made.today)}</b></span><span>Made this month<b>${num(made.month)}</b></span></div></section>
    <div class="actions n${data.canAdd.length}">${data.canAdd.map(t => `<button data-add="${t}"><span class="ic ${t}">${icon(TYPES[t].icon)}</span>${TYPES[t].name}</button>`).join('')}</div>`
    + problems()
    + people.map(p => personCard(p, maker)).join('')
    + `<h2>Boxes you can make from stock</h2><div class="card">${data.possible.map(p => `<div class="row"><div>${productLabel(p.product)}<small>${p.item ? (p.boxes ? 'First to finish: ' : 'Finished: ') + esc(p.item) : ''}</small></div><b class="${p.boxes === 0 ? 'bad' : ''}">${num(p.boxes)}</b></div>`).join('')}</div>`;
}
function personCard(p, maker) {
  return `<h2>${maker ? 'Your boxes' : esc(p.name)}</h2><div class="card"><div class="boxes">`
    + p.boxes.map(b => `<div>${productLabel(b.product)}<p><b class="${b.left < 0 ? 'bad' : ''}">${num(b.left)}</b> <small>left</small></p></div>`).join('')
    + `</div><details><summary>Made, sent and left</summary><table><tr><th>Box</th><th>Made</th><th>Received / Given</th><th>Sent</th><th>Left</th></tr>`
    + p.boxes.concat({ product: 'Total', made: sum(p.boxes, 'made'), moved: sum(p.boxes, 'moved'), sent: sum(p.boxes, 'sent'), left: sum(p.boxes, 'left') })
      .map(b => `<tr><td>${esc(b.product)}</td><td>${num(b.made)}</td><td>${num(b.moved)}</td><td>${num(b.sent)}</td><td>${num(b.left)}</td></tr>`).join('')
    + '</table></details></div>';
}

// ---------- stock ----------
function stockScreen() {
  const line = s => `<div class="row"><div>${esc(s.item)}<small>${s.counted ? 'Counted ' + dayName(s.counted) : 'Not counted yet'}</small></div>${s.now !== null && s.now <= 0 ? '<i class="tag">Finished</i>' : ''}<b class="${s.now !== null && s.now <= 0 ? 'bad' : ''}">${num(s.now)}</b><em>${s.unit === 'MTR' ? 'm' : 'pcs'}</em></div>`;
  return `<p class="note">Last count + purchase - used in boxes</p><div class="card">${data.stock.map(line).join('')}</div>`;
}

// ---------- add ----------
function chooseScreen() {
  return `<div class="choose">${data.canAdd.map(t => `<button data-add="${t}"><span class="ic ${t}">${icon(TYPES[t].icon)}</span><b>${TYPES[t].name}</b>${icon('next')}</button>`).join('')}</div>`;
}
function formScreen(type, old) {
  const boxes = type === 'made' || type === 'sent', admin = data.user.role === 'Admin';
  const list = boxes ? data.products.map(p => ({ name: p, unit: '' })) : data.items;
  const date = old ? old.date : todayDate(), value = w => { const r = old && old.rows.find(x => x.what === w); return r ? r.qty : ''; };
  const chip = (d, t) => `<button type="button" data-date="${d}" class="${d === date ? 'on' : ''}">${t}</button>`;
  return `<form id="form"><div class="field"><label for="date">Date</label><div class="dates">${chip(todayDate(), 'Today')}${chip(todayDate(1), 'Yesterday')}<input id="date" type="date" required value="${date}" max="${todayDate()}"></div></div>`
    + (boxes && admin ? `<div class="field"><label for="name">Name</label><select id="name" required><option value="">Choose</option>${data.people.map(p => `<option${old && old.name === p.name ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>` : '')
    + (type === 'purchase' ? `<div class="field"><label for="vendor">Vendor</label><input id="vendor" list="vendors" required maxlength="80" autocomplete="off" placeholder="Choose or write a name" value="${old ? esc(old.vendor) : ''}"><datalist id="vendors">${data.vendors.map(v => `<option value="${esc(v)}">`).join('')}</datalist></div>` : '')
    + (boxes ? '' : `<div class="field"><label for="find">${type === 'count' ? 'Counted stock at the end of the day' : 'Quantity'}</label><input id="find" type="search" placeholder="Find an item" autocomplete="off"></div>`)
    + `<div class="card">${list.map(i => `<div class="row qty" data-row="${esc(i.name)}"><label for="q-${esc(i.name)}">${boxes ? productLabel(i.name) : esc(i.name)}<small>${i.unit === 'MTR' ? 'Metre' : i.unit ? 'Pieces' : ''}</small></label>
        ${boxes ? `<button type="button" data-step="-1" aria-label="Less">${icon('minus')}</button>` : ''}<input id="q-${esc(i.name)}" data-what="${esc(i.name)}" type="number" min="0" step="${i.unit === 'MTR' ? '0.01' : '1'}" inputmode="${i.unit === 'MTR' ? 'decimal' : 'numeric'}" placeholder="0" value="${value(i.name)}">${boxes ? `<button type="button" data-step="1" aria-label="More">${icon('plus')}</button>` : ''}</div>`).join('')}</div>
      <div class="bottom"><span id="total"></span><button class="main">Save</button></div></form>`;
}

// ---------- history ----------
function problems() {
  return myQueue().map(q => `<div class="pending${q.error ? ' error' : ''}"><div><b>${TYPES[q.body.type].name}</b><small>${q.body.rows.map(r => esc(r.what) + ': ' + num(r.qty)).join(', ')}</small><small>${q.error ? 'Not saved: ' + esc(q.error) : offline ? 'Will be saved when the internet is back' : 'Saving'}</small></div>${q.error ? `<button data-fix="${esc(q.body.request)}">Correct</button><button data-drop="${esc(q.body.request)}">Delete</button>` : ''}</div>`).join('');
}
function historyScreen(filter) {
  const list = data.history.filter(h => !filter || h.type === filter), kinds = Object.keys(TYPES).filter(t => data.history.some(h => h.type === t));
  let last = '', html = '';
  list.forEach(h => {
    if (h.date !== last) { html += `${last ? '</div>' : ''}<h2>${dayName(h.date)}</h2><div class="card">`; last = h.date; }
    html += `<div class="row"><span class="ic small ${h.type}">${icon(TYPES[h.type].icon)}</span><div>${esc(h.what)}<small>${h.transfer ? 'Received / Given' : TYPES[h.type].name}${h.name && h.name !== data.user.name ? ', ' + esc(h.name) : ''}</small></div><b>${num(h.qty)}</b>${h.unit === 'MTR' ? '<em>m</em>' : ''}${h.request ? `<button class="round" data-cancel="${esc(h.request)}" aria-label="Remove">${icon('close')}</button>` : ''}</div>`;
  });
  return (kinds.length > 1 ? `<div class="chips"><button data-filter="" class="${filter ? '' : 'on'}">All</button>${kinds.map(t => `<button data-filter="${t}" class="${t === filter ? 'on' : ''}">${TYPES[t].short}</button>`).join('')}</div>` : '')
    + problems() + (html ? html + '</div><p class="note">Last 100 entries. You can remove your own entry within 48 hours.</p>' : '<p class="empty">No entries yet</p>');
}

// ---------- sheets that open from the bottom ----------
function profileSheet() {
  return `<img src="logo.png" alt="Chaitanyasri Greentech Private Limited" width="210"><h2>${esc(data.user.name)}</h2><p>${esc(data.user.email)}<br>${{ Maker: 'Manufacture', Purchase: 'Purchase', Admin: 'Admin' }[data.user.role]}</p>
    ${isInstalled() ? '' : `<button class="wide" data-do="install">${icon('phone')}Install on this phone</button>`}
    <button class="wide" data-do="logout">${icon('out')}Sign out</button><button class="wide end" data-do="close">Close</button>`;
}
function installSheet(canAsk) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const steps = {
    iPhone: ['Open this page in Safari', `Tap Share ${icon('share')}`, 'Tap Add to Home Screen', 'Tap Add'],
    Android: ['Open this page in Chrome', 'Tap the three dots at the top', 'Tap Add to Home screen', 'Tap Install']
  };
  const part = k => `<h3>${k}</h3><ol>${steps[k].map(s => `<li>${s}</li>`).join('')}</ol>`;
  return `<img src="icon-192.png" alt="" width="72" height="72"><h2>Install CSGPL Stock</h2>`
    + (canAsk ? '<button class="main" data-do="askInstall">Install now</button>' : ios ? part('iPhone') + part('Android') : part('Android') + part('iPhone'))
    + '<button class="wide end" data-do="close">Close</button>';
}
function confirmSheet(title, lines, yes) {
  return `<h2>${esc(title)}</h2><p>${lines.map(esc).join('<br>')}</p><button class="main danger" data-do="yes">${esc(yes)}</button><button class="wide end" data-do="close">Keep it</button>`;
}
