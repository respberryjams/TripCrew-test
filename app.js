/* Pure parser: sheets = { sheetName: rows[][] } -> trip object */
function parseTrip(sheets, fileName) {
  var MONTHS = { jan:0, januari:0, january:0, feb:1, februari:1, february:1, mac:2, mar:2, march:2, apr:3, april:3,
    mei:4, may:4, jun:5, june:5, julai:6, jul:6, july:6, ogos:7, ogo:7, aug:7, august:7, sep:8, sept:8, september:8,
    okt:9, oktober:9, oct:9, october:9, nov:10, november:10, dis:11, disember:11, dec:11, december:11 };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var s = function (v) { return v == null ? '' : String(v).trim(); };
  var low = function (v) { return s(v).toLowerCase(); };

  function timeStr(v) {
    if (typeof v === 'number' && v >= 0 && v < 1.0001) {
      var m = Math.round(v * 1440) % 1440;
      return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
    }
    if (v instanceof Date) return pad(v.getHours()) + ':' + pad(v.getMinutes());
    var t = s(v).match(/^(\d{1,2})[:.](\d{2})\s*(am|pm)?/i);
    if (t) {
      var h = +t[1];
      if (t[3] && /pm/i.test(t[3]) && h < 12) h += 12;
      if (t[3] && /am/i.test(t[3]) && h === 12) h = 0;
      return pad(h) + ':' + t[2];
    }
    return '';
  }
  function parseDate(txt) {
    var m = s(txt).match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
    if (!m) return '';
    var mo = MONTHS[m[2].toLowerCase()];
    if (mo == null) return '';
    return m[3] + '-' + pad(mo + 1) + '-' + pad(+m[1]);
  }
  function findHeader(rows, test) {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || [];
      for (var j = 0; j < r.length; j++) if (test(low(r[j]), r)) return i;
    }
    return -1;
  }
  function colOf(row, re) {
    for (var j = 0; j < row.length; j++) if (re.test(low(row[j]))) return j;
    return -1;
  }

  var trip = { name: '', limiterUid: null, days: [], members: [], notes: [], pack: [], packNotes: [], warnings: [] };
  var base = String(fileName || 'Trip').replace(/\.[^.]+$/, '').replace(/^[0-9a-f]{8}-/i, '').replace(/[_]+/g, ' ').trim();
  trip.name = base || 'Trip';

  Object.keys(sheets).forEach(function (name) {
    var rows = sheets[name] || [];
    var hDay = findHeader(rows, function (c) { return (c === 'masa' || c === 'time'); });
    var hPack = findHeader(rows, function (c) { return (c === 'barangan' || c === 'items' || c === 'packing list'); });
    var hMem = findHeader(rows, function (c, r) { return (c === 'nama' || c === 'name') && colOf(r, /motor|bike|vehicle|kenderaan/) >= 0; });

    if (hDay >= 0) {
      var hr = rows[hDay];
      var cAct = colOf(hr, /^(aktiviti|activity)$/), cAlt = colOf(hr, /backup/), cNote = colOf(hr, /komen|comment|notes?/);
      if (cAct < 0) cAct = 1;
      var day = { id: 'd' + (trip.days.length + 1), name: name, label: '', sub: '', date: '', title: '', stay: '', gmap: '', waze: '', rows: [] };
      var dm = name.match(/day\s*(\d+)\s*(.*)/i);
      day.label = dm ? 'Day ' + dm[1] : name;
      day.sub = dm ? dm[2].trim() : '';
      for (var i = 0; i < hDay; i++) {
        var r = rows[i] || [], k = low(r[0]), v = s(r[1]);
        if (!v) continue;
        if (k === 'aktiviti' || k === 'activity') { day.title = v; day.date = parseDate(v); }
        else if (/homestay|penginapan|hotel|stay/.test(k)) day.stay = v;
        else if (/gmap|google/.test(k)) day.gmap = v;
        else if (/waze/.test(k)) day.waze = v;
      }
      for (var j = hDay + 1; j < rows.length; j++) {
        var q = rows[j] || [];
        var act = s(q[cAct]);
        if (!act) continue;
        day.rows.push({ t: timeStr(q[0]), act: act, alt: cAlt >= 0 ? s(q[cAlt]) : '', note: cNote >= 0 ? s(q[cNote]) : '' });
      }
      trip.days.push(day);
    } else if (hPack >= 0) {
      var ph = rows[hPack];
      var cB = colOf(ph, /^(barangan|items?|packing list)$/), cW = colOf(ph, /pembawa|carrier|bringer/), cK = colOf(ph, /komen|comment|notes?/);
      var maxCol = Math.max(cB, cW, cK);
      for (var a = hPack + 1; a < rows.length; a++) {
        var pr = rows[a] || [];
        if (/^(barangan|items?|packing list)$/.test(low(pr[cB]))) continue;
        for (var c = maxCol + 1; c < pr.length; c++) if (s(pr[c])) trip.packNotes.push(s(pr[c]));
        var item = s(pr[cB]);
        if (!item) continue;
        trip.pack.push({ item: item, who: cW >= 0 ? s(pr[cW]) : '', note: cK >= 0 ? s(pr[cK]) : '' });
      }
    } else if (hMem >= 0) {
      var mh = rows[hMem];
      var cN = colOf(mh, /^(nama|name)$/), cM = colOf(mh, /motor|bike|vehicle|kenderaan/), cT = colOf(mh, /tumpang|pillion|passenger/), cF = colOf(mh, /perjalanan|tank|jarak|range/);
      for (var b = hMem + 1; b < rows.length; b++) {
        var mr = rows[b] || [];
        var nm = s(mr[cN]);
        if (nm) {
          var fuel = cF >= 0 ? s(mr[cF]) : '';
          var kms = (fuel.match(/(\d{2,3})\s*km/ig) || []).map(function (x) { return parseInt(x, 10); });
          var bike = s(mr[cM]);
          trip.members.push({
            name: nm, bike: /^n\/?a$/i.test(bike) ? '' : bike, pillion: cT >= 0 ? s(mr[cT]) : '',
            fuel: fuel, range: kms.length ? Math.max.apply(null, kms) : 0
          });
        } else {
          var txt = s(mr[0]);
          if (txt && isNaN(+txt)) trip.notes.push(txt);
        }
      }
    } else {
      trip.warnings.push('Sheet "' + name + '" was not recognised and was skipped.');
    }
  });

  trip.days.sort(function (a, b) { return (a.date || 'z').localeCompare(b.date || 'z') || (a.id < b.id ? -1 : 1); });
  trip.days.forEach(function (d, i) { d.id = 'd' + (i + 1); });
  if (!trip.days.length) trip.warnings.push('No schedule sheet (columns "Time" and "Activity") was found.');
  return trip;
}
if (typeof module !== 'undefined') module.exports = { parseTrip: parseTrip };

var SAMPLE = {"name":"December 2026","limiterUid":null,"days":[{"id":"d1","name":"Day1 Sabtu","label":"Day 1","sub":"Sat","date":"2026-12-26","title":"Day 26 December 2026","stay":"Ini Homestay (RM400 + RM100 Deposit)","gmap":"https://maps.app.goo.gl/1dqzxP5Dm6E27JpM8?g_st=aw","waze":"https://waze.com/ul/hw0zrkn6rg","rows":[{"t":"09:00","act":"Gather at R&R Jejantas Sungai Buloh (Depart 09:30 AM)","alt":"","note":"Full day route map\n\nhttps://maps.app.goo.gl/CEMbU3u6vEpAk4CG8"},{"t":"09:55","act":"Refuel at R&R Rawang Northbound, North-South Expy, 50480 Rawang, Selangor","alt":"","note":"Distance ~27 km from Sg Buloh (~25 mins ride)"},{"t":"11:05","act":"Brunch & rest at Nasi Bamboo Sungai Klah • Sungkai","alt":"","note":"Distance ~79 km from Rawang (~1 hr 10 mins). Eat & rest until 12:35 PM"},{"t":"12:50","act":"Full tank refuel at R&R Tapah (Northbound) [Petronas / Shell]","alt":"","note":"Distance ~13 km from Sungkai (~15 mins). Must full tank"},{"t":"13:40","act":"Rest, Zohor prayer & refuel at Petronas Sungai Perak (Northbound)","alt":"","note":"Distance ~66 km from Tapah (~50 mins via Ipoh / Menora Tunnel)"},{"t":"14:15","act":"Continue ride towards Penang (exit Bertam / Kepala Batas)","alt":"","note":"Distance ~120 km from Sungai Perak (~1 hr 25 mins)."},{"t":"15:40","act":"Arrive & Check-in at Ini Homestay, Taman Penaga, Kepala Batas","alt":"","note":"Rest & unpack"},{"t":"19:00","act":"Maghrib & Isyak prayers / Casual dinner (around Kepala Batas / Bertam)","alt":"","note":"Enjoy local food"},{"t":"20:30","act":"Hang out at Setia Fontaines Heritage Park / Bertam Street Market","alt":"","note":"Enjoy night lights & musical fountain"},{"t":"23:30","act":"Head back to Ini Homestay, Taman Penaga & rest","alt":"","note":"Early rest for tomorrow's ride"}]},{"id":"d2","name":"Day2 Ahad","label":"Day 2","sub":"Sun","date":"2026-12-27","title":"Day 27 December 2026","stay":"Ini Homestay, Penaga","gmap":"https://maps.app.goo.gl/1dqzxP5Dm6E27JpM8?g_st=aw","waze":"https://waze.com/ul/hw0zrkn6rg","rows":[{"t":"09:00","act":"Depart Ini Homestay, Penaga towards George Town","alt":"","note":"Morning convoy roll-out"},{"t":"10:00","act":"Breakfast / brunch at Nasi Kandar Merlin (George Town)","alt":"","note":"Union Street, George Town"},{"t":"12:30","act":"Lunch at Deens Maju Nasi Kandar (Jalan Gurdwara)","alt":"","note":"Jalan Gurdwara, George Town"},{"t":"16:30","act":"Ride back across the bridge towards Seberang Perai","alt":"","note":"Heading back to mainland"},{"t":"20:00","act":"Dinner / supper at Nasi Kandar Bawah Pokok, Butterworth","alt":"","note":"Kampung Benggali, Butterworth"},{"t":"22:30","act":"Return to Ini Homestay, Penaga","alt":"","note":"Pack up & recharge"}]},{"id":"d3","name":"Day3 Isnin","label":"Day 3","sub":"Mon","date":"2026-12-28","title":"Day 28 December 2026","stay":"Ini Homestay, Penaga","gmap":"https://maps.app.goo.gl/1dqzxP5Dm6E27JpM8?g_st=aw","waze":"https://waze.com/ul/hw0zrkn6rg","rows":[{"t":"09:00","act":"Breakfast & pack bags at Ini Homestay, Penaga","alt":"","note":"Early prep"},{"t":"10:30","act":"Check out from Ini Homestay, Penaga & start convoy return","alt":"","note":"Head back"},{"t":"11:30","act":"Full tank refuel at petrol station near Penaga / Bertam","alt":"","note":"Must full tank"},{"t":"19:30","act":"Dinner at Kerang Bakar Pantai Remis (Pantai Remis, Jeram)","alt":"","note":"Open Monday (3:30 PM - 11:00 PM)"},{"t":"22:30","act":"Arrive at final destination (Klang / Klang Valley) & disperse","alt":"","note":"End of 3D2N convoy"}]}],"members":[{"name":"Kamal","bike":"Wmoto R3TS V3","pillion":"With Kamal","fuel":"380KM full tank. 2 bars left to refuel after 300KM","range":380},{"name":"Lan","bike":"QJPort 350","pillion":"With Lan","fuel":"380KM Full. Total bar - Trip A","range":380},{"name":"Nuar","bike":"SR3 250","pillion":"With Nuar","fuel":"380KM Full tank","range":380},{"name":"Irfan","bike":"Yamaha Y15","pillion":"","fuel":"150KM Full tank","range":150},{"name":"Epul","bike":"Honda Adv160","pillion":"","fuel":"8.1L tank.. 200Km 2 bars left... Full tank 260km","range":260},{"name":"Azrul","bike":"","pillion":"Yes","fuel":"Looking for a size L helmet","range":0},{"name":"Izwan","bike":"Benelli 250","pillion":"","fuel":"350KM Full tank","range":350},{"name":"Erol","bike":"Zontes 350E","pillion":"","fuel":"380KM Full tank","range":380}],"notes":["RM100 payment to Epul"],"pack":[{"item":"Toothbrush","who":"","note":""},{"item":"Toothpaste","who":"","note":""},{"item":"Tire plug kit for punctures","who":"Epul bringing","note":""},{"item":"Raincoat","who":"Kamal has size XL","note":""},{"item":"Mini air pump","who":"Epul bringing","note":""},{"item":"Gout medicine","who":"Lan @ Irfan","note":"must"}],"packNotes":["22 August","Friday night: Gather in Langat","Saturday morning roll out"],"warnings":[]};

(function () {
  'use strict';
  var TABS = [['summary', 'Summary'], ['schedule', 'Schedule'], ['chat', 'Chat'], ['members', 'Members'], ['packing', 'Packing'], ['ride', 'Ride'], ['finance', 'Finance']];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  function parseHash() {
    var raw = (location.hash || '').replace(/^#/, ''), room = '', tab = '';
    if (raw) {
      raw.split('&').forEach(function (part) {
        var idx = part.indexOf('=');
        if (idx > -1) {
          var k = part.slice(0, idx), v = decodeURIComponent(part.slice(idx + 1));
          if (k === 'room') room = v.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
          if (k === 'tab') tab = v;
        } else if (TABS.some(function (t) { return t[0] === part; })) tab = part;
      });
    }
    return { room: room, tab: tab };
  }
  function ensureRoomInUrl(rid) {
    var cur = parseHash(), targetTab = TABS.some(function (t) { return t[0] === S.tab; }) ? S.tab : 'summary';
    var nextHash = 'room=' + encodeURIComponent(rid) + '&tab=' + encodeURIComponent(targetTab);
    if (cur.room !== rid || cur.tab !== targetTab) {
      try { history.replaceState(null, '', '#' + nextHash); } catch (e) { location.hash = nextHash; }
    }
  }

  var FIREBASE_URL = 'https://tripcrew-live-default-rtdb.asia-southeast1.firebasedatabase.app';
  var DEFAULT_ROOM = 'dec2026-convoy-x7k2p9qa4m';
  var initHash = parseHash(), savedRoom = store.get('konvoi.room');
  if (savedRoom === 'dec2026-convoy') savedRoom = '';
  var roomId = initHash.room || savedRoom || DEFAULT_ROOM;
  store.set('konvoi.room', roomId);

  var S = {
    edit: false, editKeys: {}, chatSel: '', chatEdit: '', edits: {}, tab: 'summary', tripId: 'dec2026', day: null, filter: 'all', confirmDel: null, openCarrierMenu: null,
    who: store.get('konvoi.who') || '', imported: [], state: {}, online: false, outbox: {}, flushTimer: null, flushing: null, es: null, pendingRender: false, lastSyncTimeStr: '',
    finModalOpen: null
  };
  try { S.imported = JSON.parse(store.get('konvoi.trips') || '[]'); } catch (e) { S.imported = []; }
  try { S.state = JSON.parse(store.get('konvoi.state') || '{}'); } catch (e) { S.state = {}; }
  try { S.edits = JSON.parse(store.get('konvoi.edits') || '{}'); } catch (e) { S.edits = {}; }
  S.hideSample = store.get('konvoi.hideSample') === '1';
  var savedTrip = store.get('konvoi.trip'); if (savedTrip) S.tripId = savedTrip;
  if (initHash.tab && TABS.some(function (t) { return t[0] === initHash.tab; })) S.tab = initHash.tab;
  else { var st = store.get('konvoi.tab'); if (st && TABS.some(function (t) { return t[0] === st; })) S.tab = st; }
  ensureRoomInUrl(roomId);

  function ensureIds(d) {
    var fix = function (arr) {
      if (!Array.isArray(arr)) return;
      var none = arr.every(function (x) { return x.uid == null; }), mx = -1;
      arr.forEach(function (x) { if (x.uid != null && x.uid > mx) mx = x.uid; });
      arr.forEach(function (x, i) { if (x.uid == null) x.uid = none ? i : ++mx; });
    };
    fix(d.pack); fix(d.members); (d.days || []).forEach(function (y) { fix(y.rows); });
    return d;
  }
  function nextUid(arr) { return arr.reduce(function (m, x) { return Math.max(m, +x.uid); }, -1) + 1; }
  function byUid(arr, id) { return arr.filter(function (x) { return String(x.uid) === String(id); })[0]; }
  function findDay(d, id) { return d.days.filter(function (x) { return x.id === id; })[0]; }
  ensureIds(SAMPLE); S.imported.forEach(function (x) { ensureIds(x.data); });
  for (var ek in S.edits) ensureIds(S.edits[ek]);
  function trips() {
    var base = S.edits.dec2026 || SAMPLE;
    return (S.hideSample ? [] : [{ id: 'dec2026', name: base.name, data: base, builtin: true }]).concat(S.imported);
  }
  function trip() {
    var all = trips(), f = all.filter(function (t) { return t.id === S.tripId; })[0] || all[0];
    if (!f) return null;
    S.tripId = f.id; return f;
  }

  function memberNames(t) {
    var out = [], seen = {};
    (t.members || []).forEach(function (m) {
      var nm = String(m.name || '').trim();
      if (!nm) return;
      var k = nm.toLowerCase();
      if (!seen[k]) { seen[k] = true; out.push(nm); }
    });
    return out;
  }
  function getActiveMember(t) {
    var list = memberNames(t);
    if (S.who && list.some(function (n) { return n.toLowerCase() === S.who.toLowerCase(); })) {
      return list.filter(function (n) { return n.toLowerCase() === S.who.toLowerCase(); })[0];
    }
    return list.length ? '' : 'Shared';
  }
  function packMemberKey(uid, memberName) {
    var who = String(memberName || 'Shared').trim().toLowerCase() || 'shared';
    return key('pm', uid, encodeURIComponent(who));
  }
  function isPackChecked(uid, memberName) { return !!S.state[packMemberKey(uid, memberName)]; }
  function checkedByMembers(t, uid) { return memberNames(t).filter(function (nm) { return isPackChecked(uid, nm); }); }
  function packStats(t) {
    var names = memberNames(t);
    if (!names.length) {
      var done = 0; t.pack.forEach(function (p) { if (S.state[key('p', p.uid)] || isPackChecked(p.uid, 'Shared')) done++; });
      return { done: done, total: t.pack.length, label: done + ' of ' + t.pack.length + ' packed' };
    }
    var active = getActiveMember(t);
    if (!active) return { done: 0, total: t.pack.length, label: 'Pick your name to start ticking', noMe: true };
    var activeDone = 0; t.pack.forEach(function (p) { if (isPackChecked(p.uid, active)) activeDone++; });
    return { done: activeDone, total: t.pack.length, label: active + ': ' + activeDone + ' of ' + t.pack.length + ' packed' };
  }

  function mins(rows) {
    var out = [], prev = -1, add = 0;
    rows.forEach(function (r) {
      if (!r.t) { out.push(null); return; }
      var m = +r.t.slice(0, 2) * 60 + +r.t.slice(3, 5) + add;
      if (m < prev) { add += 1440; m += 1440; }
      prev = m; out.push(m);
    });
    return out;
  }
  function isoToday() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayDiff(iso) { var p = iso.split('-'); var a = new Date(+p[0], +p[1] - 1, +p[2]); var n = new Date(); n = new Date(n.getFullYear(), n.getMonth(), n.getDate()); return Math.round((a - n) / 864e5); }
  function fmtDate(iso) { if (!iso) return ''; var p = iso.split('-'); var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return +p[2] + ' ' + M[+p[1] - 1] + ' ' + p[0]; }
  function fmtDateTime(ts) {
    if (!ts) return 'Tarikh tidak direkod';
    var d = new Date(ts), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return d.getDate() + ' ' + M[d.getMonth()] + ' ' + d.getFullYear() + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">Open link ↗</a>'); }
  function fmtClock(ts) { var d = ts ? new Date(ts) : new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); }
  function getLimiter(t) {
    var r = t.members.filter(function (m) { return m.range > 0; }); if (!r.length) return null;
    var customUid = S.state[key('lim', 'uid')] != null ? S.state[key('lim', 'uid')] : t.limiterUid;
    if (customUid !== null && customUid !== '') { var found = r.filter(function (m) { return String(m.uid) === String(customUid); })[0]; if (found) return found; }
    return r.reduce(function (a, b) { return b.range < a.range ? b : a; });
  }
  function isFuelStop(r) { return /isi minyak|top-?up minyak|minyak penuh|refuel|fill ?up|fuel up/i.test(r.act); }
  function avColor(name) { var P = ['#b8420a', '#5d6268', '#8a6a2a', '#2f6f6a', '#7a2a2a', '#4a5a3a'], h = 0, n = String(name || ''); for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return P[h % P.length]; }
  function isMust(txt) { return /wajib|must|mandatory/i.test(txt || ''); }
  function key(kind, a, b) { return S.tripId + '_' + kind + '_' + a + (b == null ? '' : '_' + b); }
  function analyze(day, limit) {
    var cum = 0, out = [];
    day.rows.forEach(function (r, i) {
      var m = r.note.match(/(\d+(?:[.,]\d+)?)\s*km/i), km = m ? parseFloat(m[1].replace(',', '.')) : 0;
      cum += km; var fuel = isFuelStop(r);
      if (km || fuel) out.push({ i: i, act: r.act, t: r.t, km: km, cum: cum, fuel: fuel, ratio: limit ? cum / limit : 0 });
      if (fuel) cum = 0;
    });
    return out.filter(function (x) { return x.km > 0; });
  }
  function level(ratio) { return ratio >= 1 ? 'red' : ratio >= .75 ? 'amber' : ''; }
  function shortAct(a) { return a.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s+(?:di|at)\s+/i).slice(-1)[0].split(',')[0].trim(); }

  /* Firebase sync */
  var R = {}, seededKey = function () { return 'konvoi.seeded.' + roomId; }, outboxKey = function () { return 'konvoi.outbox.' + roomId; };
  function roomUrl() { return FIREBASE_URL + '/rooms/' + encodeURIComponent(roomId) + '.json'; }
  function fbKey(k) { return String(k).replace(/[%.$#\[\]\/\u0000-\u001f]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); }); }
  function unFbKey(k) { return String(k).replace(/%([0-9A-F]{2})/g, function (_m, h) { return String.fromCharCode(parseInt(h, 16)); }); }
  function setAt(root, path, val) {
    var parts = String(path).split('/').filter(Boolean); if (!parts.length) return;
    var o = root; for (var i = 0; i < parts.length - 1; i++) { if (o[parts[i]] == null || typeof o[parts[i]] !== 'object') o[parts[i]] = {}; o = o[parts[i]]; }
    var last = parts[parts.length - 1]; if (val === null || val === undefined) delete o[last]; else o[last] = val;
  }
  function joinPath(a, b) { return String(a).replace(/\/+$/, '') + '/' + String(b).replace(/^\/+/, ''); }
  function isEmptyObj(o) { return !o || typeof o !== 'object' || !Object.keys(o).length; }
  function loadOutbox() { try { S.outbox = JSON.parse(store.get(outboxKey()) || '{}') || {}; } catch (e) { S.outbox = {}; } }
  function saveOutbox() { store.set(outboxKey(), JSON.stringify(S.outbox)); }
  function pendingCount() { return Object.keys(S.outbox).length; }
  function addOp(map, p, v) {
    Object.keys(map).forEach(function (k) { if (k.indexOf(p + '/') === 0) delete map[k]; });
    var parts = p.split('/');
    for (var i = 1; i < parts.length; i++) {
      var anc = parts.slice(0, i).join('/');
      if (Object.prototype.hasOwnProperty.call(map, anc)) {
        var av = map[anc]; if (av === null || typeof av !== 'object') av = {};
        setAt(av, '/' + parts.slice(i).join('/'), v); map[anc] = av; return;
      }
    }
    map[p] = v;
  }
  function reapplyOutbox() { Object.keys(S.outbox).forEach(function (p) { setAt(R, '/' + p, S.outbox[p]); }); }
  function queueWrite(path, value) { if (value === undefined) value = null; addOp(S.outbox, path, value); setAt(R, '/' + path, value); saveOutbox(); scheduleFlush(false); renderHeader(); }
  function scheduleFlush(now) { clearTimeout(S.flushTimer); S.flushTimer = setTimeout(function () { flush(); }, now ? 0 : 200); }
  function flush() {
    if (S.flushing) return S.flushing;
    var keys = Object.keys(S.outbox); if (!keys.length) return Promise.resolve(true);
    var sent = {}; keys.forEach(function (k) { sent[k] = S.outbox[k]; });
    var rid = roomId;
    S.flushing = fetch(roomUrl() + '?print=silent', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent) }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (rid === roomId) { keys.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(S.outbox, k) && JSON.stringify(S.outbox[k]) === JSON.stringify(sent[k])) delete S.outbox[k]; }); saveOutbox(); }
      S.online = true; S.lastSyncTimeStr = fmtClock(); S.flushing = null; renderHeader();
      if (pendingCount()) scheduleFlush(false); return true;
    }).catch(function () { S.flushing = null; S.online = false; renderHeader(); clearTimeout(S.flushTimer); S.flushTimer = setTimeout(function () { flush(); }, 8000); return false; });
    return S.flushing;
  }
  function sectionsOf(d) {
    var o = {};
    o['meta'] = JSON.stringify({ name: d.name, fund: d.fund || 0, limiterUid: d.limiterUid == null ? null : d.limiterUid, notes: d.notes || [], packNotes: d.packNotes || [], dayIds: (d.days || []).map(function (x) { return x.id; }) });
    o['members'] = JSON.stringify(d.members || []); o['pack'] = JSON.stringify(d.pack || []); o['expenses'] = JSON.stringify(d.expenses || []); o['payments'] = JSON.stringify(d.payments || []);
    (d.days || []).forEach(function (y) { o['days/' + y.id] = JSON.stringify(y); });
    return o;
  }
  function tripFromNode(node) {
    try {
      if (!node || !node.meta) return null;
      var meta = JSON.parse(node.meta);
      var d = { name: meta.name || 'Trip', fund: +meta.fund || 0, limiterUid: meta.limiterUid == null ? null : meta.limiterUid, notes: meta.notes || [], packNotes: meta.packNotes || [], warnings: [],
        members: node.members ? JSON.parse(node.members) : [], pack: node.pack ? JSON.parse(node.pack) : [], expenses: node.expenses ? JSON.parse(node.expenses) : [], payments: node.payments ? JSON.parse(node.payments) : [], days: [] };
      var dn = node.days || {}, used = {};
      (meta.dayIds || []).forEach(function (id) { if (dn[id]) { try { d.days.push(JSON.parse(dn[id])); used[id] = 1; } catch (e) {} } });
      Object.keys(dn).forEach(function (id) { if (!used[id]) { try { d.days.push(JSON.parse(dn[id])); } catch (e) {} } });
      return ensureIds(d);
    } catch (e) { return null; }
  }
  function tripInRoom(id) { return !!(R.trips && R.trips[id] && R.trips[id].meta); }
  function writeTripSections(id, prev, next) {
    var a = tripInRoom(id) && prev ? sectionsOf(prev) : {}, b = sectionsOf(next);
    Object.keys(b).forEach(function (k) { if (a[k] !== b[k]) queueWrite('trips/' + id + '/' + k, b[k]); });
    Object.keys(a).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(b, k)) queueWrite('trips/' + id + '/' + k, null); });
  }
  function rebuildFromR() {
    var st = {}; Object.keys(R.state || {}).forEach(function (k) { st[unFbKey(k)] = R.state[k]; });
    S.state = st; S.edits = {}; var imp = [];
    Object.keys(R.trips || {}).sort().forEach(function (id) {
      var d = tripFromNode(R.trips[id]); if (!d) return;
      if (id === 'dec2026') S.edits.dec2026 = d; else imp.push({ id: id, name: d.name, data: d });
    });
    S.imported = imp; S.hideSample = !!(R.meta && R.meta.hideSample);
    store.set('konvoi.state', JSON.stringify(S.state)); store.set('konvoi.edits', JSON.stringify(S.edits)); store.set('konvoi.hideSample', S.hideSample ? '1' : '0'); saveTrips();
  }
  function seedFromLocal() {
    Object.keys(S.state).forEach(function (k) { queueWrite('state/' + fbKey(k), S.state[k]); });
    Object.keys(S.edits).forEach(function (id) { writeTripSections(id, null, S.edits[id]); });
    S.imported.forEach(function (x) { writeTripSections(x.id, null, x.data); });
    if (S.hideSample) queueWrite('meta/hideSample', true);
  }
  function onRemote() {
    S.online = true; S.lastSyncTimeStr = fmtClock(); reapplyOutbox();
    if (store.get(seenKey()) == null) markChatSeen();
    var sk = seededKey(); if (!store.get(sk)) { store.set(sk, '1'); if (isEmptyObj(R)) { seedFromLocal(); renderHeader(); return; } }
    rebuildFromR(); rerenderSoft();
  }
  function onStream(rid, ev, isPatch) {
    if (rid !== roomId) return;
    var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (!m || typeof m.path !== 'string') return;
    if (m.path === '/' && !isPatch) R = (m.data && typeof m.data === 'object') ? m.data : {};
    else if (isPatch) Object.keys(m.data || {}).forEach(function (k) { setAt(R, joinPath(m.path, k), m.data[k]); });
    else setAt(R, m.path, m.data);
    onRemote();
  }
  function closeStream() { if (S.es) { try { S.es.close(); } catch (e) {} S.es = null; } }
  function openStream() {
    closeStream(); if (!('EventSource' in window)) { renderHeader(); return; }
    var rid = roomId, es; try { es = new EventSource(roomUrl()); } catch (e) { renderHeader(); return; }
    S.es = es;
    es.addEventListener('open', function () { if (rid !== roomId) return; S.online = true; renderHeader(); flush(); });
    es.addEventListener('put', function (ev) { onStream(rid, ev, false); });
    es.addEventListener('patch', function (ev) { onStream(rid, ev, true); });
    es.addEventListener('cancel', function () { S.online = false; renderHeader(); });
    es.onerror = function () { S.online = false; renderHeader(); if (es.readyState === 2) setTimeout(function () { if (S.es === es) openStream(); }, 5000); };
  }
  function pullOnce() {
    var rid = roomId;
    return fetch(roomUrl(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (data) {
      if (rid !== roomId) return false; R = (data && typeof data === 'object') ? data : {}; onRemote(); return true;
    });
  }
  function connectLiveSync() { loadOutbox(); R = {}; openStream(); pullOnce().then(function () { return flush(); }).catch(function () { S.online = false; renderHeader(); }); }
  function forceSyncNow() {
    var btn = $('btnSyncNow'); if (btn) { btn.disabled = true; btn.classList.add('spin'); }
    var restore = function () { if (btn) { btn.disabled = false; btn.classList.remove('spin'); } };
    flush().then(function () { return pullOnce(); }).then(function () {
      restore(); renderHeader(); toast('Synced (' + S.lastSyncTimeStr + ')' + (pendingCount() ? ' · ' + pendingCount() + ' pending.' : '.'));
      if (!S.es || S.es.readyState === 2) openStream();
    }).catch(function () { restore(); S.online = false; renderHeader(); toast('Offline. Changes saved locally.'); });
  }
  function setState(k, v) {
    if (v === false || v === '' || v == null) delete S.state[k]; else S.state[k] = v;
    store.set('konvoi.state', JSON.stringify(S.state));
    queueWrite('state/' + fbKey(k), (v === false || v === '' || v == null) ? null : v);
  }
  function commit(rec, d) {
    var prevData = rec.data;
    if (rec.builtin) { S.edits[rec.id] = d; store.set('konvoi.edits', JSON.stringify(S.edits)); }
    else { var ref = S.imported.filter(function (x) { return x.id === rec.id; })[0]; if (ref) { ref.data = d; ref.name = d.name; } saveTrips(); }
    writeTripSections(rec.id, prevData, d);
  }
  function mutate(fn, redraw, undoMsg) {
    var rec = trip(), prev = JSON.stringify(rec.data), d = JSON.parse(prev);
    d.expenses = d.expenses || []; d.payments = d.payments || []; d.fund = +d.fund || 0;
    fn(d); commit(rec, d);
    if (redraw) render(); else renderHeader();
    if (S.finModalOpen && trip()) refreshFinModal();
    if (undoMsg) toast(undoMsg, function () { commit(trip(), JSON.parse(prev)); render(); });
  }
  function saveTrips() { store.set('konvoi.trips', JSON.stringify(S.imported)); }
  function rowTimeVal(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim()); if (!m) return null; var v = (+m[1]) * 60 + (+m[2]); if (+m[1] < 5) v += 1440; return v; }
  function sortDayRows(dy) {
    var withIdx = dy.rows.map(function (r, i) { return { r: r, i: i, v: rowTimeVal(r.t) }; });
    withIdx.sort(function (a, b) { if (a.v == null && b.v == null) return a.i - b.i; if (a.v == null) return 1; if (b.v == null) return -1; if (a.v !== b.v) return a.v - b.v; return a.i - b.i; });
    dy.rows = withIdx.map(function (x) { return x.r; });
  }
  function shareUrl() { return location.href.split('#')[0] + '#room=' + encodeURIComponent(roomId) + '&tab=' + encodeURIComponent(S.tab); }
  function copyShareLink() {
    ensureRoomInUrl(roomId); var url = shareUrl();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { toast('Room link copied!'); }).catch(function () { prompt('Copy room link:', url); });
    else prompt('Copy room link:', url);
  }

  function exportExcel(t) {
    if (!window.XLSX) { toast('Excel exporter failed to load.'); return; }
    var wb = XLSX.utils.book_new();
    t.days.forEach(function (d, idx) {
      var sheetName = (d.label + (d.sub ? ' ' + d.sub : '')).replace(/[\\/?*[\]]/g, '').slice(0, 31) || ('Day ' + (idx + 1));
      var aoa = [['Activity', d.title || d.label], ['Stay', d.stay || ''], ['Google Maps', d.gmap || ''], ['Waze', d.waze || ''], [], ['Time', 'Activity', 'Backup', 'Comment']];
      d.rows.forEach(function (r) { aoa.push([r.t || '', r.act || '', r.alt || '', r.note || '']); });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheetName);
    });
    var mAoa = [['Name', 'Vehicle', 'Passenger', 'Full Tank Range']];
    t.members.forEach(function (m) { mAoa.push([m.name || '', m.bike || '', m.pillion || '', m.fuel || (m.range ? m.range + 'KM Full tank' : '')]); });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mAoa), 'Members');
    var pAoa = [['Items', 'Carrier', 'Packed By', 'Comment']];
    t.pack.forEach(function (p) { var who = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who; pAoa.push([p.item || '', who || '', checkedByMembers(t, p.uid).join(', '), p.note || '']); });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pAoa), 'Packing');
    XLSX.writeFile(wb, (t.name || 'Tripcrew').replace(/[^a-zA-Z0-9 _-]/g, '').trim() + '.xlsx');
    toast('Downloaded Excel file.');
  }

  function renderHeader() {
    updateTitle();
    var t = trip() || { data: { days: [], members: [] } };
    var badge = $('syncBadge'), badgeTxt = $('syncBadgeTxt');
    if (badge && badgeTxt) {
      var pend = pendingCount();
      if (S.online) { badge.classList.remove('local'); badgeTxt.textContent = 'Live' + (S.lastSyncTimeStr ? ' · ' + S.lastSyncTimeStr : '') + (pend ? ' · ' + pend + ' pending' : ''); }
      else { badge.classList.add('local'); badgeTxt.textContent = 'Offline' + (pend ? ' · ' + pend + ' pending' : ''); }
    }
    $('subtitle').textContent = t.data.days.length ? t.data.members.length + ' riders, ' + t.data.days.length + '-day ride' + (t.data.days[0].date ? ', departs ' + fmtDate(t.data.days[0].date) : '') : 'Group trip planner';
    $('tripSel').innerHTML = trips().map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === S.tripId ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('');
    var IC = {
      ride: '<path d="M12 21s-6-5.500-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11z"/><circle cx="12" cy="10" r="2.200"/>',
      chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
      summary: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
      schedule: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
      members: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.500 2.700-6 6-6s6 2.500 6 6"/><circle cx="17" cy="9" r="2.500"/><path d="M17 14c2.500 0 4 2 4 5"/>',
      packing: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
      finance: '<path d="M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l12-3v3"/><circle cx="16.5" cy="13.5" r="1.2"/>'
    };
    $('bnav').innerHTML = TABS.map(function (x) { return '<button type="button" data-tab="' + x[0] + '"' + (x[0] === S.tab ? ' aria-current="page"' : '') + '><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC[x[0]] + '</svg>' + (x[0] === 'chat' ? chatBadge() : '') + '</span><span>' + x[1] + '</span></button>'; }).join('');
  }

  function inp(ed, id, f, val, ph, extra) { return '<input type="text" class="ed" data-ed="' + ed + '" data-id="' + esc(id) + '" data-f="' + f + '" value="' + esc(val) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '"' + (extra || '') + '>'; }
  function fld(label, html) { return '<label class="field"><span>' + label + '</span>' + html + '</label>'; }
  function dayPlace(t, d) {
    if (d.wloc) return d.wloc;
    var own = function (x) { var p = String(x.stay || '').split(','); return p.length > 1 ? p[p.length - 1].trim() : ''; };
    return own(d) || t.days.map(own).filter(Boolean)[0] || '';
  }

  /* weather */
  var WX = {}, WX_ICON = function (c) { return c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 82 ? '🌧️' : c >= 95 ? '⛈️' : '🌦️'; };
  function wxLoad(place) {
    if (!place || WX[place]) return; WX[place] = { st: 'loading' };
    var parts = place.split(',').map(function (x) { return x.trim(); }).filter(Boolean), tries = [place].concat(parts.slice().reverse());
    var geo = function (i) {
      if (i >= tries.length) return Promise.reject(new Error('nf'));
      return fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(tries[i])).then(function (r) { return r.json(); }).then(function (j) { return j && j.results && j.results[0] ? j.results[0] : geo(i + 1); });
    };
    geo(0).then(function (g) {
      return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + g.latitude + '&longitude=' + g.longitude + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&timezone=auto&forecast_days=16').then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.daily) throw new Error('nd'); WX[place] = { st: 'ok', daily: j.daily, lat: g.latitude, lng: g.longitude };
      });
    }).catch(function () { WX[place] = { st: 'err' }; }).then(function () { if (S.tab === 'summary') rerenderSoft(); });
  }
  function wxDay(place, date) {
    var w = WX[place]; if (!w || w.st !== 'ok' || !date) return null;
    var i = w.daily.time.indexOf(date); if (i < 0) return null;
    var g = function (k) { return w.daily[k][i]; };
    return { code: g('weather_code'), hi: Math.round(g('temperature_2m_max')), lo: Math.round(g('temperature_2m_min')), pop: g('precipitation_probability_max') || 0, mm: g('precipitation_sum') || 0, wind: Math.round(g('wind_speed_10m_max') || 0) };
  }
  function wxLinks(place) {
    var q = encodeURIComponent(place);
    return '<a class="wl" href="https://www.google.com/search?q=weather+' + q + '" target="_blank" rel="noopener">Google</a><a class="wl" href="https://www.met.gov.my/en/forecast/weather/" target="_blank" rel="noopener">MET</a>';
  }
  function guessPlace(act) { var m = String(act || '').replace(/\s*\([^)]*\)/g, ' ').match(/\s(?:di|at)\s(.+)$/i); return m ? m[1].trim() : ''; }
  function locBtns(loc, act, gmapOverride, wazeOverride) {
    loc = (loc || '').trim() || guessPlace(act); if (!loc && !gmapOverride && !wazeOverride) return '';
    var url = /^https?:\/\//i.test(loc), q = loc ? encodeURIComponent(loc) : '';
    var map = gmapOverride || (url && !/waze\.com/i.test(loc) ? loc : (loc ? 'https://www.google.com/maps/search/?api=1&query=' + q : ''));
    var waze = wazeOverride || (/waze\.com/i.test(loc) ? loc : ((url || !loc) ? '' : 'https://waze.com/ul?q=' + q + '&navigate=yes'));
    if (!map && !waze) return '';
    return '<div class="links shortcuts">' + (map ? '<a class="btn sm" href="' + esc(map) + '" target="_blank" rel="noopener">📍 Maps</a>' : '') + (waze ? '<a class="btn sm" href="' + esc(waze) + '" target="_blank" rel="noopener">Waze</a>' : '') + '</div>';
  }
  function rowLocFields(r, did) {
    return '<div class="full">' + fld('Location (place name)', inp('row', r.uid, 'loc', r.loc || '', 'cth: R&R Tapah', did)) + '</div>' +
      fld('Google Maps link', inp('row', r.uid, 'gmap', r.gmap || '', 'https://maps.app.goo.gl/...', did)) +
      fld('Waze link', inp('row', r.uid, 'waze', r.waze || '', 'https://waze.com/ul/...', did));
  }

  /* chat */
  function isAdmin() { return String(S.who || '').trim().toLowerCase() === 'epul'; }
  var AUD_RE = /^data:audio\/(webm|ogg|mp4|mpeg|wav)(;[a-z0-9=.,\-]+)*;base64,[A-Za-z0-9+\/=]+$/;
  var REACTS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'];
  var EMOJIS = ["😀", "😂", "🤣", "😊", "😍", "😎", "🤔", "😅", "😭", "👍", "🙏", "💪", "🔥", "❤️", "✅", "⚠️", "🆘", "🏍️", "⛽", "☕", "🍜", "🌧️", "☀️", "📍"];
  function chatList() {
    var c = (R && R.chat) || {};
    return Object.keys(c).sort().map(function (k) {
      var m = c[k]; if (!m || typeof m !== 'object' || (m.t == null && !m.img && !m.loc && !m.aud)) return null;
      return { id: k, n: String(m.n || ''), t: String(m.t == null ? '' : m.t), ts: +m.ts || 0, e: !!m.e, s: !!m.s, r: m.r && typeof m.r === 'object' ? m.r : null, x: m.x && typeof m.x === 'object' ? m.x : {}, loc: m.loc && typeof m.loc === 'object' ? m.loc : null, img: typeof m.img === 'string' ? m.img : '', aud: typeof m.aud === 'string' ? m.aud : '' };
    }).filter(Boolean);
  }
  function seenKey() { return 'konvoi.chatseen.' + roomId; }
  function markChatSeen() {
    var l = chatList(), last = l.length ? l[l.length - 1].ts : 0;
    store.set(seenKey(), String(Math.max(last, +store.get(seenKey()) || 0)));
    if (S.who && S.tab === 'chat' && !document.hidden && last > (S.seenSent || 0)) { S.seenSent = last; queueWrite('seen/' + fbKey(S.who), last); }
  }
  function chatUnread() {
    if (S.tab === 'chat' || !S.who || store.get(seenKey()) == null) return 0;
    var seen = +store.get(seenKey()) || 0, me = String(S.who || '').toLowerCase();
    return chatList().filter(function (m) { return !m.s && m.ts > seen && m.n.toLowerCase() !== me; }).length;
  }
  function chatBadge() { var n = chatUnread(); return n ? '<b class="nbadge">' + (n > 9 ? '9+' : n) + '</b>' : ''; }
  var BASE_TITLE = document.title;
  function updateTitle() { var n = chatUnread(); document.title = (n ? '(' + n + ') ' : '') + BASE_TITLE; }
  function chatDayLabel(ts) {
    var d = new Date(ts), iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (iso === isoToday()) return 'Today'; if (dayDiff(iso) === -1) return 'Yesterday'; return fmtDate(iso);
  }
  function previewOf(m) { return (m.t || (m.img ? '📷 Photo' : m.loc ? '📍 Location' : m.aud ? '🎙 Voice clip' : '')).slice(0, 60); }
  function memberRoleMap(t) {
    var map = {}; ((t && t.members) || []).forEach(function (m) { var nm = String(m.name || '').trim(); if (nm && m.role) map[nm.toLowerCase()] = m.role; }); return map;
  }
  function chatText(t) {
    var h = linkify(t), tr = trip(), me = String(S.who || '').toLowerCase(), hit = false;
    var names = tr ? memberNames(tr.data).slice().sort(function (a, b) { return b.length - a.length; }) : [];
    names.forEach(function (n) {
      var re = new RegExp('@' + esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      h = h.replace(re, function (x) { if (n.toLowerCase() === me) hit = true; return '<span class="mention">' + x + '</span>'; });
    });
    return { html: h, me: hit };
  }
  function chatMsgsHtml() {
    var list = chatList().slice(-200), me = String(S.who || '').toLowerCase(), meKey = S.who ? fbKey(S.who) : '';
    var trc = trip(), roleMap = memberRoleMap(trc && trc.data);
    if (!list.length) return '<div class="chat-empty"><div class="big">🏍️</div><b>No messages yet</b><span class="muted small">Start the convoy chat!</span></div>';
    var out = '', prevDay = '', prevN = '', lastMine = '';
    list.forEach(function (m) { if (!m.s && m.n.toLowerCase() === me) lastMine = m.id; });
    var seenMap = (R && R.seen && typeof R.seen === 'object') ? R.seen : {};
    list.forEach(function (m, i) {
      var day = m.ts ? chatDayLabel(m.ts) : '';
      if (day && day !== prevDay) { out += '<div class="dsep">' + esc(day) + '</div>'; prevDay = day; prevN = ''; }
      if (m.s) { out += '<div class="dsep sys">' + esc(m.t) + '</div>'; prevN = ''; return; }
      var mine = m.n.toLowerCase() === me, sel = S.chatSel === m.id, nx = list[i + 1];
      var last = !nx || nx.s || nx.n !== m.n, first = m.n !== prevN;
      var tm = m.ts ? fmtClock(m.ts).slice(0, 5) : '';
      var av = mine ? '' : (last ? '<i class="mav" style="background:' + avColor(m.n) + '">' + esc(m.n.charAt(0).toUpperCase()) + '</i>' : '<i class="mav sp"></i>');
      var ct = m.t ? chatText(m.t) : { html: '', me: false };
      var quote = m.r ? '<div class="mq"><b>' + esc(m.r.n || '') + '</b><span>' + esc(String(m.r.t || '').slice(0, 80)) + '</span></div>' : '';
      var img = m.img && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(m.img) ? '<img class="mimg" data-zoom="1" src="' + m.img + '" alt="Photo">' : '';
      var audOk = m.aud && AUD_RE.test(m.aud), audH = audOk ? '<div class="vlab">🎙 Voice clip</div><audio class="maud" controls preload="none" src="' + m.aud + '"></audio>' : '';
      var loc = m.loc && isFinite(m.loc.lat) && isFinite(m.loc.lng) ? '<a class="mloc" href="https://www.google.com/maps?q=' + (+m.loc.lat) + ',' + (+m.loc.lng) + '" target="_blank" rel="noopener">📍 Open location ↗</a>' : '';
      var rx = REACTS.map(function (em, ri) {
        var o = m.x['k' + ri], names = o && typeof o === 'object' ? Object.keys(o).filter(function (k) { return o[k]; }) : [];
        return names.length ? '<button type="button" class="rx' + (meKey && names.indexOf(meKey) >= 0 ? ' mine' : '') + '" data-react="' + esc(m.id) + '|' + ri + '">' + em + ' ' + names.length + '</button>' : '';
      }).join('');
      var ticks = '';
      if (mine && m.id === lastMine) {
        var sn = Object.keys(seenMap).filter(function (k) { return k !== meKey && +seenMap[k] >= m.ts; }).length;
        ticks = sn ? ' ✓✓ ' + sn : ' ✓';
      }
      var acts = sel ? '<div class="rxpick">' + REACTS.map(function (em, ri) { return '<button type="button" data-react="' + esc(m.id) + '|' + ri + '">' + em + '</button>'; }).join('') + '</div><div class="macts">' +
        '<button class="mdel" type="button" data-replymsg="' + esc(m.id) + '">Reply</button>' +
        (mine && m.t && !m.img && !m.loc ? '<button class="mdel" type="button" data-editmsg="' + esc(m.id) + '">Edit</button>' : '') +
        (isAdmin() ? '<button class="mdel" type="button" data-pin="' + esc(m.id) + '">Pin</button>' : '') +
        (mine || isAdmin() ? '<button class="mdel" type="button" data-delmsg="' + esc(m.id) + '">Delete</button>' : '') + '</div>' : '';
      out += '<div class="mrow ' + (mine ? 'me' : 'them') + (first ? '' : ' cont') + '">' + av +
        '<div class="msg ' + (mine ? 'me' : 'them') + (sel ? ' sel' : '') + '" data-msg="' + esc(m.id) + '">' +
        (!mine && first ? '<div class="mn" style="color:' + avColor(m.n) + '">' + esc(m.n) + (roleMap[m.n.toLowerCase()] ? ' (' + esc(roleMap[m.n.toLowerCase()]) + ')' : '') + '</div>' : '') +
        quote + img + audH + (ct.html ? '<div class="mt">' + ct.html + '</div>' : '') + loc +
        '<div class="mm">' + (m.e ? 'edited · ' : '') + esc(tm) + ticks + '</div>' + (rx ? '<div class="rxs">' + rx + '</div>' : '') + acts + '</div></div>';
      prevN = m.n;
    });
    return out;
  }
  function pinHtml() {
    var p = R && R.pin; if (!p || typeof p !== 'object' || !p.t) return '';
    return '<div class="pinbar"><span>📌 <b>' + esc(p.n || '') + ':</b> ' + esc(p.t) + '</span>' + (isAdmin() ? '<button type="button" class="linkbtn" data-unpin="1">✕</button>' : '') + '</div>';
  }
  function typingText() {
    var ty = (R && R.typing && typeof R.typing === 'object') ? R.typing : {}, me = String(S.who || '').toLowerCase(), now = Date.now();
    var who = Object.keys(ty).map(function (k) { return ty[k]; }).filter(function (o) { return o && o.n && String(o.n).toLowerCase() !== me && now - (+o.ts || 0) < 7000; }).map(function (o) { return o.n; });
    return who.length ? who.slice(0, 3).join(', ') + (who.length === 1 ? ' is typing…' : ' are typing…') : '';
  }
  function noteTyping() { if (!S.who) return; var now = Date.now(); if (now - (S.lastTyp || 0) < 3000) return; S.lastTyp = now; queueWrite('typing/' + fbKey(S.who), { n: S.who, ts: now }); }
  function clearTyping() { if (S.who && S.lastTyp) { S.lastTyp = 0; queueWrite('typing/' + fbKey(S.who), null); } }
  function viewChat(t) {
    var names = memberNames(t);
    if (!S.who) {
      return '<section class="panel"><h2>Chat</h2><div class="who-bar" style="display:grid"><span><b>Who are you?</b> <span class="muted small">Pick your name to join the trip chat.</span></span>' +
        (names.length ? '<div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="chat-name"><input class="ed" id="chatName" type="text" maxlength="24" placeholder="Your name"><button class="btn sm sign" type="button" data-chatname="1">Join</button></div></div></section>';
    }
    var bell = store.get('konvoi.notif') === '1' ? '🔔' : '🔕';
    return '<section class="panel chatp"><div class="chat-top"><div class="avs">' + names.slice(0, 5).map(function (n) { return '<i class="mav" style="background:' + avColor(n) + '">' + esc(n.charAt(0).toUpperCase()) + '</i>'; }).join('') + '</div>' +
      '<div style="min-width:0"><b class="ct">Convoy chat</b><div class="muted small">' + names.length + ' riders · <b>' + esc(S.who) + '</b> · <button class="linkbtn" type="button" data-switchme="1">switch</button>' + (isAdmin() ? ' · <button class="linkbtn" type="button" data-clearchat="1">clear</button>' : '') + '</div></div>' +
      '<button class="bellbtn" type="button" data-radio="1" title="Voice clip">🎙️</button><button class="bellbtn" type="button" data-chatbell="1" title="Alerts">' + bell + '</button></div>' +
      '<div id="chatPin">' + pinHtml() + '</div>' +
      '<div class="chat-log" id="chatLog">' + chatMsgsHtml() + '</div><div class="typing" id="chatTyping">' + esc(typingText()) + '</div>' +
      '<div class="emo" id="emoPanel" hidden>' + names.map(function (n) { return '<button type="button" class="mchip" data-emoji="@' + esc(n) + ' ">@' + esc(n) + '</button>'; }).join('') + EMOJIS.map(function (x) { return '<button type="button" data-emoji="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
      '<div class="editbar" id="chatEditBar"' + (S.chatEdit ? '' : ' hidden') + '><span>✎ Editing message</span><button type="button" class="linkbtn" data-editcancel="1">Cancel</button></div>' +
      '<div class="editbar" id="chatReplyBar" hidden></div>' +
      '<form class="chat-form" id="chatForm" autocomplete="off">' +
      '<button class="composer-icon" type="button" data-chatimg="1" aria-label="Photo">🖼️</button>' +
      '<button class="composer-icon" type="button" data-chatloc="1" aria-label="Location">📍</button>' +
      '<button class="composer-icon" type="button" data-emojitoggle="1" aria-label="Emoji">😊</button>' +
      '<textarea id="chatIn" rows="1" maxlength="1000" placeholder="Message convoy…"></textarea>' +
      '<button class="chat-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24"><path d="M3 11.5L21 4l-7.5 17-2.5-7z"/><path d="M11 14l4-4"/></svg></button></form>' +
      '<input type="file" id="chatImgIn" accept="image/*" hidden></section>';
  }
  function updateBars() {
    var eb = $('chatEditBar'); if (eb) eb.hidden = !S.chatEdit;
    var rb = $('chatReplyBar');
    if (rb) {
      var r = S.chatReply && chatList().filter(function (m) { return m.id === S.chatReply; })[0];
      if (r) { rb.innerHTML = '<span>↩ <b>' + esc(r.n) + '</b>: ' + esc(previewOf(r)) + '</span><button class="linkbtn" type="button" data-replycancel="1">Cancel</button>'; rb.hidden = false; }
      else { S.chatReply = ''; rb.hidden = true; }
    }
  }
  function fitChat() {
    var pn = document.querySelector('.chatp'); if (!pn) return;
    var bar = document.querySelector('.bar'), nav = $('bnav');
    var vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    var h = vh - bar.getBoundingClientRect().bottom - (nav ? nav.offsetHeight : 64) - 14;
    pn.style.height = Math.max(300, h) + 'px';
  }
  function cancelEdit() { S.chatEdit = ''; var ta = $('chatIn'); if (ta) { ta.value = ''; ta.style.height = ''; } var bar = $('chatEditBar'); if (bar) bar.hidden = true; }
  function afterChatRender() { fitChat(); updateBars(); var l = $('chatLog'); if (l) l.scrollTop = l.scrollHeight; markChatSeen(); renderHeader(); }
  function updateChat(force) {
    var l = $('chatLog'); if (!l) return;
    var near = l.scrollHeight - l.scrollTop - l.clientHeight < 90;
    l.innerHTML = chatMsgsHtml(); var pe = $('chatPin'); if (pe) pe.innerHTML = pinHtml(); var te = $('chatTyping'); if (te) te.textContent = typingText();
    updateBars(); if (S.radioOpen) paintRadioList();
    if (near || force) l.scrollTop = l.scrollHeight;
    markChatSeen(); renderHeader();
  }
  function touchPresence() { if (!S.who) return; var now = Date.now(); if (now - (S.lastPresTouch || 0) < 45000) return; S.lastPresTouch = now; queueWrite('presence/' + fbKey(S.who), now); }
  function lastSeenText(name) {
    var p = R && R.presence, ts = p && typeof p === 'object' ? +p[fbKey(name)] : 0; if (!ts) return '';
    if (String(name).toLowerCase() === String(S.who || '').toLowerCase()) return 'You · active now';
    var m = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (m < 2) return 'Active just now'; if (m < 60) return 'Active ' + m + ' min ago';
    var h = Math.round(m / 60); return h < 24 ? 'Active ' + h + ' h ago' : 'Active ' + Math.round(h / 24) + ' d ago';
  }
  function sendChat(text, extra) {
    touchPresence(); var ts = Date.now(), id = ('0000000000000' + ts).slice(-13) + '-' + Math.random().toString(36).slice(2, 6);
    var o = { n: S.who, t: String(text || '').slice(0, 1000), ts: ts };
    if (S.chatReply) { var rm = chatList().filter(function (m) { return m.id === S.chatReply; })[0]; if (rm) o.r = { id: rm.id, n: rm.n, t: previewOf(rm).slice(0, 80) }; S.chatReply = ''; }
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    queueWrite('chat/' + id, o); clearTyping(); S.chatSel = ''; updateChat(true);
  }
  function sendSys(text) { var ts = Date.now(), id = ('0000000000000' + ts).slice(-13) + '-' + Math.random().toString(36).slice(2, 6); queueWrite('chat/' + id, { n: '', t: String(text).slice(0, 200), ts: ts, s: 1 }); }
  function sendLocMsg() {
    if (!navigator.geolocation) { toast('Location not supported.'); return; }
    toast('Getting your location…');
    navigator.geolocation.getCurrentPosition(function (p) { sendChat('📍 My location', { loc: { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) } }); }, function () { toast('Could not get location.'); }, { enableHighAccuracy: true, timeout: 12000 });
  }
  function compressImg(file, cb) {
    var fr = new FileReader();
    fr.onload = function () {
      var im = new Image();
      im.onload = function () {
        var sc = Math.min(1, 720 / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * sc)), h = Math.max(1, Math.round(im.height * sc));
        var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
        var q = 0.6, d = c.toDataURL('image/jpeg', q);
        while (d.length > 140000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
        cb(d.length > 260000 ? null : d);
      };
      im.onerror = function () { cb(null); }; im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  /* push-to-talk voice clip inside chat */
  var rec = null, recTimer = null, recChunks = [];
  function radioStatus(t, cls) { var el = $('radioSt'); if (el) { el.textContent = t; el.className = 'rstat ' + (cls || ''); } var b = $('pttBtn'); if (b) b.classList.toggle('rec', cls === 'rec'); }
  function paintRadioList() {
    var l = $('radioList'); if (!l) return;
    var clips = chatList().filter(function (m) { return m.aud && AUD_RE.test(m.aud); }).slice(-8).reverse();
    l.innerHTML = clips.length ? clips.map(function (m) { return '<div class="rclip"><span class="grow"><b>' + esc(m.n) + '</b> <span class="muted small">' + esc(fmtClock(m.ts).slice(0, 5)) + '</span></span><audio controls preload="none" src="' + m.aud + '"></audio></div>'; }).join('') : '<p class="empty">Belum ada klip.</p>';
  }
  function openRadio() {
    if (!S.who) { toast('Pick your name first.'); return; } S.radioOpen = true;
    var o = $('radio'); o.hidden = false;
    o.innerHTML = '<div class="rcard"><div class="rhead"><b>🎙️ Voice Clips</b><button class="linkbtn" type="button" data-radioclose="1">✕</button></div>' +
      '<div class="rstage"><button type="button" class="ptt" id="pttBtn" data-ptt="1">🎙<span>Tahan cakap</span></button></div>' +
      '<div class="rstat" id="radioSt">Sedia</div><div id="radioList"></div></div>';
    paintRadioList();
  }
  function pttStart() {
    if (!S.who || rec || S.pttDown || !navigator.mediaDevices || !window.MediaRecorder) return;
    S.pttDown = true; radioStatus('Menunggu mikrofon…');
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (!S.pttDown) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      rec = new MediaRecorder(stream, { audioBitsPerSecond: 16000 }); recChunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(recChunks, { type: rec.mimeType || 'audio/webm' }); rec = null; clearTimeout(recTimer);
        if (blob.size < 2000) { radioStatus('Terlalu pendek.'); return; }
        var fr = new FileReader(); fr.onload = function () { if (fr.result.length < 220000) sendChat('', { aud: fr.result }); radioStatus('Dihantar ✓'); };
        fr.readAsDataURL(blob);
      };
      rec.start(); radioStatus('● Merakam…', 'rec'); recTimer = setTimeout(pttStop, 15000);
    }).catch(function () { S.pttDown = false; radioStatus('Mikrofon disekat'); });
  }
  function pttStop() { S.pttDown = false; if (rec && rec.state !== 'inactive') rec.stop(); }
  document.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('[data-ptt]')) { e.preventDefault(); pttStart(); } });
  document.addEventListener('pointerup', function () { if (S.pttDown) pttStop(); });

  function chatWatch() {
    if (!S.who || store.get(seenKey()) == null) return;
    var l = chatList(), last = l.length ? l[l.length - 1].ts : 0;
    if (S.notifTs == null) S.notifTs = Math.max(+store.get(seenKey()) || 0, 0);
    var me = String(S.who).toLowerCase(), fresh = l.filter(function (m) { return m.ts > S.notifTs && !m.s && m.n.toLowerCase() !== me; });
    S.notifTs = Math.max(S.notifTs, last);
    if (!fresh.length || (S.tab === 'chat' && !document.hidden)) return;
    var m = fresh[fresh.length - 1]; toast('💬 ' + m.n + ': ' + previewOf(m));
  }

  /* Ride map (Leaflet) */
  var bbMap = null, bbMarkers = {}, bbFitDone = false;
  function bbPinIcon(o, fresh) { return window.L.divIcon({ className: '', html: '<div class="bbpin' + (fresh ? '' : ' stale') + '" style="background:' + avColor(o.n) + '">🏍️</div>', iconSize: [30, 30], iconAnchor: [15, 15] }); }
  function bbCurrentLocs() { return (R.loc && typeof R.loc === 'object') ? Object.keys(R.loc).map(function (k) { return R.loc[k]; }).filter(function (o) { return o && o.lat != null; }) : []; }
  function bbFitNow() { if (!bbMap) return; var pts = bbCurrentLocs().map(function (o) { return [o.lat, o.lng]; }); if (!pts.length) return; bbFitDone = true; if (pts.length === 1) bbMap.setView(pts[0], 14); else bbMap.fitBounds(pts, { padding: [30, 30] }); }
  function timeAgo(ts) { var m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ago'; }
  function refreshBbMarkers() {
    if (!bbMap || !window.L) return;
    var locs = bbCurrentLocs(), seen = {}, pts = [];
    locs.forEach(function (o) {
      var fresh = Date.now() - (o.ts || 0) < 5 * 60000; seen[o.n] = 1; var ll = [o.lat, o.lng]; pts.push(ll);
      if (bbMarkers[o.n]) bbMarkers[o.n].setLatLng(ll).setIcon(bbPinIcon(o, fresh));
      else bbMarkers[o.n] = window.L.marker(ll, { icon: bbPinIcon(o, fresh) }).addTo(bbMap);
      bbMarkers[o.n].setPopupContent('<b>' + esc(o.n) + '</b><br>' + (fresh ? 'Live' : 'Stale') + ' · ' + esc(timeAgo(o.ts || 0)));
    });
    Object.keys(bbMarkers).forEach(function (n) { if (!seen[n]) { bbMap.removeLayer(bbMarkers[n]); delete bbMarkers[n]; } });
    var st = $('rideMapStatus'); if (st) st.textContent = pts.length ? '' : 'Tekan "Share my location" untuk paparkan pin anda pada peta.';
    var ltb = $('liveTrackBtn'); if (ltb) { ltb.textContent = '📡 Live Track: ' + (S.liveTrack ? 'ON' : 'OFF'); ltb.className = 'btn sm' + (S.liveTrack ? ' on' : ''); }
    if (S.liveTrack && pts.length) bbFitNow(); else if (!bbFitDone && pts.length) bbFitNow();
  }
  function initRideMap() {
    if (bbMap || !window.L) return; var cv = $('rideCanvas'); if (!cv) return;
    bbMap = window.L.map('rideCanvas', { zoomControl: true });
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(bbMap);
    bbMap.setView([3.139, 101.6869], 11); refreshBbMarkers();
    setTimeout(function () { if (bbMap) bbMap.invalidateSize(); }, 80);
  }
  function mountRideMap() {
    var host = $('rideMapHost'), slot = $('rideMapSlot'); if (!host || !slot) return;
    if (host.parentNode !== slot) slot.appendChild(host); host.hidden = false;
    initRideMap(); refreshBbMarkers(); setTimeout(function () { if (bbMap) bbMap.invalidateSize(); }, 80);
  }
  function parkRideMap() { var host = $('rideMapHost'); if (host && host.parentNode && host.parentNode !== document.body) { document.body.appendChild(host); host.hidden = true; } }
  function startShare() {
    if (!S.who) { toast('Pick your name first.'); return; } touchPresence();
    if (!navigator.geolocation) { toast('Location not supported.'); return; }
    S.lastLocSend = 0; sendSys('📍 ' + S.who + ' started sharing live location');
    S.watchId = navigator.geolocation.watchPosition(function (p) {
      var now = Date.now(); if (now - S.lastLocSend < 15000) return; S.lastLocSend = now;
      queueWrite('loc/' + fbKey(S.who), { n: S.who, lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), ts: now });
      if (S.tab === 'ride') rerenderSoft();
    }, function () { stopShare(true); render(); toast('Location permission denied.'); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    render();
  }
  function stopShare(silent) { if (S.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(S.watchId); S.watchId = null; if (S.who) queueWrite('loc/' + fbKey(S.who), null); if (!silent) render(); }
  function sendSOS() {
    if (!S.who) { toast('Pick your name first.'); return; }
    if (!confirm('Send an SOS with your location to the group chat?')) return;
    var go = function (link) { sendChat('🆘 SOS from ' + S.who + ' — need help.' + (link ? ' ' + link : '')); toast('SOS sent to chat.'); };
    if (!navigator.geolocation) { go(''); return; }
    navigator.geolocation.getCurrentPosition(function (p) { go('https://www.google.com/maps?q=' + p.coords.latitude.toFixed(5) + ',' + p.coords.longitude.toFixed(5)); }, function () { go(''); }, { timeout: 10000 });
  }
  function viewRide(t) {
    var names = memberNames(t), me = S.who, sharing = S.watchId != null;
    var picker = names.length ? '<div class="who-bar" style="display:grid"><span><b>Who are you?</b></span><div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div></div>' : '';
    var live = '<section class="panel"><h2>📍 Live Map & Cari Berdekatan</h2>' +
      (me ? '<div class="links" style="margin-bottom:8px"><button class="btn sign" type="button" ' + (sharing ? 'data-locstop="1">Stop sharing' : 'data-locstart="1">Share my location') + '</button><span class="muted small" style="align-self:center">as <b>' + esc(me) + '</b></span></div>' : picker) +
      '<p class="muted small" style="margin:0 0 8px">Tekan butang kategori di atas peta untuk cadangan lokasi berhampiran anda (Google Maps).</p>' +
      '<div id="rideMapSlot"></div></section>';
    var safety = '<section class="panel"><div class="ridehero"><button class="btn sosbtn" type="button" data-sos="1">🆘 Trigger SOS Alert</button></div>' +
      '<div class="links" style="margin-top:8px"><a class="btn sm" href="tel:999">Call 999</a><a class="btn sm" href="tel:112">Call 112</a></div></section>';
    return live + safety;
  }

  /* Summary, Schedule, Members, Packing */
  function heroAct(a) { a = String(a || ''); var i = a.search(/[(,]/); return i < 0 ? { main: a.trim(), sub: '' } : { main: a.slice(0, i).trim(), sub: a.slice(i).replace(/^[,\s(]+/, '').replace(/\)\s*$/, '').trim() }; }
  function nextBlock(label, t, act, nx) {
    var h = heroAct(act);
    return '<div class="next"><span class="hk">' + esc(label) + '</span><div class="ht num">' + esc(t || '—') + '</div><div class="hm">' + esc(h.main) + '</div>' +
      (h.sub ? '<div class="hs">📍 ' + esc(h.sub) + '</div>' : '') + (nx ? '<div class="hthen"><span class="hpill num">' + esc(nx.t || '—') + '</span><span class="hthen-t"><small>Then</small><span>' + esc(heroAct(nx.act).main) + '</span></span></div>' : '') + '</div>';
  }
  function liveInfo(t) {
    var days = t.days.filter(function (d) { return d.date; }); if (!days.length) return { mode: 'none' };
    var today = isoToday(), d = days.filter(function (x) { return x.date === today; })[0];
    if (d) { var m = mins(d.rows), n = new Date(), nowM = n.getHours() * 60 + n.getMinutes(), cur = 0; m.forEach(function (v, i) { if (v != null && v <= nowM) cur = i; }); return { mode: 'live', day: d, cur: cur }; }
    var diff = dayDiff(days[0].date); if (diff > 0) return { mode: 'before', n: diff };
    return dayDiff(days[days.length - 1].date) < 0 ? { mode: 'after' } : { mode: 'none' };
  }
  function nextPending(t) {
    var all = []; t.days.forEach(function (d) { d.rows.forEach(function (r) { all.push({ d: d, r: r }); }); });
    for (var i = 0; i < all.length; i++) if (!S.state[key('d', all[i].d.id, all[i].r.uid)]) return { day: all[i].d, row: all[i].r, next: all[i + 1] || null, first: i === 0 };
    return null;
  }
  function viewRingkasan(t) {
    var days = t.days, nowInfo = liveInfo(t), ps = packStats(t), lim = getLimiter(t), hero;
    if (!days.length) hero = '<div><div class="count">0</div><div class="count-label">days</div></div><div class="next"><div class="hm">Blank trip</div></div>';
    else if (nowInfo.mode === 'before') {
      var pend = nextPending(t);
      hero = '<div><div class="count">' + nowInfo.n + '</div><div class="count-label">days to go</div></div>' + (pend ? nextBlock((pend.first ? 'Departs ' : 'Next · ') + fmtDate(pend.day.date), pend.row.t, pend.row.act, pend.next && pend.next.r) : '<div class="next"><div class="hm">All activities done</div></div>');
    } else if (nowInfo.mode === 'live') {
      var r = nowInfo.day.rows[nowInfo.cur];
      hero = '<div><div class="count">' + esc(nowInfo.day.label.replace('Day ', 'D')) + '</div><div class="count-label">' + fmtDate(nowInfo.day.date) + '</div></div>' + (r ? nextBlock('Now · ' + nowInfo.day.label, r.t, r.act, nowInfo.day.rows[nowInfo.cur + 1]) : '<div class="next"><div class="hm">' + esc(nowInfo.day.label) + '</div></div>');
    } else {
      hero = '<div><div class="count">' + days.length + '</div><div class="count-label">days</div></div><div class="next"><div class="hm">' + esc(t.name) + '</div></div>';
    }

    var fuelStops = 0; days.forEach(function (d) { d.rows.forEach(function (r) { if (isFuelStop(r)) fuelStops++; }); });
    var stats = '<div class="stats"><div class="stat"><b>' + days.length + '</b><span>Days</span></div><div class="stat"><b>' + t.members.length + '</b><span>Members</span></div><div class="stat"><b>' + fuelStops + '</b><span>Fuel stops</span></div><div class="stat"><b>' + ps.done + '/' + ps.total + '</b><span>Packed</span></div></div>';

    // 1. Weather cards (Open-Meteo)
    var wxCards = days.map(function (d) {
      var pl = dayPlace(t, d); if (!pl || !d.date) return '';
      wxLoad(pl);
      var wd = wxDay(pl, d.date);
      if (!wd) return '<div class="wxc"><div class="wx-h"><span>' + esc(d.label) + '</span><span class="muted small">' + esc(pl) + '</span></div><div class="muted small">Memuatkan cuaca...</div><div class="wx-links">' + wxLinks(pl) + '</div></div>';
      var cls = wd.code >= 95 ? 'wx-storm' : (wd.pop >= 40 || wd.code >= 51) ? 'wx-rain' : 'wx-sun';
      return '<div class="wxc ' + cls + '"><div class="wx-h"><span>' + esc(d.label) + '</span><span class="muted small">' + fmtDate(d.date) + '</span></div>' +
        '<div class="wx-main"><span class="wx-ic">' + WX_ICON(wd.code) + '</span><div class="wx-t"><b>' + wd.hi + '° / ' + wd.lo + '°</b><span class="muted small">' + esc(pl) + '</span></div></div>' +
        '<div class="small">💧 Hujan ' + wd.pop + '% · 💨 ' + wd.wind + ' km/j</div>' +
        '<div class="wx-rb"><i style="width:' + Math.min(100, wd.pop) + '%"></i></div>' +
        '<div class="wx-links">' + wxLinks(pl) + '</div></div>';
    }).filter(Boolean).join('');
    var wxPanel = wxCards ? '<section class="panel"><h2>🌤️ Weather Forecast</h2><div class="wxrow">' + wxCards + '</div></section>' : '';

    // 2. Crew / Live Presence + Chat Peek
    var names = memberNames(t), pres = (R && R.presence) || {};
    var crewHtml = names.map(function (nm) {
      var ts = +pres[fbKey(nm)] || 0, active = ts && (Date.now() - ts < 5 * 60000);
      return '<div class="cm" data-tab="members"><i class="mav" style="background:' + avColor(nm) + '">' + esc(nm.charAt(0).toUpperCase()) + (active ? '<span class="ldot"></span>' : '') + '</i><span>' + esc(nm) + '</span></div>';
    }).join('');
    var cList = chatList(), lastMsg = cList.length ? cList[cList.length - 1] : null;
    var chatPeek = '<div class="chat-peek" data-tab="chat"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
      (lastMsg ? '💬 <b>' + esc(lastMsg.n || 'Sistem') + ':</b> ' + esc(previewOf(lastMsg)) : '💬 Belum ada mesej convoy. Tekan untuk sembang.') + '</span><span class="muted small">Buka ↗</span></div>';
    var crewPanel = '<section class="panel"><h2>🏍️ Convoy Crew</h2><div class="crew">' + (crewHtml || '<span class="muted small">Tiada ahli lagi.</span>') + '</div>' + chatPeek + '</section>';

    // 3. Finance Quick Snapshot
    var f = finData(t);
    var finPanel = '<section class="panel"><h2>💰 Fund Snapshot</h2>' +
      '<div class="rd-grid" style="margin-top:0"><div><b>' + fmtRM(f.cash) + '</b><span>Cash on hand</span></div><div><b>' + fmtRM(f.collected) + '</b><span>Collected</span></div><div><b>' + f.lunasN + '/' + f.names.length + '</b><span>Settled</span></div></div>' +
      '<div class="links" style="margin-top:12px"><button class="btn sm sign" type="button" data-tab="finance">Buka Finance ↗</button>' + (lim ? '<span class="pill amber" style="align-self:center">⛽ Fuel Ref: ' + esc(lim.name) + ' (' + lim.range + ' km)</span>' : '') + '</div></section>';

    // 4. Stay & Trip Notes
    var stayHtml = days.map(function (d) {
      if (!d.stay) return ''; var link = d.gmap || d.waze || '';
      var pill = '<span class="pill">📍 ' + esc(d.label) + '</span><span class="grow">' + esc(d.stay) + '</span>' + (link ? '<span class="muted small">Open ↗</span>' : '');
      return link ? '<li class="rowlink"><a class="rowlink-a" href="' + esc(link) + '" target="_blank" rel="noopener">' + pill + '</a></li>' : '<li>' + pill + '</li>';
    }).join('');
    var notes = t.notes.concat(t.packNotes);
    var noteRows = notes.map(function (n, i) { return '<li><span class="grow">' + linkify(n) + '</span><button class="pen" type="button" data-edopen="note:' + i + '">✎</button></li>'; }).join('');

    return '<section class="hero">' + hero + '</section>' + stats + wxPanel + crewPanel + finPanel +
      '<div class="grid2"><section class="panel"><h2>🏨 Stay</h2><ul class="list">' + (stayHtml || '<li class="muted">No stay details yet.</li>') + '</ul></section>' +
      '<section class="panel"><h2>📝 Trip Notes</h2>' + (noteRows ? '<ul class="list">' + noteRows + '</ul>' : '<p class="empty">No notes yet.</p>') + '<div class="addbar"><button class="btn sm sign" type="button" data-add="note">+ Add note</button></div></section></div>';
  }
  function viewJadual(t) {
    if (!t.days.length) return '<section class="panel"><h2>Schedule</h2><p class="empty">No days yet.</p><button class="btn sign" data-add="day">+ Add Day 1</button></section>';
    var live = liveInfo(t);
    if (!S.day || !t.days.some(function (d) { return d.id === S.day; })) S.day = (live.mode === 'live' ? live.day.id : t.days[0].id);
    var d = t.days.filter(function (x) { return x.id === S.day; })[0];
    var chips = '<div class="daytabs">' + t.days.map(function (x) { return '<button class="chip" data-day="' + x.id + '" aria-pressed="' + (x.id === S.day) + '">' + esc(x.label) + (x.sub ? ' · ' + esc(x.sub) : '') + '</button>'; }).join('') + '<button class="chip" data-add="day">+ Day</button></div>';
    var done = 0; d.rows.forEach(function (r) { if (S.state[key('d', d.id, r.uid)]) done++; });
    var links = (d.gmap ? '<a class="btn sm" href="' + esc(d.gmap) + '" target="_blank" rel="noopener">Google Maps ↗</a>' : '') + (d.waze ? '<a class="btn sm" href="' + esc(d.waze) + '" target="_blank" rel="noopener">Waze ↗</a>' : '');
    var editingRow = d.rows.filter(function (r) { return S.editKeys['row:' + r.uid]; })[0];
    var rows = d.rows.map(function (r) {
      var ck = !!S.state[key('d', d.id, r.uid)];
      return '<li class="' + (ck ? 'done ' : '') + (isFuelStop(r) ? 'fuel' : '') + '"><div class="time num">' + esc(r.t || '—') + '</div>' +
        '<input class="tick" type="checkbox" data-done="' + d.id + '_' + r.uid + '" ' + (ck ? 'checked' : '') + '>' +
        '<div><div class="act">' + esc(r.act) + ' <button class="pen" type="button" data-edopen="row:' + r.uid + '">✎</button></div>' +
        (r.note ? '<div class="note">' + linkify(r.note) + '</div>' : '') + locBtns(r.loc, r.act, r.gmap, r.waze) + '</div></li>';
    }).join('');
    var modal = editingRow ? '<div class="radio editmodal"><div class="rcard"><div class="rhead"><b>✎ Edit Checkpoint</b><button class="linkbtn" type="button" data-edclose="row:' + editingRow.uid + '">✕</button></div><div class="fgrid" style="margin-top:12px">' +
      fld('Time', '<input type="time" class="ed" data-ed="row" data-id="' + editingRow.uid + '" data-did="' + d.id + '" data-f="t" value="' + esc(editingRow.t) + '">') +
      '<div class="full">' + fld('Activity', inp('row', editingRow.uid, 'act', editingRow.act, 'Activity', ' data-did="' + d.id + '"')) + '</div>' +
      rowLocFields(editingRow, ' data-did="' + d.id + '"') +
      '<div class="full">' + fld('Comment', '<textarea class="ed" data-ed="row" data-id="' + editingRow.uid + '" data-did="' + d.id + '" data-f="note">' + esc(editingRow.note) + '</textarea>') + '</div></div>' +
      '<div class="rowact" style="margin-top:12px"><button class="btn sm danger" type="button" data-rm="row" data-id="' + editingRow.uid + '" data-did="' + d.id + '">Delete</button><button class="btn sign" type="button" data-edclose="row:' + editingRow.uid + '" style="flex:1">Done</button></div></div></div>' : '';
    return '<section class="panel"><div class="dayhead"><div><h2>' + esc(d.title || d.label) + '</h2><div class="muted small">' + esc(d.stay) + '</div></div><div class="links">' + links + '</div></div>' +
      chips + '<div style="margin:12px 0 4px" class="small muted">' + done + ' / ' + d.rows.length + ' done</div><div class="meter"><i style="width:' + (d.rows.length ? done / d.rows.length * 100 : 0) + '%"></i></div>' +
      (rows ? '<ul class="tl">' + rows + '</ul>' : '<p class="empty">No activities yet.</p>') +
      '<div class="addbar"><button class="btn sm sign" type="button" data-add="row" data-did="' + d.id + '">+ Add activity</button></div></section>' + modal;
  }

  var MEM_ROLES = ['', 'Road Captain', 'Sweeper', 'Navigator', 'Medic'];
  function roleSelectHtml(m) {
    return '<select class="ed" data-ed="mem" data-id="' + m.uid + '" data-f="role">' + MEM_ROLES.map(function (r) {
      return '<option value="' + esc(r) + '"' + (String(m.role || '') === r ? ' selected' : '') + '>' + (r || 'Rider (default)') + '</option>';
    }).join('') + '</select>';
  }
  function memEditorFields(m) {
    return '<div class="fgrid">' + fld('Name', inp('mem', m.uid, 'name', m.name, 'Name')) + fld('Role / Duty', roleSelectHtml(m)) +
      fld('Vehicle / Bike', inp('mem', m.uid, 'bike', m.bike, 'Vehicle / Bike')) + fld('Passenger / Pillion', inp('mem', m.uid, 'pillion', m.pillion, 'Passenger')) +
      fld('Full tank range (km)', '<input type="number" min="0" class="ed" data-ed="mem" data-id="' + m.uid + '" data-f="range" value="' + (m.range || '') + '">') +
      fld('Tank size (litre)', '<input type="number" min="0" step="0.1" class="ed" data-ed="mem" data-id="' + m.uid + '" data-f="tank" value="' + (m.tank || '') + '">') +
      '<div class="full">' + fld('Fuel note', inp('mem', m.uid, 'fuel', m.fuel, 'e.g. Full tank 260km')) + '</div></div>' +
      '<div class="rowact" style="margin-top:14px"><button class="btn sm danger" type="button" data-rm="mem" data-id="' + m.uid + '">Delete</button>' +
      '<button class="btn sign" type="button" data-edclose="mem:' + m.uid + '" style="flex:1">Simpan & Tutup</button></div>';
  }
  function limiterSelectorHtml(t, lim) {
    var ranged = t.members.filter(function (m) { return m.range > 0; }); if (!ranged.length || !lim) return '';
    var curVal = S.state[key('lim', 'uid')] != null ? String(S.state[key('lim', 'uid')]) : (t.limiterUid != null ? String(t.limiterUid) : '');
    var opts = '<option value=""' + (curVal === '' ? ' selected' : '') + '>Auto (Shortest range)</option>' + ranged.map(function (m) { return '<option value="' + esc(m.uid) + '"' + (curVal === String(m.uid) ? ' selected' : '') + '>' + esc(m.name) + ' (' + m.range + ' km)</option>'; }).join('');
    return '<div class="lim-bar"><div style="flex:1;min-width:180px"><b>⛽ Fuel Reference: ' + esc(lim.name) + ' (' + lim.range + ' km)</b></div><select data-setlimiter="1">' + opts + '</select></div>';
  }
  function viewAhli(t) {
    if (!t.members.length) return '<section class="panel"><h2>Group members</h2><p class="empty">No members yet.</p><div class="addbar"><button class="btn sm sign" type="button" data-add="mem">+ Add member</button></div></section>';
    var lim = getLimiter(t), max = Math.max.apply(null, t.members.map(function (m) { return m.range; }).concat([1]));
    var editingMem = t.members.filter(function (m) { return S.editKeys['mem:' + m.uid]; })[0];
    var memModal = editingMem ? '<div class="radio editmodal"><div class="rcard" role="dialog" aria-modal="true"><div class="rhead"><b>✎ Edit Member: ' + esc(editingMem.name || 'Baru') + '</b><button class="linkbtn" type="button" data-edclose="mem:' + editingMem.uid + '">✕</button></div><div style="margin-top:12px">' + memEditorFields(editingMem) + '</div></div></div>' : '';
    return '<section class="panel"><h2>Group members</h2>' + limiterSelectorHtml(t, lim) +
      '<div class="members">' + t.members.map(function (m, mi) {
        var isLim = lim && String(m.uid) === String(lim.uid), plate = 'MY-' + String(mi + 1).padStart(2, '0');
        return '<article class="member idcard"><button class="pen idpen" type="button" data-edopen="mem:' + m.uid + '" aria-label="Edit member">✎</button>' +
          '<div class="idtop"><i class="av" style="background:' + avColor(m.name) + '">' + esc(String(m.name || '?').charAt(0).toUpperCase()) + '</i>' +
          '<div class="idwho"><b>' + esc(m.name) + '</b><span class="idbike">' + esc(m.bike || 'No vehicle set') + '</span></div><div class="idplate">' + plate + '</div></div>' +
          '<div class="idmid">' + (m.role ? '<span class="idrole">' + esc(m.role) + '</span>' : '') + (isLim ? '<span class="pill amber">⛽ Fuel Ref</span>' : '') + (m.pillion ? '<span class="pill">' + esc(m.pillion) + '</span>' : '') + '</div>' +
          (lastSeenText(m.name) ? '<div class="idseen">' + esc(lastSeenText(m.name)) + '</div>' : '') +
          (m.range ? '<div class="meter ' + (isLim ? 'amber' : '') + '"><i style="width:' + m.range / max * 100 + '%"></i></div><div class="num"><b>' + m.range + ' km</b> <span class="muted small">full tank</span></div>' : '<div class="muted small">Tank range not set</div>') +
          (m.fuel ? '<div class="fuelnote">' + esc(m.fuel) + '</div>' : '') + '</article>';
      }).join('') + '</div><div class="addbar"><button class="btn sm sign" type="button" data-add="mem">+ Add member</button></div></section>' + memModal;
  }

  function viewBarangan(t) {
    var names = memberNames(t), activeWho = getActiveMember(t), ps = packStats(t);
    var whoBar = names.length ? (!activeWho ? '<div class="who-bar" style="display:grid"><span><b>Who are you?</b></span><div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div></div>' : '<div class="who-bar"><span class="small">You are <b>' + esc(activeWho) + '</b></span><button class="btn sm" type="button" data-switchme="1">Switch</button></div>') : '';
    var list = t.pack.map(function (p) {
      var ck = names.length ? isPackChecked(p.uid, activeWho) : isPackChecked(p.uid, 'Shared');
      var checkedBadges = checkedByMembers(t, p.uid).map(function (nm) { return '<span class="pill ok">✓ ' + esc(nm) + '</span>'; }).join('');
      return '<li class="' + (ck ? 'done' : '') + '"><input class="tick" type="checkbox" data-pack="' + p.uid + '" ' + (ck ? 'checked' : '') + (names.length && !activeWho ? ' disabled' : '') + '>' +
        '<div class="it"><span>' + esc(p.item) + '</span>' + (isMust(p.note) ? ' <span class="pill red">Must</span>' : '') + (checkedBadges ? '<div class="who-tags">' + checkedBadges + '</div>' : '') + '</div>' +
        '<button class="pen" type="button" data-rm="pack" data-id="' + p.uid + '">✕</button></li>';
    }).join('');
    return '<section class="panel"><h2>Packing list</h2>' + whoBar + '<div class="small muted" style="margin-bottom:6px">' + esc(ps.label) + '</div><div class="meter" style="margin-bottom:14px"><i style="width:' + (ps.total ? ps.done / ps.total * 100 : 0) + '%"></i></div>' +
      (list ? '<ul class="pack">' + list + '</ul>' : '<p class="empty">No items yet.</p>') +
      '<div class="addbar"><button class="btn sm sign" type="button" data-add="pack">+ Add item</button></div></section>';
  }

  /* Finance: member pills (hijau/merah) + popup detail for member, payment log, expenses & recent activity */
  function fmtRM(n) { var v = +n || 0; return (v < 0 ? '-' : '') + 'RM ' + Math.abs(v).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fundKey(nm) { return key('cp', 'fund', encodeURIComponent(String(nm).toLowerCase())); }
  function paidRows(t) {
    var names = memberNames(t), pp = +t.fund || 0, entries = t.payments || [];
    return names.map(function (nm) {
      var low = nm.toLowerCase(), mine = entries.filter(function (p) { return String(p.who || '').trim().toLowerCase() === low; });
      var legacy = !mine.length && !!S.state[fundKey(nm)], paid = legacy ? pp : mine.reduce(function (a, p) { return a + (+p.amount || 0); }, 0);
      return { name: nm, paid: paid, legacy: legacy, pct: pp ? Math.min(100, paid / pp * 100) : 0, lunas: pp > 0 && paid >= pp - 0.005, entries: mine };
    });
  }
  function finData(t) {
    var names = memberNames(t), pp = +t.fund || 0, entries = t.payments || [], rows = paidRows(t);
    var collected = entries.reduce(function (a, p) { return a + (+p.amount || 0); }, 0) + rows.reduce(function (a, r) { return a + (r.legacy ? r.paid : 0); }, 0);
    var spent = (t.expenses || []).reduce(function (a, e) { return a + (+e.amount || 0); }, 0);
    var target = names.length * pp;
    return { names: names, pp: pp, target: target, collected: collected, spent: spent, rows: rows, lunasN: rows.filter(function (r) { return r.lunas; }).length, cash: collected - spent, outstanding: target - collected };
  }
  function transactions(t) {
    var list = [];
    (t.payments || []).forEach(function (p) { list.push({ ts: p.ts || 0, kind: 'pay', label: p.who, note: p.note, amount: +p.amount || 0 }); });
    (t.expenses || []).forEach(function (e) { list.push({ ts: e.ts || 0, kind: 'exp', label: e.item, note: e.note, amount: -(+e.amount || 0) }); });
    list.sort(function (a, b) { return a.ts - b.ts; });
    var bal = 0; list.forEach(function (x) { bal += x.amount; x.bal = bal; });
    return list;
  }
  function legacyMigrate(x) {
    var entries = x.payments || [];
    memberNames(x).forEach(function (nm) {
      var low = nm.toLowerCase(), has = entries.some(function (p) { return String(p.who || '').trim().toLowerCase() === low; });
      if (!has && S.state[fundKey(nm)]) entries.push({ uid: nextUid(entries), who: nm, amount: +x.fund || 0, note: 'Old tick-box payment', ts: 0 });
    });
    x.payments = entries;
  }
  function addPayment(who, amt, note) { mutate(function (x) { legacyMigrate(x); x.payments.push({ uid: nextUid(x.payments), who: who, amount: amt, note: note || '', ts: Date.now() }); }, true); }
  function addExpense(item, amt, note) { mutate(function (x) { x.expenses.push({ uid: nextUid(x.expenses), item: item, amount: amt, note: note || '', ts: Date.now() }); }, true); }

  function buildFinModalContent(kind) {
    var tr = trip(); if (!tr) return null;
    var t = tr.data, f = finData(t), ex = t.expenses || [], entries = t.payments || [];
    if (kind.indexOf('member:') === 0) {
      var nm = kind.slice(7);
      var r = f.rows.filter(function (x) { return x.name === nm; })[0]; if (!r) return null;
      var statusPill = !f.pp ? '' : (r.lunas ? '<span class="pill ok">✓ Lunas</span>' : '<span class="pill red">Baki ' + fmtRM(f.pp - r.paid) + '</span>');
      var quick = [10, 20, 50].map(function (a) { return '<button class="btn sm sign" type="button" data-pay="' + esc(r.name) + '" data-amt="' + a + '">+RM' + a + '</button>'; }).join('');
      var hist = r.entries.length ? '<ul class="list" style="margin-top:10px">' + r.entries.slice().reverse().map(function (p) {
        return '<li><span class="grow"><b>' + fmtRM(p.amount) + '</b>' + (p.note ? ' · ' + esc(p.note) : '') + '<span class="tx-dt">' + esc(fmtDateTime(p.ts)) + '</span></span>' +
          '<button class="pen" type="button" data-rm="pay" data-id="' + p.uid + '">✕</button></li>';
      }).join('') + '</ul>' : '<p class="empty">Belum ada rekod bayaran.</p>';
      return {
        title: '👤 ' + r.name,
        body: '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>' + fmtRM(r.paid) + ' / ' + fmtRM(f.pp) + '</b>' + statusPill + '</div>' +
          '<div class="meter" style="margin-bottom:14px"><i style="width:' + r.pct + '%"></i></div>' +
          '<div class="fin-quick" style="margin-bottom:10px">' + quick + '</div>' +
          '<div class="fin-custom" style="width:100%"><input type="number" min="0" step="0.01" id="cust-modal" placeholder="Jumlah lain (RM)" style="flex:1"><button class="btn sm sign" type="button" data-paycustom="' + esc(r.name) + '" data-idx="modal">Tambah</button></div>' +
          '<h3 style="margin-top:16px;font-size:1rem">Sejarah Bayaran</h3>' + hist
      };
    }
    if (kind === 'pay') {
      var list = entries.length ? '<ul class="list">' + entries.slice().reverse().map(function (p) {
        return '<li><span class="grow"><b>' + esc(p.who) + '</b>' + (p.note ? ' <span class="muted small">· ' + esc(p.note) + '</span>' : '') + '<span class="tx-dt">' + esc(fmtDateTime(p.ts)) + '</span></span>' +
          '<span class="num pay-in">+' + fmtRM(p.amount) + '</span><button class="pen" type="button" data-rm="pay" data-id="' + p.uid + '">✕</button></li>';
      }).join('') + '</ul>' : '<p class="empty">Tiada rekod bayaran lagi.</p>';
      return { title: '💵 Payment Log (' + entries.length + ')', body: list };
    }
    if (kind === 'exp') {
      var exHtml = ex.length ? ex.slice().reverse().map(function (e) {
        if (S.editKeys['exp:' + e.uid]) {
          return '<div class="fin-row"><div class="fin-edit">' + inp('exp', e.uid, 'item', e.item, 'Item') +
            '<input type="number" min="0" step="0.01" class="ed" data-ed="exp" data-id="' + e.uid + '" data-f="amount" value="' + (e.amount || '') + '" placeholder="RM">' +
            inp('exp', e.uid, 'note', e.note, 'Note (optional)', ' style="grid-column:1/-1"') +
            '<button class="btn sm danger" type="button" data-rm="exp" data-id="' + e.uid + '">Delete</button><button class="btn sm sign" type="button" data-edclose="exp:' + e.uid + '">Done</button></div></div>';
        }
        return '<div class="fin-row"><span class="grow"><b>' + esc(e.item || 'Untitled') + '</b>' + (e.note ? '<div class="small muted">' + linkify(e.note) + '</div>' : '') + '<span class="tx-dt">' + esc(fmtDateTime(e.ts)) + '</span></span>' +
          '<span class="amt exp-out">-' + fmtRM(e.amount) + '</span><button class="pen" type="button" data-edopen="exp:' + e.uid + '">✎</button></div>';
      }).join('') : '<p class="empty">Tiada rekod perbelanjaan lagi.</p>';
      return { title: '🧾 Expenses (' + ex.length + ')', body: exHtml };
    }
    if (kind === 'tx') {
      var tx = transactions(t).slice().reverse();
      var txHtml = tx.length ? '<ul class="list">' + tx.map(function (x) {
        var sign = x.amount >= 0 ? '+' : '-', cls = x.kind === 'pay' ? 'ok' : 'red';
        return '<li><span class="grow"><b>' + esc(x.label || 'Untitled') + '</b>' + (x.note ? ' <span class="muted small">· ' + esc(x.note) + '</span>' : '') + '<span class="tx-dt">🕒 ' + esc(fmtDateTime(x.ts)) + '</span></span>' +
          '<span class="pill ' + cls + '">' + sign + fmtRM(Math.abs(x.amount)) + '</span><span class="small muted num">bal ' + fmtRM(x.bal) + '</span></li>';
      }).join('') + '</ul>' : '<p class="empty">Tiada transaksi lagi.</p>';
      return { title: '📜 Recent Activity (' + tx.length + ')', body: txHtml };
    }
    return null;
  }
  function openFinModal(kind) {
    S.finModalOpen = kind;
    refreshFinModal();
  }
  function refreshFinModal() {
    var o = $('finModal'); if (!o) return;
    if (!S.finModalOpen) { o.hidden = true; o.innerHTML = ''; return; }
    var c = buildFinModalContent(S.finModalOpen);
    if (!c) { o.hidden = true; o.innerHTML = ''; S.finModalOpen = null; return; }
    o.hidden = false;
    o.innerHTML = '<div class="rcard" role="dialog" aria-modal="true"><div class="rhead"><b>' + esc(c.title) + '</b><button class="linkbtn" type="button" data-finclose="1">✕</button></div><div style="margin-top:12px">' + c.body + '</div></div>';
  }

  function viewFinance(t) {
    var f = finData(t), ex = t.expenses || [], entries = t.payments || [], txCount = entries.length + ex.length;
    var stat = function (v, l, money) { return '<div class="stat"><b class="num' + (money ? ' money' : '') + '">' + v + '</b><span>' + l + '</span></div>'; };
    var cashCls = f.cash < -0.005 ? 'red' : (f.cash > 0.005 ? 'ok' : '');
    var outCls = f.outstanding > 0.005 ? 'amber' : (f.outstanding < -0.005 ? 'ok' : '');
    var outTxt = f.outstanding > 0.005 ? fmtRM(f.outstanding) + ' still to collect' : (f.outstanding < -0.005 ? fmtRM(-f.outstanding) + ' surplus' : 'Fully collected');
    var opts = '<option value="">— Select —</option>' + f.names.map(function (nm) { return '<option value="' + esc(nm) + '">' + esc(nm) + '</option>'; }).join('');

    var top = '<section class="panel"><div class="fin-total"><div><span class="small muted">Cash on hand</span><b class="num ' + cashCls + '">' + fmtRM(f.cash) + '</b></div>' +
      '<label class="fin-pp"><span class="small muted">Per person (RM)</span><input type="number" min="0" step="0.01" class="ed" data-ed="fund" data-id="fund" data-f="pp" value="' + (f.pp || '') + '" placeholder="0.00"></label></div>' +
      '<div class="stats" style="margin-top:12px">' + stat(fmtRM(f.target), 'Target', true) + stat(fmtRM(f.collected), 'Collected', true) + stat(fmtRM(f.spent), 'Spent', true) + stat(f.lunasN + '/' + f.names.length, 'Settled') + '</div>' +
      '<p class="small" style="margin:10px 0 0"><span class="pill ' + outCls + '">' + outTxt + '</span></p></section>';

    var pills = !f.names.length ? '<p class="empty">Add members on the Members tab first.</p>' :
      '<div class="fin-pills">' + f.rows.map(function (r) {
        var cls = !f.pp ? 'neutral' : (r.lunas ? 'ok' : 'red');
        return '<button type="button" class="fin-pill ' + cls + '" data-finopen="member:' + esc(r.name) + '"><span class="fp-dot"></span><span>' + esc(r.name) + '</span></button>';
      }).join('') + '</div>';
    var members_panel = '<section class="panel"><h2>Per member</h2><p class="muted small" style="margin:0 0 10px">Hijau = Lunas · Merah = Belum lunas. Tekan nama untuk detail & tambah bayaran.</p>' + pills + '</section>';

    var payForm = !f.names.length ? '' : '<div class="fin-form"><select id="finWho">' + opts + '</select><input id="finAmt" type="number" min="0" step="0.01" placeholder="RM"><input id="finNote" type="text" placeholder="Note (optional)"><button class="btn sm sign" type="button" data-addpay="1">+ Add payment</button></div>';
    var pay_panel = '<section class="panel"><h2>Payment log</h2>' + payForm +
      '<div class="fin-trigger-row"><p class="muted small">' + entries.length + ' rekod pembayaran · Jumlah ' + fmtRM(f.collected) + '</p><button class="btn sm" type="button" data-finopen="pay">Lihat Log (' + entries.length + ')</button></div></section>';

    var presets = ['Makan', 'Homestay', 'Minyak', 'Tol', 'Lain-lain'];
    var expForm = '<div class="fin-chips">' + presets.map(function (p) { return '<button class="chip" type="button" data-preset="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div>' +
      '<div class="fin-form"><input id="finItem" type="text" placeholder="Item, e.g. Makan"><input id="finExAmt" type="number" min="0" step="0.01" placeholder="RM"><input id="finExNote" type="text" placeholder="Note (optional)"><button class="btn sm sign" type="button" data-addexp="1">+ Add expense</button></div>';
    var spend = '<section class="panel"><h2>Expenses</h2>' + expForm +
      '<div class="fin-trigger-row"><p class="muted small">' + ex.length + ' rekod perbelanjaan · Jumlah ' + fmtRM(f.spent) + '</p><button class="btn sm" type="button" data-finopen="exp">Lihat Perbelanjaan (' + ex.length + ')</button></div></section>';

    var txPanel = '<section class="panel"><h2>Recent activity</h2><div class="fin-trigger-row"><p class="muted small">' + txCount + ' transaksi masuk & keluar dengan tarikh, masa dan baki.</p><button class="btn sm sign" type="button" data-finopen="tx">Lihat Aktiviti (' + txCount + ')</button></div></section>';

    return top + members_panel + pay_panel + spend + txPanel;
  }

  function blankTrip() { return { name: 'New Trip', limiterUid: null, days: [], members: [], notes: [], pack: [], packNotes: [], warnings: [] }; }
  function viewWelcome() { return '<section class="panel"><h2>Plan your first trip</h2><div class="links"><button class="btn sign" type="button" data-new="1">+ New Trip</button><button class="btn" type="button" data-loadsample="1">Load sample trip</button></div></section>'; }
  var VIEWS = { summary: viewRingkasan, schedule: viewJadual, chat: viewChat, members: viewAhli, packing: viewBarangan, ride: viewRide, finance: viewFinance };

  function renderWhoModal() {
    var wm = $('whoModal'), wc = $('whoCard'); if (!wm || !wc) return;
    var tr = trip(); if (!tr || S.who) { wm.hidden = true; wm.dataset.shown = '0'; return; }
    if (wm.dataset.shown === '1') return;
    var names = memberNames(tr.data);
    wc.innerHTML = '<h2 id="whoTitle">Who are you?</h2><p class="muted" style="margin:6px 0 14px">Pick your name to continue.</p>' +
      (names.length ? '<div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="chat-name"><input class="ed" id="modalName" type="text" maxlength="24" placeholder="Your name"><button class="btn sm sign" type="button" data-modalname="1">Join</button></div>';
    wm.hidden = false; wm.dataset.shown = '1';
  }
  function render() {
    renderHeader(); renderWhoModal();
    if (!trip()) { parkRideMap(); $('main').innerHTML = viewWelcome(); return; }
    var t = trip().data;
    $('btnEdit').setAttribute('aria-pressed', S.edit);
    parkRideMap();
    $('main').innerHTML = (S.edit ? '<div class="banner">Edit mode active.</div>' : '') + VIEWS[S.tab](t);
    if (S.tab === 'ride') mountRideMap();
    chatWatch();
    if (document.body) document.body.classList.toggle('chat-mode', S.tab === 'chat' && !!S.who);
    if (S.tab === 'chat') afterChatRender();
  }
  function rerenderSoft() {
    chatWatch();
    if (S.tab === 'ride') refreshBbMarkers();
    if (S.tab === 'chat' && $('chatLog')) { updateChat(); return; }
    var a = document.activeElement; if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox'))) { S.pendingRender = true; return; }
    S.pendingRender = false; render();
  }
  var toastT;
  function toast(msg, undo) {
    var el = $('toast'); el.textContent = msg; el.hidden = false;
    if (undo) { var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = function () { el.hidden = true; undo(); }; el.appendChild(b); }
    clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, undo ? 8000 : 4000);
  }
  function importFile(file) {
    if (!file || !window.XLSX) return;
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var wb = XLSX.read(new Uint8Array(fr.result), { type: 'array' }), sheets = {};
        wb.SheetNames.forEach(function (n) { sheets[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: true }); });
        var data = ensureIds(parseTrip(sheets, file.name)), id = 't' + Date.now().toString(36);
        S.imported.push({ id: id, name: data.name, data: data }); saveTrips(); S.tripId = id; S.day = null; store.set('konvoi.trip', id); writeTripSections(id, null, data); render();
        toast('Imported ' + data.name);
      } catch (e) { toast('Could not parse Excel file.'); }
    };
    fr.readAsArrayBuffer(file);
  }

  /* events */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab],[data-day],[data-poi],[data-finopen],[data-finclose],[data-add],[data-pay],[data-paycustom],[data-addpay],[data-preset],[data-addexp],[data-rm],[data-new],[data-loadsample],[data-iam],[data-switchme],[data-export],[data-copylink],[data-syncnow],[data-radio],[data-radioclose],[data-fitall],[data-livetrack],[data-zoom],[data-closezoom],[data-react],[data-replymsg],[data-replycancel],[data-pin],[data-unpin],[data-chatbell],[data-chatloc],[data-chatimg],[data-clearchat],[data-emojitoggle],[data-emoji],[data-editmsg],[data-editcancel],[data-modalname],[data-locstart],[data-locstop],[data-sos],[data-msg],[data-delmsg],[data-chatname],[data-edopen],[data-edclose],#btnEdit,#btnImport,#btnShareLink,#btnSyncNow');
    if (!b) return;
    var d = b.dataset;
    if (d.finopen) { openFinModal(d.finopen); return; }
    if (d.finclose) { S.finModalOpen = null; refreshFinModal(); return; }
    if (d.poi) {
      var qMap = { fuel: 'petrol station', food: 'restaurant', homestay: 'homestay', hotel: 'hotel' };
      var lblMap = { fuel: 'Stesen Minyak', food: 'Tempat Makan', homestay: 'Homestay', hotel: 'Hotel' };
      var q = qMap[d.poi] || 'petrol station';
      var openGmap = function (lat, lng) {
        var url = (lat != null && lng != null)
          ? 'https://www.google.com/maps/search/' + encodeURIComponent(q) + '/@' + lat + ',' + lng + ',14z'
          : 'https://www.google.com/maps/search/' + encodeURIComponent(q + ' near me');
        window.open(url, '_blank', 'noopener');
      };
      toast('Mencari ' + lblMap[d.poi] + ' berdekatan...');
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(function (p) {
          if (bbMap) bbMap.setView([p.coords.latitude, p.coords.longitude], 14);
          openGmap(p.coords.latitude.toFixed(5), p.coords.longitude.toFixed(5));
        }, function () { openGmap(); }, { timeout: 6000 });
      } else openGmap();
      return;
    }
    if (d.edopen) { S.editKeys[d.edopen] = 1; render(); if (S.finModalOpen) refreshFinModal(); return; }
    if (d.edclose) { delete S.editKeys[d.edclose]; render(); if (S.finModalOpen) refreshFinModal(); return; }
    if (d.chatname) { var nv = (($('chatName') || {}).value || '').trim(); if (nv) { S.who = nv.slice(0, 24); store.set('konvoi.who', S.who); render(); } return; }
    if (d.modalname) { var mv = (($('modalName') || {}).value || '').trim(); if (mv) { S.who = mv.slice(0, 24); store.set('konvoi.who', S.who); render(); } return; }
    if (d.delmsg) { queueWrite('chat/' + d.delmsg, null); S.chatSel = ''; updateChat(); return; }
    if (d.msg) { S.chatSel = S.chatSel === d.msg ? '' : d.msg; updateChat(); return; }
    if (d.zoom) { $('lbImg').src = b.src; $('lightbox').hidden = false; return; }
    if (d.closezoom) { $('lightbox').hidden = true; return; }
    if (d.react) { var rp = d.react.split('|'), rk = 'chat/' + rp[0] + '/x/k' + rp[1] + '/' + fbKey(S.who || ''); if (!S.who) return; var rmsg = chatList().filter(function (m) { return m.id === rp[0]; })[0], ro = rmsg && rmsg.x['k' + rp[1]]; queueWrite(rk, ro && ro[fbKey(S.who)] ? null : true); S.chatSel = ''; updateChat(); return; }
    if (d.replymsg) { S.chatReply = d.replymsg; S.chatSel = ''; updateChat(); var ri = $('chatIn'); if (ri) ri.focus(); return; }
    if (d.replycancel) { S.chatReply = ''; updateChat(); return; }
    if (d.pin && isAdmin()) { var pm = chatList().filter(function (m) { return m.id === d.pin; })[0]; if (pm) queueWrite('pin', { n: pm.n, t: previewOf(pm).slice(0, 200), ts: Date.now() }); S.chatSel = ''; updateChat(); return; }
    if (d.unpin && isAdmin()) { queueWrite('pin', null); updateChat(); return; }
    if (d.chatbell) { store.set('konvoi.notif', store.get('konvoi.notif') === '1' ? '0' : '1'); render(); return; }
    if (d.chatloc) { if (S.who) sendLocMsg(); return; }
    if (d.chatimg) { var fi = $('chatImgIn'); if (fi && S.who) fi.click(); return; }
    if (d.radio) { openRadio(); return; }
    if (d.radioclose) { pttStop(); S.radioOpen = false; var rr = $('radio'); rr.hidden = true; rr.innerHTML = ''; return; }
    if (d.fitall) { bbFitNow(); return; }
    if (d.livetrack) { S.liveTrack = !S.liveTrack; refreshBbMarkers(); return; }
    if (d.emojitoggle) { var ep = $('emoPanel'); if (ep) ep.hidden = !ep.hidden; return; }
    if (d.emoji) { var et = $('chatIn'); if (et) { et.value += d.emoji; et.focus(); } return; }
    if (d.editmsg) { var em = chatList().filter(function (m) { return m.id === d.editmsg; })[0]; if (!em) return; S.chatEdit = em.id; S.chatSel = ''; updateChat(); var et2 = $('chatIn'); if (et2) { et2.value = em.t; et2.focus(); } var bar = $('chatEditBar'); if (bar) bar.hidden = false; return; }
    if (d.editcancel) { cancelEdit(); return; }
    if (d.clearchat && isAdmin() && confirm('Clear all messages?')) { queueWrite('chat', null); updateChat(true); return; }
    if (d.locstart) { startShare(); return; }
    if (d.locstop) { stopShare(); return; }
    if (d.sos) { sendSOS(); return; }
    if (b.id === 'btnEdit') { S.edit = !S.edit; render(); return; }
    if (b.id === 'btnSyncNow' || d.syncnow) { forceSyncNow(); return; }
    if (b.id === 'btnShareLink' || d.copylink) { copyShareLink(); return; }
    if (d.export) { if (trip()) exportExcel(trip().data); return; }
    if (d.iam) { S.who = d.iam; store.set('konvoi.who', S.who); render(); toast('Hi ' + d.iam); return; }
    if (d.switchme) { if (confirm('Switch identity?')) { S.who = ''; store.set('konvoi.who', ''); render(); } return; }
    if (d.new) { var nb = blankTrip(), nid = 't' + Date.now().toString(36); ensureIds(nb); S.imported.push({ id: nid, name: nb.name, data: nb }); saveTrips(); S.tripId = nid; S.day = null; store.set('konvoi.trip', nid); writeTripSections(nid, null, nb); render(); return; }
    if (d.loadsample) { S.hideSample = false; store.set('konvoi.hideSample', '0'); S.tripId = 'dec2026'; queueWrite('meta/hideSample', null); render(); return; }
    if (d.pay) { addPayment(d.pay, +d.amt); toast('+RM' + d.amt + ' ditambah untuk ' + d.pay); return; }
    if (d.preset) { var pi = $('finItem'); if (pi) pi.value = d.preset; return; }
    if (d.addexp) { var ei = (($('finItem') || {}).value || '').trim(), ea = parseFloat(($('finExAmt') || {}).value) || 0, en = (($('finExNote') || {}).value || '').trim(); if (!ei || ea <= 0) { toast('Enter item and amount.'); return; } addExpense(ei, ea, en); toast('Expense added.'); return; }
    if (d.paycustom != null) { var ci = $('cust-' + d.idx), ca = parseFloat(ci ? ci.value : '') || 0; if (ca <= 0) { toast('Enter amount.'); return; } addPayment(d.paycustom, ca, ''); toast('+RM' + ca + ' ditambah.'); return; }
    if (d.addpay) { var pw = ($('finWho') || {}).value || '', pa = parseFloat(($('finAmt') || {}).value) || 0, pn = (($('finNote') || {}).value || '').trim(); if (!pw || pa <= 0) { toast('Pick member and amount.'); return; } addPayment(pw, pa, pn); toast('Payment added.'); return; }
    if (d.add) {
      mutate(function (x) {
        if (d.add === 'pack') { var np = nextUid(x.pack); x.pack.push({ uid: np, item: 'Item baru', who: '', note: '' }); }
        else if (d.add === 'mem') { var nm2 = nextUid(x.members); x.members.push({ uid: nm2, name: '', bike: '', pillion: '', fuel: '', range: 0, tank: 0 }); S.editKeys['mem:' + nm2] = 1; }
        else if (d.add === 'note') { x.notes.push('Nota baru'); }
        else if (d.add === 'row') { var dy = findDay(x, d.did); if (dy) { var nu = nextUid(dy.rows); dy.rows.push({ uid: nu, t: '', act: '', alt: '', note: '', loc: '' }); S.editKeys['row:' + nu] = 1; } }
        else if (d.add === 'day') { var n = x.days.length + 1; x.days.push({ id: 'd' + n, name: '', label: 'Day ' + n, sub: '', date: '', title: '', stay: '', gmap: '', waze: '', rows: [] }); S.day = 'd' + n; }
      }, true);
      return;
    }
    if (d.rm) {
      mutate(function (x) {
        var keep = function (arr) { return arr.filter(function (y) { return String(y.uid) !== d.id; }); };
        if (d.rm === 'pack') x.pack = keep(x.pack);
        else if (d.rm === 'mem') { x.members = keep(x.members); delete S.editKeys['mem:' + d.id]; }
        else if (d.rm === 'pay') x.payments = keep(x.payments);
        else if (d.rm === 'exp') x.expenses = keep(x.expenses);
        else if (d.rm === 'row') { var dy = findDay(x, d.did); if (dy) dy.rows = keep(dy.rows); delete S.editKeys['row:' + d.id]; }
      }, true, 'Deleted.');
      return;
    }
    if (b.id === 'btnImport') { $('fileIn').click(); return; }
    if (d.tab) { S.tab = d.tab; store.set('konvoi.tab', S.tab); ensureRoomInUrl(roomId); window.scrollTo(0, 0); }
    else if (d.day) S.day = d.day;
    render();
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'fileIn') { importFile(el.files[0]); el.value = ''; return; }
    if (el.id === 'tripSel') { S.tripId = el.value; S.day = null; store.set('konvoi.trip', S.tripId); render(); return; }
    if (el.id === 'chatImgIn') { var f = el.files && el.files[0]; el.value = ''; if (f && S.who) compressImg(f, function (d) { if (d) sendChat('', { img: d }); }); return; }
    if (el.dataset.setlimiter) { setState(key('lim', 'uid'), el.value); mutate(function (x) { x.limiterUid = el.value || null; }, true); return; }
    if (el.dataset.done) { var p = el.dataset.done.split('_'); setState(key('d', p[0], p[1]), el.checked); render(); return; }
    if (el.dataset.pack != null && el.dataset.pack !== '') { var cur = trip(), who = cur && memberNames(cur.data).length ? getActiveMember(cur.data) : 'Shared'; if (!who) { el.checked = false; toast('Pick your name first.'); return; } setState(packMemberKey(el.dataset.pack, who), el.checked); render(); return; }
    if (el.dataset.ed) {
      var k = el.dataset.ed, id = el.dataset.id, f2 = el.dataset.f, v = el.value;
      mutate(function (x) {
        if (k === 'row') { var dy = findDay(x, el.dataset.did); var r = dy && byUid(dy.rows, id); if (r) { r[f2] = f2 === 'note' ? v : v.trim(); if (f2 === 't' && dy) sortDayRows(dy); } }
        else if (k === 'mem') { var m = byUid(x.members, id); if (m) m[f2] = f2 === 'range' ? (parseInt(v, 10) || 0) : (f2 === 'tank' ? (parseFloat(v) || 0) : v.trim()); }
        else if (k === 'exp') { var ex = byUid(x.expenses, id); if (ex) ex[f2] = f2 === 'amount' ? (parseFloat(v) || 0) : v.trim(); }
        else if (k === 'fund') x.fund = Math.max(0, parseFloat(v) || 0);
      }, k === 'fund' || k === 'exp');
    }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'chatForm') return; e.preventDefault();
    var ta = $('chatIn'), v = ta ? ta.value.trim() : ''; if (!v || !S.who) return;
    if (S.chatEdit) { queueWrite('chat/' + S.chatEdit + '/t', v.slice(0, 1000)); queueWrite('chat/' + S.chatEdit + '/e', true); cancelEdit(); updateChat(); return; }
    sendChat(v); ta.value = ''; ta.style.height = ''; ta.focus();
  });
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'chatIn') return;
    var ta = e.target; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    if (ta.value.trim() && !S.chatEdit) noteTyping();
  });
  window.addEventListener('resize', fitChat);

  render();
  connectLiveSync();
  setInterval(function () { if (S.tab === 'summary' || S.tab === 'schedule' || S.tab === 'ride') rerenderSoft(); }, 60000);
})();

(function () {
  var b = document.getElementById('btnMenu'), m = document.getElementById('menu');
  if (!b || !m) return;
  function close() { m.hidden = true; b.setAttribute('aria-expanded', 'false'); }
  b.addEventListener('click', function () { var open = m.hidden; m.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
  document.addEventListener('click', function (e) { if (!m.hidden && !e.target.closest('#btnMenu')) close(); });
})();
