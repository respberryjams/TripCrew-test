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

var SAMPLE = {"name":"December 2026","limiterUid":null,"days":[{"id":"d1","name":"Day1 Sabtu","label":"Day 1","sub":"Sat","date":"2026-12-26","title":"Day 26 December 2026","stay":"Ini Homestay (RM400 + RM100 Deposit)","gmap":"https://maps.app.goo.gl/1dqzxP5Dm6E27JpM8?g_st=aw","waze":"https://waze.com/ul/hw0zrkn6rg","rows":[{"t":"09:00","act":"Gather at R&R Jejantas Sungai Buloh (Depart 09:30 AM)","alt":"","note":"Full day route map\n\nhttps://maps.app.goo.gl/CEMbU3u6vEpAk4CG8"},{"t":"09:55","act":"Refuel at R&R Rawang Northbound, North-South Expy, 50480 Rawang, Selangor","alt":"","note":"Distance ~27 km from Sg Buloh (~25 mins ride)"},{"t":"11:05","act":"Brunch & rest at Nasi Bamboo Sungai Klah • Sungkai, Jalan Besar Sungkai - Slim River, Kampung Buloh Telor, 35600 Sungkai, Perak","alt":"","note":"Distance ~79 km from Rawang (~1 hr 10 mins). Eat & rest until 12:35 PM"},{"t":"12:50","act":"Full tank refuel at R&R Tapah (Northbound) [Petronas / Shell]","alt":"","note":"Distance ~13 km from Sungkai (~15 mins). Must full tank (especially Yamaha Y15 & ADV160)"},{"t":"13:40","act":"Rest, Zohor prayer & refuel at Petronas Sungai Perak (Northbound)","alt":"","note":"Distance ~66 km from Tapah (~50 mins via Ipoh / Menora Tunnel)"},{"t":"14:15","act":"Continue ride towards Penang (exit Bertam / Kepala Batas)","alt":"","note":"Distance ~120 km from Sungai Perak (~1 hr 25 mins). (Optional: fuel top-up at R&R Gunung Semanggol if needed)"},{"t":"15:40","act":"Arrive & Check-in at Ini Homestay, Taman Penaga, Kepala Batas","alt":"","note":"Rest & unpack"},{"t":"17:00","act":"Free time / get ready for evening plans or dinner","alt":"","note":"Plan dinner around Kepala Batas / Penaga"},{"t":"19:00","act":"Maghrib & Isyak prayers / Casual dinner (around Kepala Batas / Bertam)","alt":"","note":"Enjoy local food"},{"t":"20:30","act":"Hang out at Setia Fontaines Heritage Park / Bertam Street Market","alt":"","note":"Enjoy night lights & musical fountain"},{"t":"22:00","act":"Late drink / chill with convoy members","alt":"","note":"Casual chat"},{"t":"23:30","act":"Head back to Ini Homestay, Taman Penaga & rest","alt":"","note":"Early rest for tomorrow's ride"},{"t":"00:00","act":"Rest & sleep at homestay (Midnight)","alt":"","note":"Recharge for Day 2 Sunday"}]},{"id":"d2","name":"Day2 Ahad","label":"Day 2","sub":"Sun","date":"2026-12-27","title":"Day 27 December 2026","stay":"Ini Homestay, Penaga","gmap":"https://maps.app.goo.gl/1dqzxP5Dm6E27JpM8?g_st=aw","waze":"https://waze.com/ul/hw0zrkn6rg","rows":[{"t":"09:00","act":"Depart Ini Homestay, Penaga towards George Town (via Penang Bridge or ferry)","alt":"","note":"Morning convoy roll-out from Penaga to the island"},{"t":"10:00","act":"Breakfast / brunch at Nasi Kandar Merlin (George Town)","alt":"","note":"Nasi Kandar Spot #1 (Union Street, George Town)"},{"t":"11:15","act":"Leisure cruise & convoy photos at Chew Jetty / Street Art George Town / Padang Kota Lama","alt":"","note":"Group photos & heritage area cruise"},{"t":"12:30","act":"Lunch at Deens Maju Nasi Kandar (Jalan Gurdwara)","alt":"","note":"Nasi Kandar Spot #2 (Jalan Gurdwara, George Town)"},{"t":"14:30","act":"Free activity & souvenir shopping around the island (or optional trip to The Top Penang / Komtar)","alt":"","note":"Relax & grab souvenirs before heading back to Seberang"},{"t":"16:30","act":"Ride back across the bridge towards Seberang Perai","alt":"","note":"Heading back to mainland (Seberang Perai)"},{"t":"17:30","act":"Evening chill at Setia Fontaines Heritage Park / Vision Park, Bertam","alt":"","note":"Rest & afternoon hangout around Kepala Batas"},{"t":"20:00","act":"Dinner / supper at Nasi Kandar Bawah Pokok (Pokok Ketapang), Butterworth","alt":"","note":"Nasi Kandar Spot #3 (Kampung Benggali, Butterworth)"},{"t":"22:30","act":"Return to Ini Homestay, Penaga & rest for return day","alt":"","note":"Pack up & recharge for Day 3"}]},{"id":"d3","name":"Day3 Isnin","label":"Day 3","sub":"Mon","date":"2026-12-28","title":"Day 28 December 2026","stay":"Ini Homestay, Penaga","gmap":"https://maps.app.goo.gl/1dqzxP5Dm6E27JpM8?g_st=aw","waze":"https://waze.com/ul/hw0zrkn6rg","rows":[{"t":"09:00","act":"Breakfast & pack bags at Ini Homestay, Penaga","alt":"","note":"Early prep before check-out"},{"t":"10:30","act":"Check out from Ini Homestay, Penaga & start convoy return","alt":"","note":"Head back"},{"t":"11:30","act":"Full tank refuel at petrol station near Penaga / Bertam","alt":"","note":"Must full tank (especially Yamaha Y15 & ADV160)"},{"t":"13:00","act":"Lunch & Zohor prayer (North Perak / Taiping / Manjung area)","alt":"","note":"Convoy break"},{"t":"15:30","act":"Leisure ride via trunk road / coastal route / WCE","alt":"","note":"Enjoy scenic / coastal road"},{"t":"17:30","act":"Afternoon tea & rest stop along the coast / stopover point","alt":"","note":"Stretch legs & take photos"},{"t":"19:30","act":"Dinner at Kerang Bakar Pantai Remis (Pantai Remis, Jeram)","alt":"","note":"Open Monday (3:30 PM - 11:00 PM). Link: https://www.google.com/maps/place//data=!4m2!3m1!19sChIJiYyJO8X3zDERAjPGqPw_Wcs"},{"t":"21:30","act":"Depart Pantai Remis, Jeram to respective destinations (Klang / Klang Valley)","alt":"","note":"Short stretch (~25-40 mins to Klang / Kapar)"},{"t":"22:30","act":"Arrive at final destination (Klang / Klang Valley) & disperse","alt":"","note":"End of 3D2N convoy"}]}],"members":[{"name":"Kamal","bike":"Wmoto R3TS V3","pillion":"With Kamal","fuel":"380KM full tank. 2 bars left to refuel after 300KM","range":380},{"name":"Lan","bike":"QJPort 350","pillion":"With Lan","fuel":"380KM Full. Total bar - Trip A","range":380},{"name":"Nuar","bike":"SR3 250","pillion":"With Nuar","fuel":"380KM Full tank","range":380},{"name":"Irfan","bike":"Yamaha Y15","pillion":"","fuel":"150KM Full tank","range":150},{"name":"Epul","bike":"Honda Adv160","pillion":"","fuel":"8.1L tank.. 200Km 2 bars left... Full tank 260km","range":260},{"name":"Azrul","bike":"","pillion":"Yes","fuel":"Looking for a size L helmet","range":0},{"name":"Izwan","bike":"Benelli 250","pillion":"","fuel":"350KM Full tank","range":350},{"name":"Erol","bike":"Zontes 350E","pillion":"","fuel":"380KM Full tank","range":380}],"notes":["RM100 payment to Epul"],"pack":[{"item":"Toothbrush","who":"","note":""},{"item":"Toothpaste","who":"","note":""},{"item":"Perfume","who":"","note":""},{"item":"Deodorant","who":"","note":""},{"item":"Tire plug kit for punctures","who":"Epul bringing","note":""},{"item":"Shirts","who":"3 sets","note":""},{"item":"Pants","who":"3 sets","note":""},{"item":"Plastic bag for wet clothes","who":"","note":""},{"item":"LED light","who":"Everyone","note":"Bring if available"},{"item":"Charger","who":"","note":""},{"item":"Lighter","who":"Irfan","note":""},{"item":"Cargo net","who":"","note":""},{"item":"Mini air pump","who":"Epul bringing","note":""},{"item":"Raincoat","who":"Kamal has size XL","note":""},{"item":"Gloves","who":"","note":""},{"item":"Panadol","who":"","note":""},{"item":"Towel","who":"","note":""},{"item":"Mini fan","who":"Must bring","note":""},{"item":"Jerrycan / fuel container","who":"Irfan","note":""},{"item":"Flip-flops","who":"","note":""},{"item":"Gout medicine","who":"Lan @ Irfan","note":"must"},{"item":"Gastric medicine","who":"All","note":""},{"item":"Torchlight","who":"All if available","note":""}],"packNotes":["22 August","Friday night: Gather in Langat","Saturday morning roll out"],"warnings":[]};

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
    var raw = (location.hash || '').replace(/^#/, '');
    var room = '', tab = '';
    if (raw) {
      raw.split('&').forEach(function (part) {
        var idx = part.indexOf('=');
        if (idx > -1) {
          var k = part.slice(0, idx), v = decodeURIComponent(part.slice(idx + 1));
          if (k === 'room') room = v.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
          if (k === 'tab') tab = v;
        } else if (TABS.some(function (t) { return t[0] === part; })) {
          tab = part;
        }
      });
    }
    return { room: room, tab: tab };
  }

  function ensureRoomInUrl(roomId) {
    var cur = parseHash();
    var targetTab = TABS.some(function (t) { return t[0] === S.tab; }) ? S.tab : 'summary';
    var nextHash = 'room=' + encodeURIComponent(roomId) + '&tab=' + encodeURIComponent(targetTab);
    if (cur.room !== roomId || cur.tab !== targetTab) {
      try { history.replaceState(null, '', '#' + nextHash); } catch (e) { location.hash = nextHash; }
    }
  }

  var FIREBASE_URL = 'https://tripcrew-live-default-rtdb.asia-southeast1.firebasedatabase.app';
  var DEFAULT_ROOM = 'dec2026-convoy-x7k2p9qa4m';
  var initHash = parseHash();
  var savedRoom = store.get('konvoi.room');
  if (savedRoom === 'dec2026-convoy') savedRoom = '';
  var roomId = initHash.room || savedRoom || DEFAULT_ROOM;
  store.set('konvoi.room', roomId);

  var S = {
    edit: false, editKeys: {}, chatSel: '', chatEdit: '', edits: {}, tab: 'summary', tripId: 'dec2026', day: null, filter: 'all', confirmDel: null, openCarrierMenu: null,
    who: store.get('konvoi.who') || '',
    imported: [],
    state: {},
    online: false,
    outbox: {},
    flushTimer: null,
    flushing: null,
    es: null,
    pendingRender: false,
    lastSyncTimeStr: ''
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
    var all = trips();
    var f = all.filter(function (t) { return t.id === S.tripId; })[0] || all[0];
    if (!f) return null;
    S.tripId = f.id; return f;
  }

  /* ---------- per-member packing helpers ---------- */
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
  function isPackChecked(uid, memberName) {
    return !!S.state[packMemberKey(uid, memberName)];
  }
  function checkedByMembers(t, uid) {
    return memberNames(t).filter(function (nm) { return isPackChecked(uid, nm); });
  }
  function packStats(t) {
    var names = memberNames(t);
    if (!names.length) {
      var done = 0;
      t.pack.forEach(function (p) { if (S.state[key('p', p.uid)] || isPackChecked(p.uid, 'Shared')) done++; });
      return { done: done, total: t.pack.length, label: done + ' of ' + t.pack.length + ' packed' };
    }
    var active = getActiveMember(t);
    if (!active) return { done: 0, total: t.pack.length, label: 'Pick your name to start ticking', noMe: true };
    var activeDone = 0;
    t.pack.forEach(function (p) { if (isPackChecked(p.uid, active)) activeDone++; });
    return {
      done: activeDone,
      total: t.pack.length,
      label: active + ': ' + activeDone + ' of ' + t.pack.length + ' packed'
    };
  }

  /* ---------- helpers ---------- */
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
  function linkify(t) { return esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">Open link ↗</a>'); }
  function fmtClock(ts) {
    var d = ts ? new Date(ts) : new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0');
  }

  function getLimiter(t) {
    var r = t.members.filter(function (m) { return m.range > 0; });
    if (!r.length) return null;
    var customUid = S.state[key('lim', 'uid')] != null ? S.state[key('lim', 'uid')] : t.limiterUid;
    if (customUid !== null && customUid !== '') {
      var found = r.filter(function (m) { return String(m.uid) === String(customUid); })[0];
      if (found) return found;
    }
    return r.reduce(function (a, b) { return b.range < a.range ? b : a; });
  }

  function isFuelStop(r) { return /isi minyak|top-?up minyak|minyak penuh|refuel|fill ?up|fuel up/i.test(r.act); }
  function avColor(name) {
    var P = ['#b8420a', '#5d6268', '#8a6a2a', '#2f6f6a', '#7a2a2a', '#4a5a3a'], h = 0, n = String(name || '');
    for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    return P[h % P.length];
  }
  function isMust(txt) { return /wajib|must|mandatory/i.test(txt || ''); }
  function key(kind, a, b) { return S.tripId + '_' + kind + '_' + a + (b == null ? '' : '_' + b); }

  function analyze(day, limit) {
    var cum = 0, out = [];
    day.rows.forEach(function (r, i) {
      var m = r.note.match(/(\d+(?:[.,]\d+)?)\s*km/i);
      var km = m ? parseFloat(m[1].replace(',', '.')) : 0;
      cum += km;
      var fuel = isFuelStop(r);
      if (km || fuel) out.push({ i: i, act: r.act, t: r.t, km: km, cum: cum, fuel: fuel, ratio: limit ? cum / limit : 0 });
      if (fuel) cum = 0;
    });
    return out.filter(function (x) { return x.km > 0; });
  }
  function level(ratio) { return ratio >= 1 ? 'red' : ratio >= .75 ? 'amber' : ''; }
  function shortAct(a) { return a.replace(/\s*\(.*?\)\s*/g, ' ').split(/\s+(?:di|at)\s+/i).slice(-1)[0].split(',')[0].trim(); }

  /* ---------- Firebase Realtime Database sync (REST + live stream) ---------- */
  var R = {};
  var seededKey = function () { return 'konvoi.seeded.' + roomId; };
  var outboxKey = function () { return 'konvoi.outbox.' + roomId; };
  function roomUrl() { return FIREBASE_URL + '/rooms/' + encodeURIComponent(roomId) + '.json'; }

  function fbKey(k) { return String(k).replace(/[%.$#\[\]\/\u0000-\u001f]/g, function (c) { return '%' + ('0' + c.charCodeAt(0).toString(16).toUpperCase()).slice(-2); }); }
  function unFbKey(k) { return String(k).replace(/%([0-9A-F]{2})/g, function (_m, h) { return String.fromCharCode(parseInt(h, 16)); }); }

  function setAt(root, path, val) {
    var parts = String(path).split('/').filter(Boolean);
    if (!parts.length) return;
    var o = root;
    for (var i = 0; i < parts.length - 1; i++) {
      if (o[parts[i]] == null || typeof o[parts[i]] !== 'object') o[parts[i]] = {};
      o = o[parts[i]];
    }
    var last = parts[parts.length - 1];
    if (val === null || val === undefined) delete o[last]; else o[last] = val;
  }
  function joinPath(a, b) { return String(a).replace(/\/+$/, '') + '/' + String(b).replace(/^\/+/, ''); }
  function isEmptyObj(o) { return !o || typeof o !== 'object' || !Object.keys(o).length; }

  function loadOutbox() {
    try { S.outbox = JSON.parse(store.get(outboxKey()) || '{}') || {}; } catch (e) { S.outbox = {}; }
  }
  function saveOutbox() { store.set(outboxKey(), JSON.stringify(S.outbox)); }
  function pendingCount() { return Object.keys(S.outbox).length; }

  function addOp(map, p, v) {
    Object.keys(map).forEach(function (k) { if (k.indexOf(p + '/') === 0) delete map[k]; });
    var parts = p.split('/');
    for (var i = 1; i < parts.length; i++) {
      var anc = parts.slice(0, i).join('/');
      if (Object.prototype.hasOwnProperty.call(map, anc)) {
        var av = map[anc];
        if (av === null || typeof av !== 'object') av = {};
        setAt(av, '/' + parts.slice(i).join('/'), v);
        map[anc] = av;
        return;
      }
    }
    map[p] = v;
  }
  function reapplyOutbox() {
    Object.keys(S.outbox).forEach(function (p) { setAt(R, '/' + p, S.outbox[p]); });
  }
  function queueWrite(path, value) {
    if (value === undefined) value = null;
    addOp(S.outbox, path, value);
    setAt(R, '/' + path, value);
    saveOutbox();
    scheduleFlush(false);
    renderHeader();
  }
  function scheduleFlush(now) {
    clearTimeout(S.flushTimer);
    S.flushTimer = setTimeout(function () { flush(); }, now ? 0 : 200);
  }

  function flush() {
    if (S.flushing) return S.flushing;
    var keys = Object.keys(S.outbox);
    if (!keys.length) return Promise.resolve(true);
    var sent = {};
    keys.forEach(function (k) { sent[k] = S.outbox[k]; });
    var rid = roomId;
    S.flushing = fetch(roomUrl() + '?print=silent', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sent)
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (rid === roomId) {
        keys.forEach(function (k) {
          if (Object.prototype.hasOwnProperty.call(S.outbox, k) && JSON.stringify(S.outbox[k]) === JSON.stringify(sent[k])) delete S.outbox[k];
        });
        saveOutbox();
      }
      S.online = true;
      S.lastSyncTimeStr = fmtClock();
      S.flushing = null;
      renderHeader();
      if (pendingCount()) scheduleFlush(false);
      return true;
    }).catch(function () {
      S.flushing = null;
      S.online = false;
      renderHeader();
      clearTimeout(S.flushTimer);
      S.flushTimer = setTimeout(function () { flush(); }, 8000);
      return false;
    });
    return S.flushing;
  }

  /* trip <-> bahagian */
  function sectionsOf(d) {
    var o = {};
    o['meta'] = JSON.stringify({
      name: d.name, fund: d.fund || 0, limiterUid: d.limiterUid == null ? null : d.limiterUid,
      notes: d.notes || [], packNotes: d.packNotes || [],
      dayIds: (d.days || []).map(function (x) { return x.id; })
    });
    o['members'] = JSON.stringify(d.members || []);
    o['pack'] = JSON.stringify(d.pack || []);
    o['expenses'] = JSON.stringify(d.expenses || []);
    o['payments'] = JSON.stringify(d.payments || []);
    (d.days || []).forEach(function (y) { o['days/' + y.id] = JSON.stringify(y); });
    return o;
  }
  function tripFromNode(node) {
    try {
      if (!node || !node.meta) return null;
      var meta = JSON.parse(node.meta);
      var d = {
        name: meta.name || 'Trip', fund: +meta.fund || 0, limiterUid: meta.limiterUid == null ? null : meta.limiterUid,
        notes: meta.notes || [], packNotes: meta.packNotes || [], warnings: [],
        members: node.members ? JSON.parse(node.members) : [],
        pack: node.pack ? JSON.parse(node.pack) : [],
        expenses: node.expenses ? JSON.parse(node.expenses) : [],
        payments: node.payments ? JSON.parse(node.payments) : [],
        days: []
      };
      var dn = node.days || {}, used = {};
      (meta.dayIds || []).forEach(function (id) {
        if (dn[id]) { try { d.days.push(JSON.parse(dn[id])); used[id] = 1; } catch (e) {} }
      });
      Object.keys(dn).forEach(function (id) {
        if (!used[id]) { try { d.days.push(JSON.parse(dn[id])); } catch (e) {} }
      });
      return ensureIds(d);
    } catch (e) { return null; }
  }
  function tripInRoom(id) { return !!(R.trips && R.trips[id] && R.trips[id].meta); }
  function writeTripSections(id, prev, next) {
    var a = tripInRoom(id) && prev ? sectionsOf(prev) : {};
    var b = sectionsOf(next);
    Object.keys(b).forEach(function (k) { if (a[k] !== b[k]) queueWrite('trips/' + id + '/' + k, b[k]); });
    Object.keys(a).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(b, k)) queueWrite('trips/' + id + '/' + k, null); });
  }

  /* server -> app */
  function rebuildFromR() {
    var st = {};
    Object.keys(R.state || {}).forEach(function (k) { st[unFbKey(k)] = R.state[k]; });
    S.state = st;
    S.edits = {};
    var imp = [];
    Object.keys(R.trips || {}).sort().forEach(function (id) {
      var d = tripFromNode(R.trips[id]);
      if (!d) return;
      if (id === 'dec2026') S.edits.dec2026 = d;
      else imp.push({ id: id, name: d.name, data: d });
    });
    S.imported = imp;
    S.hideSample = !!(R.meta && R.meta.hideSample);
    store.set('konvoi.state', JSON.stringify(S.state));
    store.set('konvoi.edits', JSON.stringify(S.edits));
    store.set('konvoi.hideSample', S.hideSample ? '1' : '0');
    saveTrips();
  }
  function seedFromLocal() {
    Object.keys(S.state).forEach(function (k) { queueWrite('state/' + fbKey(k), S.state[k]); });
    Object.keys(S.edits).forEach(function (id) { writeTripSections(id, null, S.edits[id]); });
    S.imported.forEach(function (x) { writeTripSections(x.id, null, x.data); });
    if (S.hideSample) queueWrite('meta/hideSample', true);
  }
  function onRemote() {
    S.online = true;
    S.lastSyncTimeStr = fmtClock();
    reapplyOutbox();
    if (store.get(seenKey()) == null) markChatSeen();
    var sk = seededKey();
    if (!store.get(sk)) {
      store.set(sk, '1');
      if (isEmptyObj(R)) { seedFromLocal(); renderHeader(); return; }
    }
    rebuildFromR();
    rerenderSoft();
  }

  function onStream(rid, ev, isPatch) {
    if (rid !== roomId) return;
    var m;
    try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (!m || typeof m.path !== 'string') return;
    if (m.path === '/' && !isPatch) {
      R = (m.data && typeof m.data === 'object') ? m.data : {};
    } else if (isPatch) {
      Object.keys(m.data || {}).forEach(function (k) { setAt(R, joinPath(m.path, k), m.data[k]); });
    } else {
      setAt(R, m.path, m.data);
    }
    onRemote();
  }

  function closeStream() {
    if (S.es) { try { S.es.close(); } catch (e) {} S.es = null; }
  }
  function openStream() {
    closeStream();
    if (!('EventSource' in window)) { renderHeader(); return; }
    var rid = roomId, es;
    try { es = new EventSource(roomUrl()); } catch (e) { renderHeader(); return; }
    S.es = es;
    es.addEventListener('open', function () { if (rid !== roomId) return; S.online = true; renderHeader(); flush(); });
    es.addEventListener('put', function (ev) { onStream(rid, ev, false); });
    es.addEventListener('patch', function (ev) { onStream(rid, ev, true); });
    es.addEventListener('cancel', function () { S.online = false; renderHeader(); });
    es.addEventListener('auth_revoked', function () { S.online = false; renderHeader(); });
    es.onerror = function () {
      S.online = false; renderHeader();
      if (es.readyState === 2) { setTimeout(function () { if (S.es === es) openStream(); }, 5000); }
    };
  }

  function pullOnce() {
    var rid = roomId;
    return fetch(roomUrl(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      if (rid !== roomId) return false;
      R = (data && typeof data === 'object') ? data : {};
      onRemote();
      return true;
    });
  }

  function connectLiveSync() {
    loadOutbox();
    R = {};
    openStream();
    pullOnce().then(function () { return flush(); }).catch(function () { S.online = false; renderHeader(); });
  }

  function forceSyncNow() {
    var btn = $('btnSyncNow');
    if (btn) { btn.disabled = true; btn.classList.add('spin'); }
    var restore = function () { if (btn) { btn.disabled = false; btn.classList.remove('spin'); } };
    flush().then(function () { return pullOnce(); }).then(function () {
      restore();
      renderHeader();
      toast('Synced (' + S.lastSyncTimeStr + ')' + (pendingCount() ? ' · ' + pendingCount() + ' changes not sent yet.' : '.'));
      if (!S.es || S.es.readyState === 2) openStream();
    }).catch(function () {
      restore();
      S.online = false;
      renderHeader();
      toast('Cannot reach the server. Your changes are saved and will be sent when you are back online.');
    });
  }

  function setState(k, v) {
    if (v === false || v === '' || v == null) delete S.state[k]; else S.state[k] = v;
    store.set('konvoi.state', JSON.stringify(S.state));
    queueWrite('state/' + fbKey(k), (v === false || v === '' || v == null) ? null : v);
  }
  function commit(rec, d) {
    var prevData = rec.data;
    if (rec.builtin) {
      S.edits[rec.id] = d;
      store.set('konvoi.edits', JSON.stringify(S.edits));
    } else {
      var ref = S.imported.filter(function (x) { return x.id === rec.id; })[0];
      if (ref) { ref.data = d; ref.name = d.name; }
      saveTrips();
    }
    writeTripSections(rec.id, prevData, d);
  }
  function mutate(fn, redraw, undoMsg) {
    var rec = trip(), prev = JSON.stringify(rec.data), d = JSON.parse(prev);
    d.expenses = d.expenses || []; d.payments = d.payments || []; d.fund = +d.fund || 0;
    fn(d); commit(rec, d);
    if (redraw) render(); else renderHeader();
    if (undoMsg) toast(undoMsg, function () { commit(trip(), JSON.parse(prev)); render(); });
  }
  function saveTrips() { store.set('konvoi.trips', JSON.stringify(S.imported)); }
  function rowTimeVal(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
    if (!m) return null;
    var v = (+m[1]) * 60 + (+m[2]);
    if (+m[1] < 5) v += 1440;
    return v;
  }
  function sortDayRows(dy) {
    var withIdx = dy.rows.map(function (r, i) { return { r: r, i: i, v: rowTimeVal(r.t) }; });
    withIdx.sort(function (a, b) {
      if (a.v == null && b.v == null) return a.i - b.i;
      if (a.v == null) return 1;
      if (b.v == null) return -1;
      if (a.v !== b.v) return a.v - b.v;
      return a.i - b.i;
    });
    dy.rows = withIdx.map(function (x) { return x.r; });
  }

  function shareUrl() {
    var base = location.href.split('#')[0];
    var tab = TABS.some(function (t) { return t[0] === S.tab; }) ? S.tab : 'summary';
    return base + '#room=' + encodeURIComponent(roomId) + '&tab=' + encodeURIComponent(tab);
  }

  function copyShareLink() {
    ensureRoomInUrl(roomId);
    var url = shareUrl();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        toast('Room link copied: ' + url);
      }).catch(function () {
        prompt('Copy this room link:', url);
      });
    } else {
      prompt('Copy this room link:', url);
    }
  }

  /* ---------- Export ---------- */
  function exportExcel(t) {
    if (!window.XLSX) { toast('Excel exporter failed to load. Please check your connection.'); return; }
    var wb = XLSX.utils.book_new();

    t.days.forEach(function (d, idx) {
      var sheetName = (d.label + (d.sub ? ' ' + d.sub : '')).replace(/[\\/?*[\]]/g, '').slice(0, 31) || ('Day ' + (idx + 1));
      var aoa = [
        ['Activity', d.title || (d.date ? 'Day ' + fmtDate(d.date) : d.label)],
        ['Stay', d.stay || ''],
        ['Google Maps', d.gmap || ''],
        ['Waze', d.waze || ''],
        [],
        ['Time', 'Activity', 'Backup', 'Comment']
      ];
      d.rows.forEach(function (r) {
        aoa.push([r.t || '', r.act || '', r.alt || '', r.note || '']);
      });
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    });

    var mAoa = [['Name', 'Vehicle', 'Passenger', 'Full Tank Range']];
    t.members.forEach(function (m) {
      mAoa.push([m.name || '', m.bike || '', m.pillion || '', m.fuel || (m.range ? m.range + 'KM Full tank' : '')]);
    });
    if (t.notes && t.notes.length) {
      mAoa.push([]);
      t.notes.forEach(function (n) { mAoa.push([n]); });
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mAoa), 'Members');

    var pAoa = [['Items', 'Carrier', 'Packed By', 'Comment']];
    t.pack.forEach(function (p) {
      var who = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who;
      var checkedNames = checkedByMembers(t, p.uid);
      pAoa.push([p.item || '', who || '', checkedNames.join(', '), p.note || '']);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pAoa), 'Packing');

    var fname = (t.name || 'Tripcrew').replace(/[^a-zA-Z0-9 _-]/g, '').trim() + '.xlsx';
    XLSX.writeFile(wb, fname);
    toast('Downloaded "' + fname + '".');
  }

  /* ---------- views ---------- */
  function renderHeader() {
    if (typeof updateTitle === 'function') updateTitle();
    var t = trip() || { data: { days: [], members: [] } };
    var badge = $('syncBadge'), badgeTxt = $('syncBadgeTxt');
    if (badge && badgeTxt) {
      var pend = pendingCount();
      if (S.online) {
        badge.classList.remove('local');
        badgeTxt.textContent = 'Live' + (S.lastSyncTimeStr ? ' · ' + S.lastSyncTimeStr : '') + (pend ? ' · ' + pend + ' pending' : '');
      } else {
        badge.classList.add('local');
        badgeTxt.textContent = 'Offline' + (pend ? ' · ' + pend + ' pending' : '');
      }
    }
    $('subtitle').textContent = (t.data.days.length ? t.data.members.length + ' riders, ' + t.data.days.length + '-day ride' + (t.data.days[0].date ? ', departs ' + fmtDate(t.data.days[0].date) : '') : 'Group trip planner');
    var sh = $('btnShareLink'); if (sh) sh.title = 'Copy room link (' + roomId + ')';
    $('tripSel').innerHTML = trips().map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === S.tripId ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('');
    var IC = {
      ride: '<path d="M12 21s-6-5.500-6-11a6 6 0 0 1 12 0c0 5.500-6 11-6 11z"/><circle cx="12" cy="10" r="2.200"/>',
      chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
      summary: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
      schedule: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
      members: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.500 2.700-6 6-6s6 2.500 6 6"/><circle cx="17" cy="9" r="2.500"/><path d="M17 14c2.500 0 4 2 4 5"/>',
      packing: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
      fuel: '<path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15"/><path d="M4 20h11M14 9h2.500a1.500 1.500 0 0 1 1.500 1.500V16a1.500 1.500 0 0 0 3 0V9l-2.500-2.500"/><path d="M7.500 8h4"/>',
      finance: '<path d="M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7l12-3v3"/><circle cx="16.5" cy="13.5" r="1.2"/>',
      files: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>'
    };
    $('bnav').innerHTML = TABS.map(function (x) { return '<button type="button" data-tab="' + x[0] + '"' + (x[0] === S.tab ? ' aria-current="page"' : '') + '><span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC[x[0]] + '</svg>' + (x[0] === 'chat' ? chatBadge() : '') + '</span><span>' + x[1] + '</span></button>'; }).join('');
    $('tabs').innerHTML = TABS.map(function (x) { return '<button class="tab" role="tab" data-tab="' + x[0] + '" aria-selected="' + (x[0] === S.tab) + '">' + x[1] + '</button>'; }).join('');
  }

  function inp(ed, id, f, val, ph, extra) {
    return '<input type="text" class="ed" data-ed="' + ed + '" data-id="' + esc(id) + '" data-f="' + f + '" value="' + esc(val) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '"' + (extra || '') + '>';
  }
  function dayPlace(t, d) {
    if (d.wloc) return d.wloc;
    var own = function (x) { var p = String(x.stay || '').split(','); return p.length > 1 ? p[p.length - 1].trim() : ''; };
    return own(d) || t.days.map(own).filter(Boolean)[0] || '';
  }
  /* ---------- live weather (Open-Meteo, no key) ---------- */
  var WX = {};
  var WX_ICON = function (c) { return c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '🌨️' : c <= 82 ? '🌧️' : c >= 95 ? '⛈️' : '🌦️'; };
  function wxLoad(place) {
    if (!place || WX[place]) return;
    WX[place] = { st: 'loading' };
    var parts = place.split(',').map(function (x) { return x.trim(); }).filter(Boolean), tries = [place].concat(parts.slice().reverse());
    var geo = function (i) {
      if (i >= tries.length) return Promise.reject(new Error('nf'));
      return fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(tries[i]))
        .then(function (r) { return r.json(); })
        .then(function (j) { return j && j.results && j.results[0] ? j.results[0] : geo(i + 1); });
    };
    geo(0).then(function (g) {
      return fetch('https://api.open-meteo.com/v1/forecast?latitude=' + g.latitude + '&longitude=' + g.longitude +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&timezone=auto&forecast_days=16')
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j || !j.daily) throw new Error('nd'); WX[place] = { st: 'ok', daily: j.daily, lat: g.latitude, lng: g.longitude }; });
    }).catch(function () { WX[place] = { st: 'err' }; }).then(function () { if (S.tab === 'summary') rerenderSoft(); });
  }
  function wxDay(place, date) {
    var w = WX[place]; if (!w || w.st !== 'ok' || !date) return null;
    var i = w.daily.time.indexOf(date); if (i < 0) return null;
    var g = function (k) { return w.daily[k][i]; };
    return { code: g('weather_code'), hi: Math.round(g('temperature_2m_max')), lo: Math.round(g('temperature_2m_min')), pop: g('precipitation_probability_max') || 0, mm: g('precipitation_sum') || 0, wind: Math.round(g('wind_speed_10m_max') || 0) };
  }
  function hhmmToMin(t) { var m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function minToHhmm(m) { m = Math.max(300, m); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function wxAlerts(t) {
    var out = [], rain = false, shifts = [];
    t.days.forEach(function (d) {
      var pl = dayPlace(t, d), w = wxDay(pl, d.date); if (!w) return;
      if (w.pop >= 60 || w.mm >= 8) {
        rain = true; out.push('🌧️ ' + d.label + ' (' + pl.split(',').pop().trim() + '): ' + w.pop + '% chance of rain. Bring a raincoat.');
        var r0 = d.rows[0], m0 = r0 ? hhmmToMin(r0.t) : null;
        if (r0 && m0 != null && m0 >= 420 && m0 <= 660 && !S.state[key('shiftsk', d.id, r0.uid)]) {
          shifts.push({ dayId: d.id, rowUid: r0.uid, label: d.label, act: shortAct(r0.act), from: r0.t, to: minToHhmm(m0 - 60) });
        }
      }
      if (w.hi >= 34) out.push('🥵 ' + d.label + ': hot, up to ' + w.hi + '°C. Carry extra water.');
      if (w.wind >= 40) out.push('💨 ' + d.label + ': strong wind up to ' + w.wind + ' km/h.');
    });
    return { list: out, rain: rain, shifts: shifts };
  }
  function wxLinks(place) {
    var w = WX[place], q = encodeURIComponent(place), has = w && w.lat != null;
    var windy = has ? 'https://www.windy.com/' + w.lat + '/' + w.lng + '?rain,' + w.lat + ',' + w.lng + ',9' : 'https://www.windy.com/';
    return '<a class="wl" href="' + windy + '" target="_blank" rel="noopener" title="Windy radar">🌬 Windy</a>' +
      '<a class="wl" href="https://www.google.com/search?q=weather+' + q + '" target="_blank" rel="noopener" title="Google weather">G Google</a>' +
      '<a class="wl" href="https://www.yr.no/en/search?q=' + q + '" target="_blank" rel="noopener" title="Yr.no">Yr</a>' +
      '<a class="wl" href="https://www.accuweather.com/en/search-locations?query=' + q + '" target="_blank" rel="noopener" title="AccuWeather">⛅ Accu</a>' +
      '<a class="wl" href="https://www.met.gov.my/en/forecast/weather/" target="_blank" rel="noopener" title="MET Malaysia">🇲🇾 MET</a>';
  }
  function weatherLinks(place) {
    if (!place) return '';
    var q = encodeURIComponent(place);
    return '<a class="btn sm icon-only" title="AccuWeather" href="https://www.accuweather.com/en/search-locations?query=' + q + '" target="_blank" rel="noopener">⛅</a>' +
      '<a class="btn sm icon-only" title="Rain radar" href="https://www.google.com/search?q=rain+radar+' + q + '" target="_blank" rel="noopener">🌧</a>';
  }
  function guessPlace(act) {
    var m = String(act || '').replace(/\s*\([^)]*\)/g, ' ').match(/\s(?:di|at)\s(.+)$/i);
    return m ? m[1].trim() : '';
  }
  function locBtns(loc, act, gmapOverride, wazeOverride) {
    loc = (loc || '').trim() || guessPlace(act);
    if (!loc && !gmapOverride && !wazeOverride) return '';
    var url = /^https?:\/\//i.test(loc), q = loc ? encodeURIComponent(loc) : '';
    var map = gmapOverride || (url && !/waze\.com/i.test(loc) ? loc : (loc ? 'https://www.google.com/maps/search/?api=1&query=' + q : ''));
    var waze = wazeOverride || (/waze\.com/i.test(loc) ? loc : ((url || !loc) ? '' : 'https://waze.com/ul?q=' + q + '&navigate=yes'));
    if (!map && !waze) return '';
    var wx = (!gmapOverride && !wazeOverride && !url && loc) ? '<a class="btn sm" href="https://www.accuweather.com/en/search-locations?query=' + q + '" target="_blank" rel="noopener" aria-label="AccuWeather" title="AccuWeather">⛅</a>' : '';
    return '<div class="links shortcuts">' + (map ? '<a class="btn sm" href="' + esc(map) + '" target="_blank" rel="noopener">📍 Maps</a>' : '') + (waze ? '<a class="btn sm" href="' + esc(waze) + '" target="_blank" rel="noopener">Waze</a>' : '') + wx + '</div>';
  }
  function rowLocFields(r, did) {
    return '<div class="full">' + fld('Location (place name, untuk cuaca)', inp('row', r.uid, 'loc', r.loc || '', 'cth: R&R Tapah', did)) + '</div>' +
      fld('Google Maps link', inp('row', r.uid, 'gmap', r.gmap || '', 'https://maps.app.goo.gl/...', did)) +
      fld('Waze link', inp('row', r.uid, 'waze', r.waze || '', 'https://waze.com/ul/...', did));
  }
  function fld(label, html) { return '<label class="field"><span>' + label + '</span>' + html + '</label>'; }

  /* ---------- chat (rooms/<room>/chat/<id> = {n,t,ts}) ---------- */
  function isAdmin() { return String(S.who || '').trim().toLowerCase() === 'epul'; }
  var AUD_RE = /^data:audio\/(webm|ogg|mp4|mpeg|wav)(;[a-z0-9=.,\-]+)*;base64,[A-Za-z0-9+\/=]+$/;
  var REACTS = ['👍', '❤️', '😂', '😮', '🙏', '🔥'];
  var EMOJIS = ["😀", "😂", "🤣", "😊", "😍", "😎", "🤔", "😅", "😭", "😡", "😱", "🥵", "🥶", "😴", "👍", "👎", "👏", "🙏", "🙌", "💪", "🤝", "👌", "🤘", "🔥", "❤️", "🎉", "✅", "❌", "⚠️", "🆘", "🏍️", "🛣️", "🚧", "🏁", "⛽", "🅿️", "☕", "🍜", "🍛", "🍗", "🌧️", "☀️", "🌙", "📍", "🕌"];
  function chatList() {
    var c = (R && R.chat) || {};
    return Object.keys(c).sort().map(function (k) {
      var m = c[k];
      if (!m || typeof m !== 'object' || (m.t == null && !m.img && !m.loc)) return null;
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
    if (iso === isoToday()) return 'Today';
    if (dayDiff(iso) === -1) return 'Yesterday';
    return fmtDate(iso);
  }
  function previewOf(m) { return (m.t || (m.img ? '📷 Photo' : m.loc ? '📍 Location' : m.aud ? '🎙 Voice clip' : '')).slice(0, 60); }
  function chatText(t) {
    var h = linkify(t), tr = trip(), me = String(S.who || '').toLowerCase(), hit = false;
    var names = tr ? memberNames(tr.data).slice().sort(function (a, b) { return b.length - a.length; }) : [];
    names.forEach(function (n) {
      var re = new RegExp('@' + esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      h = h.replace(re, function (x) { if (n.toLowerCase() === me) hit = true; return '<span class="mention' + (n.toLowerCase() === me ? ' me' : '') + '">' + x + '</span>'; });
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
      var big = m.t && !m.img && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}️‍\s]{0,7}$/u.test(m.t.trim());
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
      var acts = '';
      if (sel) {
        acts = '<div class="rxpick">' + REACTS.map(function (em, ri) { return '<button type="button" data-react="' + esc(m.id) + '|' + ri + '">' + em + '</button>'; }).join('') + '</div><div class="macts">' +
          '<button class="mdel" type="button" data-replymsg="' + esc(m.id) + '">Reply</button>' +
          (mine && m.t && !m.img && !m.loc ? '<button class="mdel" type="button" data-editmsg="' + esc(m.id) + '">Edit</button>' : '') +
          (isAdmin() ? '<button class="mdel" type="button" data-pin="' + esc(m.id) + '">Pin</button>' : '') +
          (mine || isAdmin() ? '<button class="mdel" type="button" data-delmsg="' + esc(m.id) + '">Delete</button>' : '') + '</div>';
      }
      var imgOnly = !!(img && !ct.html && !audH && !quote && !loc);
      out += '<div class="mrow ' + (mine ? 'me' : 'them') + (first ? '' : ' cont') + '">' + av +
        '<div class="msg ' + (mine ? 'me' : 'them') + (big ? ' big' : '') + (sel ? ' sel' : '') + (ct.me ? ' mentioned' : '') + (imgOnly ? ' imgonly' : '') + '" data-msg="' + esc(m.id) + '">' +
        (!mine && first ? '<div class="mn" style="color:' + avColor(m.n) + '">' + esc(m.n) + (roleMap[m.n.toLowerCase()] ? ' <span class="mnrole">(' + esc(roleMap[m.n.toLowerCase()]) + ')</span>' : '') + '</div>' : '') + quote + img + audH +
        (ct.html ? '<div class="mt">' + ct.html + '</div>' : '') + loc +
        '<div class="mm">' + (m.e ? 'edited · ' : '') + esc(tm) + ticks + '</div>' + (rx ? '<div class="rxs">' + rx + '</div>' : '') + acts + '</div></div>';
      prevN = m.n;
    });
    return out;
  }
  function memberRoleMap(t) {
    var map = {};
    ((t && t.members) || []).forEach(function (m) {
      var nm = String(m.name || '').trim();
      if (nm && m.role) map[nm.toLowerCase()] = m.role;
    });
    return map;
  }
  function viewChat(t) {
    var names = memberNames(t);
    if (!S.who) {
      return '<section class="panel"><h2>Chat</h2><div class="who-bar" style="display:grid"><span><b>Who are you?</b> <span class="muted small">Pick your name to join the trip chat.</span></span>' +
        (names.length ? '<div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div>' : '') +
        '<div class="chat-name"><input class="ed" id="chatName" type="text" maxlength="24" placeholder="' + (names.length ? 'Or type another name' : 'Your name') + '" aria-label="Your name"><button class="btn sm sign" type="button" data-chatname="1">Join</button></div></div></section>';
    }
    var bell = store.get('konvoi.notif') === '1' ? '🔔' : '🔕';
    return '<section class="panel chatp"><div class="chat-top"><div class="avs">' + names.slice(0, 5).map(function (n) { return '<i class="mav" style="background:' + avColor(n) + '">' + esc(n.charAt(0).toUpperCase()) + '</i>'; }).join('') + '</div>' +
      '<div style="min-width:0"><b class="ct">Convoy chat</b><div class="muted small">' + names.length + ' riders · you are <b>' + esc(S.who) + '</b> · <button class="linkbtn" type="button" data-switchme="1">not you?</button>' + (isAdmin() ? ' · <button class="linkbtn" type="button" data-clearchat="1">clear chat</button>' : '') + '</div></div>' +
      '<button class="bellbtn" type="button" data-radio="1" title="Voice messages" aria-label="Voice messages">🎙️</button>' + '<button class="bellbtn" type="button" data-chatbell="1" title="Message alerts" aria-label="Message alerts">' + bell + '</button></div>' +
      '<div id="chatPin">' + pinHtml() + '</div>' +
      '<div class="chat-log" id="chatLog">' + chatMsgsHtml() + '</div><div class="typing" id="chatTyping">' + esc(typingText()) + '</div>' +
      '<div class="emo" id="emoPanel" hidden>' + names.map(function (n) { return '<button type="button" class="mchip" data-emoji="@' + esc(n) + ' ">@' + esc(n) + '</button>'; }).join('') + EMOJIS.map(function (x) { return '<button type="button" data-emoji="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
      '<div class="editbar" id="chatEditBar"' + (S.chatEdit ? '' : ' hidden') + '><span>✎ Editing message</span><button type="button" class="linkbtn" data-editcancel="1">Cancel</button></div>' +
      '<div class="editbar" id="chatReplyBar" hidden></div>' +
      '<form class="chat-form" id="chatForm" autocomplete="off">' +
      '<button class="composer-icon" type="button" data-chatimg="1" aria-label="Send photo">🖼️</button>' +
      '<button class="composer-icon" type="button" data-chatloc="1" aria-label="Share location">📍</button>' +
      '<button class="composer-icon" type="button" data-emojitoggle="1" aria-label="Emoji and mentions">😊</button>' +
      '<textarea id="chatIn" rows="1" maxlength="1000" placeholder="Message convoy…" aria-label="Message"></textarea>' +
      '<button class="chat-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.500L21 4l-7.500 17-2.500-7z"/><path d="M11 14l4-4"/></svg></button></form>' +
      '<input type="file" id="chatImgIn" accept="image/*" hidden></section>';
  }
  function pinHtml() {
    var p = R && R.pin; if (!p || typeof p !== 'object' || !p.t) return '';
    return '<div class="pinbar"><span>📌 <b>' + esc(p.n || '') + ':</b> ' + esc(p.t) + '</span>' + (isAdmin() ? '<button type="button" class="linkbtn" data-unpin="1" aria-label="Unpin">✕</button>' : '') + '</div>';
  }
  function typingText() {
    var ty = (R && R.typing && typeof R.typing === 'object') ? R.typing : {}, me = String(S.who || '').toLowerCase(), now = Date.now();
    var who = Object.keys(ty).map(function (k) { return ty[k]; }).filter(function (o) { return o && o.n && String(o.n).toLowerCase() !== me && now - (+o.ts || 0) < 7000; }).map(function (o) { return o.n; });
    return who.length ? who.slice(0, 3).join(', ') + (who.length === 1 ? ' is typing…' : ' are typing…') : '';
  }
  function noteTyping() {
    if (!S.who) return; var now = Date.now(); if (now - (S.lastTyp || 0) < 3000) return;
    S.lastTyp = now; queueWrite('typing/' + fbKey(S.who), { n: S.who, ts: now });
  }
  function clearTyping() { if (S.who && S.lastTyp) { S.lastTyp = 0; queueWrite('typing/' + fbKey(S.who), null); } }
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
    var bar = document.querySelector('.bar'), nav = $('bnav'), fb = $('fmbar');
    var vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    var fbh = (fb && !fb.hidden) ? fb.offsetHeight : 0;
    var h = vh - bar.getBoundingClientRect().bottom - (nav ? nav.offsetHeight : 64) - fbh - 10;
    pn.style.height = Math.max(300, h) + 'px';
  }
  function cancelEdit() {
    S.chatEdit = '';
    var ta = $('chatIn'); if (ta) { ta.value = ''; ta.style.height = ''; }
    var bar = $('chatEditBar'); if (bar) bar.hidden = true;
  }
  function afterChatRender() {
    fitChat(); updateBars();
    var l = $('chatLog'); if (l) l.scrollTop = l.scrollHeight;
    markChatSeen(); renderHeader();
  }
  function updateChat(force) {
    var l = $('chatLog'); if (!l) return;
    var near = l.scrollHeight - l.scrollTop - l.clientHeight < 90;
    l.innerHTML = chatMsgsHtml();
    var pe = $('chatPin'); if (pe) pe.innerHTML = pinHtml();
    var te = $('chatTyping'); if (te) te.textContent = typingText();
    updateBars();
    if (S.radioOpen) paintRadioList();
    if (near || force) l.scrollTop = l.scrollHeight;
    markChatSeen(); renderHeader();
  }
  function touchPresence() {
    if (!S.who) return;
    var now = Date.now();
    if (now - (S.lastPresTouch || 0) < 45000) return;
    S.lastPresTouch = now;
    queueWrite('presence/' + fbKey(S.who), now);
  }
  function lastSeenAgo(name) {
    var p = R && R.presence, ts = p && typeof p === 'object' ? +p[fbKey(name)] : 0;
    return ts > 0 ? ts : 0;
  }
  function lastSeenText(name) {
    var ts = lastSeenAgo(name);
    if (!ts) return '';
    if (String(name).toLowerCase() === String(S.who || '').toLowerCase()) return 'You · active now';
    var mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (mins < 2) return 'Active just now';
    if (mins < 60) return 'Active ' + mins + ' min ago';
    var hrs = Math.round(mins / 60);
    if (hrs < 24) return 'Active ' + hrs + ' h ago';
    return 'Active ' + Math.round(hrs / 24) + ' d ago';
  }
  function sendChat(text, extra) {
    touchPresence();
    var ts = Date.now(), id = ('0000000000000' + ts).slice(-13) + '-' + Math.random().toString(36).slice(2, 6);
    var o = { n: S.who, t: String(text || '').slice(0, 1000), ts: ts };
    if (S.chatReply) { var rm = chatList().filter(function (m) { return m.id === S.chatReply; })[0]; if (rm) o.r = { id: rm.id, n: rm.n, t: previewOf(rm).slice(0, 80) }; S.chatReply = ''; }
    if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
    queueWrite('chat/' + id, o);
    clearTyping(); S.chatSel = '';
    updateChat(true);
  }
  function sendSys(text) {
    var ts = Date.now(), id = ('0000000000000' + ts).slice(-13) + '-' + Math.random().toString(36).slice(2, 6);
    queueWrite('chat/' + id, { n: '', t: String(text).slice(0, 200), ts: ts, s: 1 });
  }
  function sendLocMsg() {
    if (!navigator.geolocation) { toast('Location is not supported on this device.'); return; }
    toast('Getting your location…');
    navigator.geolocation.getCurrentPosition(function (p) {
      sendChat('📍 My location', { loc: { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) } });
    }, function () { toast('Could not get your location.'); }, { enableHighAccuracy: true, timeout: 12000 });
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
    fr.onerror = function () { cb(null); }; fr.readAsDataURL(file);
  }

  /* ---------- Trip recap poster (canvas, shareable image) ---------- */
  var RECAP_COLORS = { bg: '#17120e', surface: '#231b15', ink: '#f3ead9', mute: '#a89a86', sign: '#ff6a13', accent: '#ff7a29', line: '#3a2f26' };
  function recapStats(t) {
    var days = t.days.length, names = memberNames(t);
    var km = tripKm(t), fuelStops = 0;
    t.days.forEach(function (d) { d.rows.forEach(function (r) { if (isFuelStop(r)) fuelStops++; }); });
    var ps = (function () {
      var tot = t.pack.length * Math.max(names.length, 1), done = 0;
      t.pack.forEach(function (p) { names.forEach(function (n) { if (isPackChecked(p.uid, n)) done++; }); });
      return tot ? Math.round(done / tot * 100) : 0;
    })();
    var dateRange = '';
    if (days && t.days[0].date) {
      var d0 = t.days[0].date, d1 = t.days[t.days.length - 1].date;
      dateRange = d0 === d1 ? fmtDate(d0) : fmtDate(d0) + ' – ' + fmtDate(d1);
    }
    return { days: days, names: names, km: Math.round(km), fuelStops: fuelStops, pack: ps, dateRange: dateRange };
  }
  function drawRecap(canvas, t) {
    var W = 1080, H = 1350, dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = '100%'; canvas.style.aspectRatio = (W / H);
    var ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    var C = RECAP_COLORS, st = recapStats(t);
    ctx.fillStyle = '#17110c'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 1;
    for (var gy = 0; gy < H; gy += 4) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    ctx.strokeStyle = C.sign; ctx.lineWidth = 4; ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.fillStyle = '#0e0b09'; ctx.beginPath(); ctx.arc(24, 24, 7, 0, 7); ctx.arc(W - 24, 24, 7, 0, 7); ctx.arc(24, H - 24, 7, 0, 7); ctx.arc(W - 24, H - 24, 7, 0, 7); ctx.fill();
    var cx = W / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.ink; ctx.font = '900 66px "Big Shoulders Display", Impact, sans-serif';
    wrapText(ctx, t.name || 'Our Ride', cx, 150, W - 160, 70);
    ctx.fillStyle = C.sign; ctx.font = '600 28px Barlow, sans-serif';
    ctx.fillText(st.dateRange || 'Dates not set yet', cx, 240);
    ctx.strokeStyle = 'rgba(255,106,19,.5)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(90, 290); ctx.lineTo(W - 90, 290); ctx.stroke(); ctx.setLineDash([]);
    var stats = [[st.days, 'Days on the road'], [st.names.length, 'Riders'], [st.km || '—', 'Kilometres'], [st.fuelStops, 'Fuel stops']];
    var sw = (W - 180) / 4, railY = 355;
    stats.forEach(function (s, i) {
      var x0 = 90 + sw * i, x = x0 + sw / 2;
      ctx.fillStyle = i === 0 ? C.sign : 'rgba(255,255,255,.14)'; ctx.fillRect(x0 + 10, railY, sw - 20, 3);
      ctx.fillStyle = C.sign; ctx.font = '900 68px "Big Shoulders Display", Impact, sans-serif'; ctx.fillText(String(s[0]), x, railY + 90);
      ctx.fillStyle = C.mute; ctx.font = '500 20px Barlow, sans-serif'; ctx.fillText(s[1], x, railY + 122);
    });
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(90, 530); ctx.lineTo(W - 90, 530); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.font = '700 30px Barlow, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('The crew', 90, 590);
    var cols = 3, cell = (W - 180) / cols, r0 = 630;
    st.names.slice(0, 9).forEach(function (n, i) {
      var col = i % cols, row = Math.floor(i / cols), x = 90 + cell * col + cell / 2, y = r0 + row * 150;
      ctx.beginPath(); ctx.arc(x, y, 52, 0, Math.PI * 2);
      ctx.fillStyle = avColor(n); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 46px "Big Shoulders Display", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(n.charAt(0).toUpperCase(), x, y + 17);
      ctx.fillStyle = C.ink; ctx.font = '600 24px Barlow, sans-serif';
      ctx.fillText(n.split(' ')[0], x, y + 86);
    });
    if (st.names.length > 9) { ctx.textAlign = 'center'; ctx.fillStyle = C.mute; ctx.font = '600 24px Barlow, sans-serif'; ctx.fillText('+' + (st.names.length - 9) + ' more', cx, r0 + Math.ceil(st.names.length / cols) * 150); }
    ctx.textAlign = 'center'; ctx.fillStyle = C.mute; ctx.font = '500 22px Barlow, sans-serif';
    ctx.fillText('Packed ' + st.pack + '%', cx, H - 86);
    ctx.fillStyle = C.sign; ctx.font = '700 24px Barlow, sans-serif';
    ctx.fillText('Tripcrew', cx, H - 50);
  }
  function wrapText(ctx, text, x, y, maxW, lh) {
    var words = text.split(' '), line = '', lines = [];
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    lines.push(line);
    lines = lines.slice(0, 2);
    var startY = y - (lines.length - 1) * lh / 2;
    lines.forEach(function (l, i) { ctx.fillText(l, x, startY + i * lh); });
  }
  function openRecap() {
    var tr = trip(); if (!tr) return;
    var o = $('recap'); o.hidden = false;
    o.innerHTML = '<div class="rcard reccard"><div class="rhead"><b>📸 Trip Recap</b><button class="linkbtn" type="button" data-recapclose="1" aria-label="Close">✕</button></div>' +
      '<canvas id="recapCv" class="recapcv"></canvas>' +
      '<div class="links" style="margin-top:12px;justify-content:center"><button class="btn sign" type="button" data-recapdl="1">⬇️ Download image</button><button class="btn" type="button" data-recapshare="1">📤 Share</button></div></div>';
    requestAnimationFrame(function () { drawRecap($('recapCv'), tr.data); });
  }
  function downloadRecap() {
    var c = $('recapCv'); if (!c) return;
    var a = document.createElement('a'); a.download = 'tripcrew-recap.png'; a.href = c.toDataURL('image/png'); a.click();
  }
  function shareRecap() {
    var c = $('recapCv'); if (!c) return;
    c.toBlob(function (blob) {
      if (!blob) { toast('Could not prepare image.'); return; }
      var file = new File([blob], 'tripcrew-recap.png', { type: 'image/png' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Trip Recap' }).catch(function () {});
      } else { downloadRecap(); toast('Sharing not supported here — image downloaded instead.'); }
    }, 'image/png');
  }

  /* ---------- internet radio (streamed over data, not real FM hardware) ---------- */
  var FM_BUILTIN = [
    { n: 'RTM TraXX FM', u: 'https://27253.live.streamtheworld.com/TRAXX_FMAAC_SC', net: 'RTM' },
    { n: 'RTM Nasional FM', u: 'https://28103.live.streamtheworld.com/NASIONAL_FMAAC.aac', net: 'RTM' },
    { n: 'RTM Radio Klasik', u: 'https://22273.live.streamtheworld.com/RADIO_KLASIKAAC.aac', net: 'RTM' },
    { n: 'Era FM', u: 'https://stream.rcs.revma.com/crec9cmbv4uvv/hls.m3u8', net: 'Astro Radio' },
    { n: 'Sinar FM', u: 'https://stream.rcs.revma.com/azatk0tbv4uvv/hls.m3u8', net: 'Astro Radio' },
    { n: 'THR Gegar', u: 'https://stream.rcs.revma.com/cn0zcqsbv4uvv/hls.m3u8', net: 'Astro Radio' },
    { n: 'Hitz FM', u: 'https://stream.rcs.revma.com/488kt4sbv4uvv', net: 'Astro Radio' },
    { n: 'MY FM', u: 'https://stream.rcs.revma.com/hc3unrtbv4uvv/hls.m3u8', net: 'Astro Radio' },
    { n: 'Melody FM', u: 'https://stream.rcs.revma.com/2u1n6dtbv4uvv/hls.m3u8', net: 'Astro Radio' },
    { n: 'Hot FM', u: 'https://stream.rcs.revma.com/drakdf8mtd3vv/hls.m3u8', net: 'Media Prima Audio' },
    { n: 'Molek FM', u: 'https://stream.rcs.revma.com/z56xa78mtd3vv/hls.m3u8', net: 'Media Prima Audio' },
    { n: 'Fly FM', u: 'https://stream.rcs.revma.com/srn5f9kmwxhvv', net: 'Media Prima Audio' }
  ];
  function fmCustomList() { try { return JSON.parse(store.get('konvoi.fmlist') || '[]'); } catch (e) { return []; } }
  function fmAllStations() { return FM_BUILTIN.concat(fmCustomList()); }
  function fmTileStyle(name) { return 'background:' + avColor(name) + ';background-image:linear-gradient(145deg, rgba(255,255,255,.18), rgba(0,0,0,.28))'; }
  function fmEq(cls) { return '<span class="' + cls + '"><i></i><i></i><i></i></span>'; }
  function fmStationRow(s, i, isCustom) {
    var cur = S.fmUrl || '', playing = s.u === cur && S.fmPlaying;
    return '<div class="fmrow2' + (playing ? ' act' : '') + '">' +
      '<span class="fmicon" style="' + fmTileStyle(s.n) + '">' + (playing ? fmEq('fmeqtile') : '📻') + '</span>' +
      '<div class="fmrowtxt"><b>' + esc(s.n) + '</b>' + (isCustom ? '<span class="fmrowsub">Stesen sendiri</span>' : '') + '</div>' +
      '<button type="button" class="fmplaybtn' + (playing ? ' act' : '') + '" data-fmplay="' + esc(s.u) + '" data-fmname="' + esc(s.n) + '" aria-label="' + (playing ? 'Pause' : 'Play') + ' ' + esc(s.n) + '">' + (playing ? '⏸' : '▶') + '</button>' +
      (isCustom ? '<button type="button" class="linkbtn fmdelbtn" data-fmdel="' + i + '" aria-label="Delete">✕</button>' : '') +
      '</div>';
  }
  function fmGroupsHtml() {
    var q = (S.fmSearch || '').trim().toLowerCase();
    if (q) {
      var custom = fmCustomList(), customIdx = {};
      custom.forEach(function (s, i) { customIdx[s.u] = i; });
      var hits = fmAllStations().filter(function (s) { return s.n.toLowerCase().indexOf(q) >= 0; });
      if (!hits.length) return '<p class="empty">Takde stesen jumpa untuk "' + esc(S.fmSearch) + '".</p>';
      var rows = hits.map(function (s) { var ci = customIdx.hasOwnProperty(s.u) ? customIdx[s.u] : -1; return fmStationRow(s, ci, ci >= 0); }).join('');
      return '<div class="fmgroup"><div class="fmgrouplabel">Hasil carian</div><div class="fmgrid">' + rows + '</div></div>';
    }
    var nets = [], seen = {};
    FM_BUILTIN.forEach(function (s) { if (!seen[s.net]) { seen[s.net] = 1; nets.push(s.net); } });
    var groups = nets.map(function (net) {
      var rows = FM_BUILTIN.filter(function (s) { return s.net === net; }).map(function (s) { return fmStationRow(s, 0, false); }).join('');
      return '<div class="fmgroup"><div class="fmgrouplabel">' + esc(net) + '</div><div class="fmgrid">' + rows + '</div></div>';
    }).join('');
    var custom2 = fmCustomList();
    var customHtml = custom2.length ? '<div class="fmgroup"><div class="fmgrouplabel">Stesen anda tambah</div><div class="fmgrid">' +
      custom2.map(function (s, i) { return fmStationRow(s, i, true); }).join('') + '</div></div>' : '';
    return groups + customHtml;
  }
  function updateFmGroups() { var g = $('fmGroups'); if (g) g.innerHTML = fmGroupsHtml(); }
  function fmNowHtml() {
    var vol = S.fmVol == null ? 100 : S.fmVol;
    var has = !!S.fmUrl;
    return '<div class="fmnowcard' + (has && S.fmPlaying ? ' live' : '') + '">' +
      '<div class="fmnow2"><span class="fmbarart' + (has ? '' : ' off') + '" style="' + (has ? fmTileStyle(S.fmName || '') : '') + '">' + (has && S.fmPlaying ? fmEq('fmeq') : '📻') + '</span>' +
      '<div class="grow fmbartxt"><b>' + (has ? esc(S.fmName || '') : 'Tiada stesen') + '</b><span class="fmnowstat">' + (has ? (S.fmPlaying ? '<i class="fmlivedot"></i> Sedang main' : 'Dijeda') : 'Pilih stesen di bawah untuk main') + '</span></div>' +
      (has ? '<button class="fmplaybtn act" type="button" data-fmbartoggle="1" aria-label="' + (S.fmPlaying ? 'Pause' : 'Play') + '">' + (S.fmPlaying ? '⏸' : '▶') + '</button>' : '') + '</div>' +
      '<div class="fmvolrow"><button type="button" class="linkbtn fmstopbtn" data-fmstop="1" ' + (has ? '' : 'disabled') + '>⏹ Stop</button><span aria-hidden="true">🔊</span><input type="range" id="fmVolIn" min="0" max="100" value="' + vol + '" aria-label="Volume" ' + (has ? '' : 'disabled') + '></div></div>';
  }
  function fmPlayerHtml() {
    return '<section class="panel"><h2>📻 Internet radio</h2>' +
      '<p class="muted small" style="margin-top:0">Streaming over mobile data, bukan radio FM sebenar. Sesetengah pautan disumbang pengguna dan belum disahkan dari sini — kalau satu stesen tak nak main, cuba yang lain.</p>' +
      '<div id="fmNow">' + fmNowHtml() + '</div>' +
      '<input class="ed" id="fmSearchIn" type="text" placeholder="🔍 Cari stesen…" value="' + esc(S.fmSearch || '') + '" style="margin-bottom:8px">' +
      '<div id="fmGroups">' + fmGroupsHtml() + '</div>' +
      '<div class="fmadd"><div class="fmgrouplabel">Tambah stesen sendiri</div><div class="chat-name"><input class="ed" id="fmNameIn" type="text" maxlength="30" placeholder="Nama stesen"><input class="ed" id="fmUrlIn" type="text" maxlength="300" placeholder="Pautan stream (.mp3 / .aac / .m3u8)"><button class="btn sm sign" type="button" data-fmadd="1">+ Add</button></div></div>' +
      '</section>';
  }
  function updateFmNow() { var n = $('fmNow'); if (n) n.innerHTML = fmNowHtml(); }
  function fmBarHtml() {
    if (!S.fmUrl) return '';
    return '<div class="fmbarin"><span class="fmbarart" style="' + fmTileStyle(S.fmName || '') + '">' + (S.fmPlaying ? fmEq('fmeq') : '📻') + '</span>' +
      '<span class="grow fmbartxt"><b>' + esc(S.fmName || '') + '</b><br><span class="muted small">' + (S.fmPlaying ? 'Sedang main' : 'Dijeda') + '</span></span>' +
      '<button class="fmplaybtn act" type="button" data-fmbartoggle="1" aria-label="' + (S.fmPlaying ? 'Pause' : 'Play') + '">' + (S.fmPlaying ? '⏸' : '▶') + '</button>' +
      '<button class="linkbtn" type="button" data-fmstop="1" aria-label="Stop">✕</button></div>';
  }
  function renderFmBar() {
    var b = $('fmbar'); if (!b) return;
    var wasHidden = b.hidden;
    if (!S.fmUrl) { b.hidden = true; b.innerHTML = ''; } else { b.hidden = false; b.innerHTML = fmBarHtml(); }
    if (wasHidden !== b.hidden && S.tab === 'chat') fitChat();
  }
  function fmAudioEl() {
    var a = $('fmAudio');
    if (!a) { a = document.createElement('audio'); a.id = 'fmAudio'; a.preload = 'none'; document.body.appendChild(a); }
    return a;
  }
  var fmHls = null;
  function fmTeardownHls() { if (fmHls) { try { fmHls.destroy(); } catch (e) {} fmHls = null; } }
  function fmPlay(url, name) {
    var a = fmAudioEl();
    a.volume = (S.fmVol == null ? 100 : S.fmVol) / 100;
    if (S.fmUrl === url && S.fmPlaying) { a.pause(); S.fmPlaying = false; render(); return; }
    fmTeardownHls();
    var isM3u8 = /\.m3u8(\?|$)/i.test(url);
    var onOk = function () { S.fmUrl = url; S.fmName = name; S.fmPlaying = true; render(); };
    var onErr = function () { toast('Could not play that stream. The link may be down or blocked.'); S.fmPlaying = false; render(); };
    if (isM3u8 && !a.canPlayType('application/vnd.apple.mpegurl') && window.Hls && window.Hls.isSupported()) {
      fmHls = new window.Hls();
      fmHls.on(window.Hls.Events.ERROR, function (ev, data) { if (data && data.fatal) onErr(); });
      fmHls.loadSource(url); fmHls.attachMedia(a);
      a.play().then(onOk).catch(onErr);
    } else {
      a.src = url; a.play().then(onOk).catch(onErr);
    }
  }
  function fmStop() {
    var a = $('fmAudio'); fmTeardownHls();
    if (a) { a.pause(); a.removeAttribute('src'); }
    S.fmPlaying = false; render();
  }
  function fmAdd(name, url) {
    if (!/^https:\/\//.test(url)) { toast('Stream link must start with https://'); return; }
    var l = fmCustomList(); l.push({ n: name.slice(0, 30) || 'Station', u: url.slice(0, 300) });
    store.set('konvoi.fmlist', JSON.stringify(l)); render();
  }
  function fmRemove(i) {
    var l = fmCustomList(); l.splice(i, 1); store.set('konvoi.fmlist', JSON.stringify(l));
    if (S.fmUrl && fmAllStations().every(function (s) { return s.u !== S.fmUrl; })) fmStop(); else render();
  }

  /* ---------- convoy radio: push-to-talk voice clips ---------- */
  var rec = null, recTimer = null, recChunks = [];
  function beepTone(f, ms) {
    try { var C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = f; g.gain.value = 0.07; o.start(); o.stop(c.currentTime + ms / 1000); setTimeout(function () { c.close(); }, ms + 200); } catch (e) {}
  }
  function radioStatus(t, cls) {
    var el = $('radioSt'); if (el) { el.textContent = t; el.className = 'rstat ' + (cls || ''); }
    var b = $('pttBtn'); if (b) b.classList.toggle('rec', cls === 'rec');
  }
  function paintRadioList() {
    var l = $('radioList'); if (!l) return;
    var clips = chatList().filter(function (m) { return m.aud && AUD_RE.test(m.aud); }).slice(-8).reverse();
    l.innerHTML = clips.length ? clips.map(function (m) {
      return '<div class="rclip"><span class="grow"><b style="color:' + avColor(m.n) + '">' + esc(m.n) + '</b> <span class="muted small">' + esc(fmtClock(m.ts).slice(0, 5)) + '</span></span><audio controls preload="none" src="' + m.aud + '"></audio></div>';
    }).join('') : '<p class="empty">Belum ada klip. Jadi yang pertama!</p>';
  }
  function openRadio() {
    if (!S.who) { toast('Pick your name first.'); return; }
    S.radioOpen = true;
    var o = $('radio'); o.hidden = false;
    o.innerHTML = '<div class="rcard"><div class="rhead"><b>🎙️ Convoy Radio</b><button class="linkbtn" type="button" data-radioclose="1" aria-label="Close">✕</button></div>' +
      '<p class="muted small" style="margin:4px 0 0">Tekan dan tahan untuk bercakap. Lepaskan untuk hantar. Maksimum 15 saat.</p>' +
      '<div class="rstage"><button type="button" class="ptt" id="pttBtn" data-ptt="1" aria-label="Hold to talk">🎙<span>Tahan untuk cakap</span></button></div>' +
      '<div class="rstat" id="radioSt">Sedia</div>' +
      '<label class="rauto"><input type="checkbox" data-radioauto="1"' + (store.get('konvoi.radioauto') !== '0' ? ' checked' : '') + '> Main automatik bila klip masuk</label>' +
      '<div class="small muted" style="margin:10px 0 4px">Klip terkini</div><div id="radioList"></div></div>';
    paintRadioList();
  }

  /* live rider map (Leaflet + OpenStreetMap), always mounted inline on the Ride tab */
  var bbMap = null, bbMarkers = {}, bbFitDone = false;
  function bbPinIcon(o, fresh) {
    var bg = avColor(o.n);
    return window.L.divIcon({
      className: '', html: '<div class="bbpin' + (fresh ? '' : ' stale') + '" style="background:' + bg + '">🏍️</div>',
      iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -16]
    });
  }
  function bbCurrentLocs() {
    return (R.loc && typeof R.loc === 'object') ? Object.keys(R.loc).map(function (k) { return R.loc[k]; }).filter(function (o) { return o && typeof o === 'object' && o.lat != null; }) : [];
  }
  function bbFitNow() {
    if (!bbMap) return;
    var locs = bbCurrentLocs(), pts = locs.map(function (o) { return [o.lat, o.lng]; });
    if (!pts.length) return;
    bbFitDone = true;
    if (pts.length === 1) bbMap.setView(pts[0], 14); else bbMap.fitBounds(pts, { padding: [30, 30] });
  }
  function refreshBbMarkers() {
    if (!bbMap || !window.L) return;
    var locs = bbCurrentLocs(), seen = {}, pts = [];
    locs.forEach(function (o) {
      var fresh = Date.now() - (o.ts || 0) < 5 * 60000;
      seen[o.n] = 1;
      var ll = [o.lat, o.lng];
      pts.push(ll);
      if (bbMarkers[o.n]) {
        bbMarkers[o.n].setLatLng(ll).setIcon(bbPinIcon(o, fresh));
      } else {
        bbMarkers[o.n] = window.L.marker(ll, { icon: bbPinIcon(o, fresh) }).addTo(bbMap);
      }
      bbMarkers[o.n].setPopupContent('<b>' + esc(o.n) + '</b><br>' + (fresh ? 'Live' : 'Stale') + ' · ' + esc(timeAgo(o.ts || 0)));
    });
    Object.keys(bbMarkers).forEach(function (n) { if (!seen[n]) { bbMap.removeLayer(bbMarkers[n]); delete bbMarkers[n]; } });
    var st = $('rideMapStatus'); if (st) st.textContent = pts.length ? '' : 'No live rider pins yet. Tap "Share my location" to appear on the map.';
    var ltb = $('liveTrackBtn'); if (ltb) { ltb.textContent = '📡 Live Track: ' + (S.liveTrack ? 'ON' : 'OFF'); ltb.className = 'btn sm' + (S.liveTrack ? ' on' : ''); }
    if (S.liveTrack && pts.length) { bbFitNow(); }
    else if (!bbFitDone && pts.length) { bbFitNow(); }
  }
  function initRideMap() {
    if (bbMap || !window.L) return;
    var cv = $('rideCanvas'); if (!cv) return;
    bbMap = window.L.map('rideCanvas', { zoomControl: true });
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© OpenStreetMap'
    }).addTo(bbMap);
    bbMap.setView([3.139, 101.6869], 11);
    refreshBbMarkers();
    setTimeout(function () { if (bbMap) bbMap.invalidateSize(); }, 80);
  }
  function mountRideMap() {
    var host = $('rideMapHost'), slot = $('rideMapSlot');
    if (!host || !slot) return;
    if (host.parentNode !== slot) slot.appendChild(host);
    host.hidden = false;
    if (!window.L) { if (!host.querySelector('.maperr')) host.insertAdjacentHTML('afterbegin', '<p class="empty maperr">Map library didn\'t load. Check your internet connection.</p>'); return; }
    initRideMap();
    refreshBbMarkers();
    setTimeout(function () { if (bbMap) bbMap.invalidateSize(); }, 80);
  }
  function parkRideMap() {
    var host = $('rideMapHost');
    if (host && host.parentNode && host.parentNode !== document.body) { document.body.appendChild(host); host.hidden = true; }
  }
  function autoAud(m) {
    if (store.get('konvoi.radioauto') === '0' || !m.aud || !AUD_RE.test(m.aud)) return;
    try { var a = new Audio(m.aud); a.play().catch(function () { toast('Tekan ikon 🎙️ untuk dengar klip suara.'); }); } catch (e) {}
  }
  function pttStart() {
    if (!S.who) { toast('Pick your name first.'); return; }
    if (rec || S.pttDown) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Voice recording is not supported on this browser.'); return; }
    S.pttDown = true; radioStatus('Menunggu mikrofon…', 'busy');
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (!S.pttDown) { stream.getTracks().forEach(function (t) { t.stop(); }); radioStatus('Sedia'); return; }
      var types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      var mt = types.filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0] || '';
      rec = new MediaRecorder(stream, mt ? { mimeType: mt, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 });
      recChunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
      rec.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(recChunks, { type: rec.mimeType || 'audio/webm' });
        rec = null; clearTimeout(recTimer);
        if (blob.size < 2000) { radioStatus('Terlalu pendek. Tahan lebih lama.'); return; }
        var fr = new FileReader();
        fr.onload = function () {
          var d = fr.result;
          if (d.length > 220000) { radioStatus('Klip terlalu besar. Cuba lebih pendek.', 'err'); return; }
          sendChat('', { aud: d }); radioStatus('Dihantar ✓', 'ok');
          setTimeout(function () { radioStatus('Sedia'); }, 1200);
        };
        fr.readAsDataURL(blob);
      };
      rec.start(); beepTone(1500, 60); radioStatus('● Merakam…', 'rec');
      recTimer = setTimeout(pttStop, 15000);
    }).catch(function () { S.pttDown = false; radioStatus('Mikrofon tak dibenarkan', 'err'); });
  }
  function pttStop() {
    if (!S.pttDown && !rec) return;
    S.pttDown = false;
    if (rec && rec.state !== 'inactive') { beepTone(700, 60); rec.stop(); }
  }
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('[data-ptt]')) { e.preventDefault(); pttStart(); }
  });
  document.addEventListener('pointerup', function () { if (S.pttDown) pttStop(); });
  document.addEventListener('pointercancel', function () { if (S.pttDown) pttStop(); });
  document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('[data-ptt]')) e.preventDefault(); });

  /* new-message alerts when you are not looking at the chat */
  function beep() {
    try { var C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(c.currentTime + 0.12); setTimeout(function () { c.close(); }, 400); } catch (e) {}
  }
  function chatWatch() {
    if (!S.who || store.get(seenKey()) == null) return;
    var l = chatList(), last = l.length ? l[l.length - 1].ts : 0;
    if (S.notifTs == null) { S.notifTs = Math.max(+store.get(seenKey()) || 0, 0); }
    var me = String(S.who).toLowerCase();
    var fresh = l.filter(function (m) { return m.ts > S.notifTs && !m.s && m.n.toLowerCase() !== me; });
    S.notifTs = Math.max(S.notifTs, last);
    if (!fresh.length) return;
    var va = fresh.filter(function (m) { return m.aud && AUD_RE.test(m.aud); });
    if (va.length) { autoAud(va[va.length - 1]); if (S.radioOpen) paintRadioList(); }
    if (S.tab === 'chat' && !document.hidden) return;
    var m = fresh[fresh.length - 1], body = previewOf(m);
    toast('💬 ' + m.n + ': ' + body);
    try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
    beep();
    if (document.hidden && store.get('konvoi.notif') === '1' && window.Notification && Notification.permission === 'granted') {
      try { new Notification('Tripcrew · ' + m.n, { body: body, tag: 'tripcrew-chat' }); } catch (e) {}
    }
  }

  /* ---------- inline (per-item) edit ---------- */
  function rowEditModalHtml(r, d) {
    var did = ' data-did="' + d.id + '"';
    return '<div class="radio editmodal">' +
      '<div class="rcard" role="dialog" aria-modal="true" aria-label="Edit checkpoint">' +
      '<div class="rhead"><b>✎ Edit Checkpoint</b><button class="linkbtn" type="button" data-edclose="row:' + r.uid + '" aria-label="Close">✕</button></div>' +
      '<div class="fgrid" style="margin-top:14px">' +
      fld('Time', '<input type="time" class="ed" data-ed="row" data-id="' + r.uid + '"' + did + ' data-f="t" value="' + esc(r.t) + '">') +
      '<div class="full">' + fld('Activity', inp('row', r.uid, 'act', r.act, 'Activity', did)) + '</div>' +
      rowLocFields(r, did) +
      '<div class="full">' + fld('Backup activity', inp('row', r.uid, 'alt', r.alt, 'Backup', did)) + '</div>' +
      '<div class="full">' + fld('Comment / Distance (e.g. ~50 km)', '<textarea class="ed" data-ed="row" data-id="' + r.uid + '"' + did + ' data-f="note">' + esc(r.note) + '</textarea>') + '</div>' +
      '</div>' +
      '<div class="rowact" style="margin-top:14px"><button class="btn sm danger" type="button" data-rm="row" data-id="' + r.uid + '"' + did + '>Delete</button>' +
      '<button class="btn sign" type="button" data-edclose="row:' + r.uid + '" style="flex:1">Update Checkpoint</button></div>' +
      '</div></div>';
  }
  function dayHeadEditor(t, d) {
    return '<div class="erow" style="display:block;margin:14px 0"><div class="fgrid">' +
      fld('Label (e.g. Day 1)', inp('day', d.id, 'label', d.label, 'Label')) + fld('Weekday', inp('day', d.id, 'sub', d.sub, 'Weekday')) +
      fld('Date', '<input type="date" class="ed" data-ed="day" data-id="' + d.id + '" data-f="date" value="' + esc(d.date) + '">') + fld('Title', inp('day', d.id, 'title', d.title, 'Title')) +
      fld('Stay / Accommodation', inp('day', d.id, 'stay', d.stay, 'Stay')) + fld('Google Maps link', inp('day', d.id, 'gmap', d.gmap, 'https://')) +
      fld('Waze link', inp('day', d.id, 'waze', d.waze, 'https://')) + fld('Weather location', inp('day', d.id, 'wloc', d.wloc || '', dayPlace(t, d) || 'Town or city')) +
      '</div><div class="rowact" style="margin-top:10px"><button class="btn sm danger" type="button" data-rm="day" data-id="' + d.id + '">Delete this day</button><button class="btn sm sign" type="button" data-edclose="day:' + d.id + '">Done</button></div></div>';
  }
  var MEM_ROLES = ['', 'Road Captain', 'Sweeper', 'Navigator', 'Medic'];
  function roleSelectHtml(m) {
    return '<select class="ed" data-ed="mem" data-id="' + m.uid + '" data-f="role">' + MEM_ROLES.map(function (r) {
      return '<option value="' + esc(r) + '"' + (String(m.role || '') === r ? ' selected' : '') + '>' + (r || 'Rider (default)') + '</option>';
    }).join('') + '</select>';
  }
  function memEditor(m, inline) {
    return '<article class="member">' + fld('Name', inp('mem', m.uid, 'name', m.name, 'Name')) + fld('Role / Duty', roleSelectHtml(m)) + fld('Vehicle / Bike', inp('mem', m.uid, 'bike', m.bike, 'Vehicle / Bike')) +
      fld('Passenger / Pillion', inp('mem', m.uid, 'pillion', m.pillion, 'Passenger')) +
      fld('Full tank range (km)', '<input type="number" min="0" class="ed" data-ed="mem" data-id="' + m.uid + '" data-f="range" value="' + (m.range || '') + '" placeholder="e.g. 260">') +
      fld('Tank size (litre)', '<input type="number" min="0" step="0.1" class="ed" data-ed="mem" data-id="' + m.uid + '" data-f="tank" value="' + (m.tank || '') + '" placeholder="e.g. 4.2">') +
      fld('Fuel note', inp('mem', m.uid, 'fuel', m.fuel, 'e.g. Full tank 260km')) +
      '<div class="rowact"><button class="btn sm danger" type="button" data-rm="mem" data-id="' + m.uid + '">Delete member</button>' +
      (inline ? '<button class="btn sm sign" type="button" data-edclose="mem:' + m.uid + '">Done</button>' : '') + '</div></article>';
  }

  /* ---------- Ride tab: fuel cost, live location, SOS, checklist ---------- */
  var RIDE_CHECK = ['Tyre pressure checked', 'Engine oil OK', 'Chain cleaned & lubed', 'Brakes & lights work', 'Tank full', 'Phone charged + power bank', 'Helmet, gloves, jacket', 'Raincoat packed'];
  function tripKm(t) {
    var sum = 0;
    t.days.forEach(function (d) { d.rows.forEach(function (r) { var m = String(r.note || '').match(/(\d+(?:[.,]\d+)?)\s*km/i); if (m) sum += parseFloat(m[1].replace(',', '.')); }); });
    return sum;
  }
  function ridePrice() { return parseFloat(S.state[key('ride', 'price')]) || 0; }
  function fuelTotal(t, price) {
    var km = tripKm(t), tot = 0;
    t.members.forEach(function (m) { if (m.tank > 0 && m.range > 0) tot += km / (m.range / m.tank) * price; });
    return tot;
  }
  function fuelLine(t, d) {
    var lim = getLimiter(t), a = analyze(d, lim ? lim.range : 0), km = 0, stops = 0, worst = 0;
    d.rows.forEach(function (r) { if (isFuelStop(r)) stops++; });
    a.forEach(function (x) { km += x.km; if (x.cum > worst) worst = x.cum; });
    if (!km && !stops) return '';
    var warn = lim && lim.range && worst / lim.range >= .75 ? ' · <span class="pill ' + (worst >= lim.range ? 'red' : 'amber') + '">Longest leg ' + Math.round(worst) + ' km of ' + esc(lim.name) + "'s " + lim.range + ' km</span>' : '';
    return '<div class="small muted" style="margin-top:4px">⛽ ~' + Math.round(km) + ' km · ' + stops + ' fuel stop' + (stops === 1 ? '' : 's') + warn + '</div>';
  }
  function timeAgo(ts) {
    var m = Math.round((Date.now() - ts) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.floor(m / 60) + ' h ago';
  }
  function startShare() {
    if (!S.who) { toast('Pick your name first.'); return; }
    touchPresence();
    if (!navigator.geolocation) { toast('Location is not supported on this device.'); return; }
    S.lastLocSend = 0;
    sendSys('📍 ' + S.who + ' started sharing live location');
    S.watchId = navigator.geolocation.watchPosition(function (p) {
      var now = Date.now(); if (now - S.lastLocSend < 15000) return; S.lastLocSend = now;
      queueWrite('loc/' + fbKey(S.who), { n: S.who, lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), ts: now });
      if (S.tab === 'ride') rerenderSoft();
    }, function (err) {
      stopShare(true); render();
      toast(err && err.code === 1 ? 'Location permission denied.' : 'Could not get your location.');
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    render();
  }
  function stopShare(silent) {
    if (S.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(S.watchId);
    S.watchId = null;
    if (S.who) queueWrite('loc/' + fbKey(S.who), null);
    if (!silent) render();
  }
  function sendSOS() {
    if (!S.who) { toast('Pick your name first.'); return; }
    if (!confirm('Send an SOS with your location to the group chat?')) return;
    var go = function (link) { sendChat('🆘 SOS from ' + S.who + ' — need help.' + (link ? ' ' + link : '')); toast('SOS sent to chat.'); };
    if (!navigator.geolocation) { go(''); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      go('https://www.google.com/maps?q=' + p.coords.latitude.toFixed(5) + ',' + p.coords.longitude.toFixed(5));
    }, function () { go(''); }, { enableHighAccuracy: true, timeout: 10000 });
  }
  function viewRide(t) {
    var names = memberNames(t), me = S.who, price = ridePrice(), km = tripKm(t), tot = 0;
    var picker = names.length ? '<div class="who-bar" style="display:grid"><span><b>Who are you?</b></span><div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div></div>' : '<p class="muted small">Open the Chat tab and join with your name first.</p>';

    /* live location + live map (the actual Leaflet canvas is a persistent node moved into #rideMapSlot by mountRideMap()) */
    var sharing = S.watchId != null;
    var fm = fmPlayerHtml();
    var live = '<section class="panel"><h2>📍 Live location</h2>' +
      (me ? '<div class="links"><button class="btn sign" type="button" ' + (sharing ? 'data-locstop="1">Stop sharing' : 'data-locstart="1">Share my location') + '</button><span class="muted small" style="align-self:center">as <b>' + esc(me) + '</b></span></div>' : picker) +
      '<div id="rideMapSlot"></div>' +
      '<p class="muted small" style="margin:8px 0 0">Updates about every 15 seconds while this page stays open on your screen. Sharing stops when you close it.</p></section>';

    /* safety — compact SOS hero button */
    var hero = '<div class="ridehero">' +
      '<button class="btn sosbtn" type="button" data-sos="1">🆘 <span>Trigger SOS Alert</span></button>' +
      '</div>';
    var safety = '<section class="panel safetypanel">' + hero +
      '<div class="links" style="margin-top:4px"><a class="btn sm" href="tel:999">Call 999</a><a class="btn sm" href="tel:112">Call 112</a></div>' +
      '<p class="muted small" style="margin:8px 0 0">SOS posts your location link in the group chat so everyone sees it.</p></section>';
    return live + safety + fm;
  }

  function heroAct(a) {
    a = String(a || ''); var i = a.search(/[(,]/);
    if (i < 0) return { main: a.trim(), sub: '' };
    return { main: a.slice(0, i).trim(), sub: a.slice(i).replace(/^[,\s(]+/, '').replace(/\)\s*$/, '').trim() };
  }
  function nextBlock(label, t, act, nx) {
    var h = heroAct(act);
    return '<div class="next"><span class="hk">' + esc(label) + '</span><div class="ht num">' + esc(t || '—') + '</div><div class="hm">' + esc(h.main) + '</div>' +
      (h.sub ? '<div class="hs">📍 ' + esc(h.sub) + '</div>' : '') +
      (nx ? '<div class="hthen"><span class="hpill num">' + esc(nx.t || '—') + '</span><span class="hthen-t"><small>Then</small><span>' + esc(heroAct(nx.act).main) + '</span></span></div>' : '') + '</div>';
  }

  function viewRingkasan(t) {
    var days = t.days, nowInfo = liveInfo(t), ps = packStats(t), lim = getLimiter(t);
    var hero;
    if (!days.length) {
      hero = '<div><div class="count">0</div><div class="count-label">days</div></div><div class="next"><div class="t">' + esc(t.name) + '</div><div class="a">Blank trip. Tap <b>Edit</b> and open <b>Schedule</b> to add days and stops.</div></div>';
    } else if (nowInfo.mode === 'before') {
      var pend = nextPending(t);
      var cnt = '<div><div class="count">' + nowInfo.n + '</div><div class="count-label">days to go</div></div>';
      if (!pend) {
        hero = cnt + '<div class="next"><div class="k">All ticked</div><div class="t">All activities done</div><div class="a">Every schedule item has been ticked.</div></div>';
      } else {
        hero = cnt + nextBlock((pend.first ? 'Departs ' : 'Next up · ') + fmtDate(pend.day.date) + ' · ' + pend.day.label, pend.row.t, pend.row.act, pend.next && pend.next.r);
      }
    } else if (nowInfo.mode === 'live' && nowInfo.day.rows.some(function (r) { return !!S.state[key('d', nowInfo.day.id, r.uid)]; })) {
      var pl = nextPending(t);
      if (!pl) {
        hero = '<div><div class="count">✓</div><div class="count-label">All ticked</div></div><div class="next"><div class="k">Schedule complete</div><div class="t">All activities done</div><div class="a">Every schedule item has been ticked.</div></div>';
      } else {
        hero = '<div><div class="count">' + esc(pl.day.label) + '</div><div class="count-label">Up next</div></div>' +
          nextBlock(pl.day.label + (pl.day.date ? ' · ' + fmtDate(pl.day.date) : ''), pl.row.t, pl.row.act, pl.next && pl.next.r);
      }
    } else if (nowInfo.mode === 'live') {
      var cur = nowInfo.cur || nowInfo.next || nowInfo.day.rows[0];
      hero = '<div><div class="count">' + esc(nowInfo.day.label) + '</div><div class="count-label">' + (nowInfo.cur ? 'Happening now' : 'Up next') + '</div></div>' +
        nextBlock((nowInfo.cur ? 'Now' : 'Next') + ' · ' + nowInfo.day.label, cur ? cur.t : '—', cur ? cur.act : nowInfo.day.title, nowInfo.cur ? nowInfo.next : null);
    } else {
      hero = '<div><div class="count">✓</div><div class="count-label">Trip complete</div></div><div class="next"><div class="k">' + esc(t.name) + '</div><div class="t">Safe ride home</div><div class="a">Every day of this trip has passed.</div></div>';
    }

    var pillions = t.members.filter(function (m) { return /^with\b|^yes$/i.test(m.pillion); }).length;
    var bikeCount = t.members.filter(function (m) { return m.bike; }).length;
    var fuelStops = 0; days.forEach(function (d) { d.rows.forEach(function (r) { if (isFuelStop(r)) fuelStops++; }); });

    var finStats = financeStats(t);
    var finSub = finStats.spent > 0 ? ' · ' + money(finStats.spent) + ' spent' : '';
    var stats = '<section class="stats" aria-label="Trip summary">' +
      '<div class="stat"><b>' + days.length + '</b><span>Days · ' + (days[0] && days[0].date ? fmtDate(days[0].date) : '—') + '</span></div>' +
      '<div class="stat"><b>' + t.members.length + '</b><span>' + bikeCount + ' bikes · ' + pillions + ' pillion' + (pillions === 1 ? '' : 's') + '</span></div>' +
      '<div class="stat"><b>' + (ps.noMe ? '—' : ps.done + '/' + ps.total) + '</b><span>' + (ps.noMe ? 'Packing (pick name)' : 'Packed (' + esc(getActiveMember(t)) + ')') + '</span></div>' +
      '<div class="stat"><b class="money">' + money(finStats.bal) + '</b><span>Fund balance' + finSub + '</span></div></section>';

    var places = [];
    days.forEach(function (d) {
      var pl = dayPlace(t, d); if (pl) wxLoad(pl);
      if (d.stay && !places.some(function (x) { return x.stay === d.stay; })) places.push(d);
    });
    var wxA = wxAlerts(t);
    var shiftsHtml = wxA.shifts.map(function (s) {
      return '<div class="wx-shift"><span>⏰ Rain forecast — shift ' + esc(s.label) + ' start (' + esc(s.act) + ') from <b>' + esc(s.from) + '</b> to <b>' + esc(s.to) + '</b>?</span>' +
        '<span class="links"><button class="btn sm sign" type="button" data-shift="' + esc(s.dayId) + '|' + s.rowUid + '|' + esc(s.to) + '">Move to ' + esc(s.to) + '</button>' +
        '<button class="btn sm" type="button" data-shiftno="' + esc(s.dayId) + '|' + s.rowUid + '">Keep ' + esc(s.from) + '</button></span></div>';
    }).join('');
    var alertBox = wxA.list.length ? '<div class="wx-alert">' + wxA.list.map(function (x) { return '<div>' + esc(x) + '</div>'; }).join('') +
      (wxA.rain ? '<div><button class="btn sm" type="button" data-gotopack="rain">Open packing list →</button></div>' : '') + shiftsHtml + '</div>' : '';
    var stayList = places.length ? '<ul class="list">' + places.map(function (d) {
      return '<li><div class="grow"><b>' + esc(d.label) + '</b> — ' + esc(d.stay) + '</div><div class="links">' +
        (d.gmap ? '<a class="btn sm" href="' + esc(d.gmap) + '" target="_blank" rel="noopener">Google Maps</a>' : '') +
        (d.waze ? '<a class="btn sm" href="' + esc(d.waze) + '" target="_blank" rel="noopener">Waze</a>' : '') + '</div></li>';
    }).join('') + '</ul>' : '<p class="empty">No accommodation links yet.</p>';
    var wxCards = days.length ? '<div class="wxrow">' + days.map(function (d) {
      var pl = dayPlace(t, d), w = wxDay(pl, d.date), ws = WX[pl] && WX[pl].st;
      var town = pl ? pl.split(',').pop().trim() : '';
      var links = pl ? '<div class="wx-links">' + wxLinks(pl) + '</div>' : '';
      var head = '<div class="wx-h"><b>' + esc(d.label) + '</b><span>' + esc(fmtDate(d.date)) + '</span></div>' +
        (town ? '<div class="wx-pl">📍 ' + esc(town) + '</div>' : '');
      if (w) {
        var pop = Math.max(0, Math.min(100, +w.pop || 0));
        var cls = w.code >= 95 ? 'wx-storm' : (pop >= 50 || w.mm >= 5 || (w.code >= 51 && w.code <= 82)) ? 'wx-rain' : (w.code >= 2 && w.code <= 48) ? 'wx-cloud' : 'wx-sun';
        return '<div class="wxc ' + cls + '">' + head +
          '<div class="wx-main"><span class="wx-ic">' + WX_ICON(w.code) + '</span><div class="wx-t"><b>' + w.hi + '°</b><small>Low ' + w.lo + '°C</small></div></div>' +
          '<div class="wx-rain"><div class="wx-rb"><i style="width:' + pop + '%"></i></div><span>💧 ' + pop + '% rain' + (w.mm ? ' · ' + w.mm + ' mm' : '') + '</span></div>' +
          '<div class="wx-sub">' + (w.wind >= 15 ? '💨 ' + w.wind + ' km/h wind' : '') + '</div>' + links + '</div>';
      }
      var msg = !pl ? 'Add a town to Stay in Schedule to see forecast.' : d.date && dayDiff(d.date) > 15 ? 'Forecast opens 16 days before ride.' : ws === 'loading' ? 'Loading forecast…' : 'Forecast unavailable.';
      return '<div class="wxc wx-cloud">' + head + '<div class="wx-sub">' + esc(msg) + '</div>' + links + '</div>';
    }).join('') + '</div>' : '';
    var stays = '<section class="panel"><h2>Stay &amp; weather</h2>' + alertBox + wxCards + stayList + '</section>';

    var must = t.pack.filter(function (p) { return isMust(p.who) || isMust(p.note); });
    var active = getActiveMember(t);
    var mustBox = '<section class="panel"><h2>Must-bring items' + (active && active !== 'Shared' ? ' <span class="muted small">(' + esc(active) + ')</span>' : '') + '</h2>' + (must.length ? '<ul class="list">' + must.map(function (p) {
      var who = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who;
      var done = active ? isPackChecked(p.uid, active) : false;
      var cby = checkedByMembers(t, p.uid);
      return '<li class="rowlink"><a class="rowlink-a" href="#packing" data-goto="packing" data-packuid="' + p.uid + '"><span class="pill ' + (done ? 'ok' : 'red') + '">' + (done ? 'Packed' : 'Must') + '</span><div class="grow"><b>' + esc(p.item) + '</b>' + (who ? ' — ' + esc(who) : '') + (p.note ? ' <span class="muted small">(' + esc(p.note) + ')</span>' : '') + (cby.length ? ' <span class="muted small">· ✓ ' + esc(cby.join(', ')) + '</span>' : '') + '</div></a><span class="muted" aria-hidden="true">→</span></li>';
    }).join('') + '</ul>' : '<p class="empty">No items marked mandatory.</p>') + '</section>';

    var notes = t.notes.concat(t.packNotes);
    var noteBox = notes.length ? '<section class="panel"><h2>Convoy notes</h2><ul class="list">' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></section>' : '';

    var warnBox = t.warnings.length ? '<section class="panel" style="border-color:var(--red)"><h2>Import notes</h2><ul class="list">' + t.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></section>' : '';

    var titleRow = S.edit ? '<section class="panel">' + fld('Trip name', inp('trip', 'name', 'name', t.name, 'Trip name')) + '</section>' : '';

    /* dashboard cards */
    var limNote = lim ? ' · shortest tank ' + esc(lim.name) + ' (' + lim.range + ' km)' : '';
    var rideCard = '<section class="panel"><h2>🛣️ The ride</h2>' +
      '<div class="small muted">' + days.length + ' days · ' + (days[0] && days[0].date ? fmtDate(days[0].date) : 'date not set') + limNote + '</div>' +
      '<div class="rd-grid"><div><b>' + (Math.round(tripKm(t)) || '—') + '</b><span>km total</span></div>' +
      '<div><b>' + fuelStops + '</b><span>fuel stops</span></div>' +
      '<div><b>' + (ps.noMe ? '—' : ps.done + '/' + ps.total) + '</b><span>packed</span></div></div>' +
      '<div class="links" style="margin-top:12px"><button class="btn sm sign" type="button" data-goto="schedule">Open schedule →</button><button class="btn sm" type="button" data-recap="1">📸 Recap</button></div></section>';

    var names = memberNames(t), locs = (R && R.loc && typeof R.loc === 'object') ? R.loc : {}, msgs = chatList(), lastM = msgs[msgs.length - 1];
    var crewRow = names.length ? '<div class="crew">' + names.map(function (nm) {
      var l = locs[fbKey(nm)], fresh = l && Date.now() - (+l.ts || 0) < 300000;
      return '<div class="cm" data-goto="members"><span class="mav" style="background:' + avColor(nm) + '">' + esc(nm.charAt(0).toUpperCase()) + (fresh ? '<i class="ldot"></i>' : '') + '</span><span>' + esc(nm.split(' ')[0]) + '</span></div>';
    }).join('') + '</div>' : '<p class="empty">No riders yet.</p>';
    var peek = lastM ? '<div class="chat-peek" data-goto="chat"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">💬 <b>' + esc(lastM.n || 'Update') + ':</b> ' + esc(previewOf(lastM)) + '</span><span class="muted small">Chat →</span></div>' : '<div class="chat-peek" data-goto="chat"><span>💬 Open convoy chat</span><span class="muted small">→</span></div>';
    var crewCard = '<section class="panel"><h2>🏍️ Crew &amp; chat</h2>' + crewRow + peek + '</section>';

    var todayIso = isoToday(), tDay = days.filter(function (d) { return d.date === todayIso; })[0];
    var todayCard = '';
    if (tDay) {
      var trs = tDay.rows.filter(function (r) { return !S.state[key('d', tDay.id, r.uid)]; }).slice(0, 4);
      todayCard = '<section class="panel today"><h2>📍 Today · ' + esc(tDay.label) + '</h2>' +
        (trs.length ? '<ul class="list">' + trs.map(function (r) { return '<li><b class="num">' + esc(r.t || '—') + '</b><span class="grow">' + esc(shortAct(r.act)) + '</span></li>'; }).join('') + '</ul>' : '<p class="empty">All stops done for today ✓</p>') +
        '<div class="links" style="margin-top:8px"><button class="btn sm sign" type="button" data-goto="schedule">Full day →</button></div></section>';
    }
    return titleRow + warnBox + '<section class="hero" aria-label="Trip status">' + hero + '</section>' + todayCard + rideCard + crewCard + stays + mustBox + noteBox;
  }

  function liveInfo(t) {
    var days = t.days;
    if (!days.length || !days[0].date) return { mode: 'before', n: '—', first: null };
    var today = isoToday(), first = days[0].date, last = days[days.length - 1].date;
    if (today < first) return { mode: 'before', n: dayDiff(first), first: days[0].rows[0] || null };
    if (today > last) return { mode: 'after' };
    var day = days.filter(function (d) { return d.date === today; })[0] || days[0];
    var ms = mins(day.rows), now = new Date().getHours() * 60 + new Date().getMinutes();
    var cur = null, next = null;
    for (var i = 0; i < day.rows.length; i++) {
      if (ms[i] != null && ms[i] <= now) cur = day.rows[i];
      else if (ms[i] != null && ms[i] > now && !next) next = day.rows[i];
    }
    return { mode: 'live', day: day, cur: cur, next: next };
  }

  function nextPending(t) {
    var flat = [];
    t.days.forEach(function (d) { d.rows.forEach(function (r) { flat.push({ d: d, r: r }); }); });
    for (var i = 0; i < flat.length; i++) {
      if (!S.state[key('d', flat[i].d.id, flat[i].r.uid)]) {
        return { day: flat[i].d, row: flat[i].r, first: i === 0, next: flat[i + 1] || null };
      }
    }
    return null;
  }

  function viewJadual(t) {
    if (!t.days.length && !S.edit) return '<section class="panel"><p class="empty">No schedule in this trip yet. Tap <b>Edit</b> at the top to add Day 1.</p></section>';
    if (!t.days.length) return '<section class="panel"><p class="empty">No days yet.</p><div class="addbar"><button class="btn sign" type="button" data-add="day">+ Add Day 1</button></div></section>';
    var today = isoToday();
    if (!S.day || !t.days.some(function (d) { return d.id === S.day; })) {
      var m = t.days.filter(function (d) { return d.date === today; })[0];
      S.day = m ? m.id : t.days[0].id;
    }
    var d = t.days.filter(function (x) { return x.id === S.day; })[0] || t.days[0];
    var ms = mins(d.rows), now = new Date().getHours() * 60 + new Date().getMinutes(), isToday = d.date === today;
    var curIdx = -1;
    if (isToday) for (var i = 0; i < d.rows.length; i++) if (ms[i] != null && ms[i] <= now) curIdx = i;

    var chips = '<div class="daytabs" role="group" aria-label="Choose day">' + t.days.map(function (x) {
      return '<button class="chip" type="button" data-day="' + x.id + '" aria-pressed="' + (x.id === d.id) + '">' + esc(x.label) + (x.sub ? ' · ' + esc(x.sub) : '') + '</button>';
    }).join('') + (S.edit ? '<button class="chip" type="button" data-add="day">+ Add day</button>' : '') + '</div>';

    var did = ' data-did="' + d.id + '"';
    var openEdRow = null;
    var list = d.rows.map(function (r, idx) {
      var rk = 'row:' + r.uid, editing = S.edit || !!S.editKeys[rk];
      if (!S.edit && S.editKeys[rk]) { openEdRow = r; return ''; }
      if (editing) {
        return '<li class="erow">' + fld('Time', '<input type="time" class="ed" data-ed="row" data-id="' + r.uid + '"' + did + ' data-f="t" value="' + esc(r.t) + '">') +
          fld('Activity', inp('row', r.uid, 'act', r.act, 'Activity', did)) +
          rowLocFields(r, did) +
          '<div class="full">' + fld('Backup activity', inp('row', r.uid, 'alt', r.alt, 'Backup', did)) + '</div>' +
          '<div class="full">' + fld('Comment / Distance (e.g. ~50 km)', '<textarea class="ed" data-ed="row" data-id="' + r.uid + '"' + did + ' data-f="note">' + esc(r.note) + '</textarea>') + '</div>' +
          '<div class="rowact"><button class="btn sm danger" type="button" data-rm="row" data-id="' + r.uid + '"' + did + '>Delete</button></div></li>';
      }
      var k = key('d', d.id, r.uid), done = !!S.state[k], fuel = isFuelStop(r), cls = [done ? 'done' : '', idx === curIdx ? 'now' : '', fuel ? 'fuel' : ''].filter(Boolean).join(' ');
      return '<li class="' + cls + '"><div class="time">' + esc(r.t || '—') + '</div>' +
        '<input class="tick" type="checkbox" data-k="' + esc(k) + '"' + (done ? ' checked' : '') + ' aria-label="Mark ' + esc(r.act) + ' done">' +
        '<div><div class="act">' + esc(r.act) + ' <button class="pen" type="button" data-edopen="' + rk + '" aria-label="Edit activity">✎</button></div>' +
        (r.alt ? '<div class="alt">Backup: ' + esc(r.alt) + '</div>' : '') +
        (r.note ? '<div class="note">' + linkify(r.note) + '</div>' : '') + locBtns(r.loc, r.act, r.gmap, r.waze) + '</div></li>';
    }).join('');

    var dhKey = 'day:' + d.id, headEd = S.edit || !!S.editKeys[dhKey];
    var head = '<div class="dayhead"><div><h2>' + esc(d.title || (d.date ? 'Day ' + fmtDate(d.date) : d.label)) + (headEd ? '' : ' <button class="pen" type="button" data-edopen="' + dhKey + '" aria-label="Edit day">✎</button>') + '</h2>' +
      (d.stay ? '<div class="muted small">Stay: ' + esc(d.stay) + '</div>' : '') + fuelLine(t, d) + '</div>' +
      '<div class="links">' + (d.gmap ? '<a class="btn sm" href="' + esc(d.gmap) + '" target="_blank" rel="noopener">Google Maps</a>' : '') +
      (d.waze ? '<a class="btn sm" href="' + esc(d.waze) + '" target="_blank" rel="noopener">Waze</a>' : '') +
      (headEd ? '' : '<button class="btn sm" type="button" data-clear="' + d.id + '">Clear ticks</button>') + '</div></div>' +
      (headEd ? dayHeadEditor(t, d) : '');

    var openEdModal = openEdRow ? rowEditModalHtml(openEdRow, d) : '';
    return chips + '<section class="panel">' + head +
      (d.rows.length ? '<ul class="' + (S.edit ? 'elist' : 'tl') + '">' + list + '</ul>' : '<p class="empty">No activities for this day yet.</p>') +
      '<div class="addbar"><button class="btn sign" type="button" data-add="row"' + did + '>+ Add checkpoint</button></div></section>' + openEdModal;
  }

  function viewMinyak(t) {
    var lim = getLimiter(t), limit = lim ? lim.range : 0;
    var rWithRange = t.members.filter(function (m) { return m.range > 0; });

    var bar = '';
    if (rWithRange.length) {
      bar = '<div class="lim-bar">' +
        '<span>⚠️ <b>Fuel Gauge Benchmark:</b></span>' +
        '<select id="limSel" aria-label="Choose fuel gauge benchmark">' +
        rWithRange.map(function (m) {
          var sel = (lim && String(m.uid) === String(lim.uid)) ? ' selected' : '';
          return '<option value="' + m.uid + '"' + sel + '>' + esc(m.name) + ' (' + esc(m.bike || 'Vehicle') + ' · ' + m.range + ' km)</option>';
        }).join('') +
        '</select>' +
        '</div>';
    } else {
      bar = '<div class="lim-bar">No vehicle tank range data available. Add range in the Members tab.</div>';
    }

    var blocks = t.days.map(function (d) {
      var legs = analyze(d, limit);
      if (!legs.length) return '<section class="panel"><h2>' + esc(d.label) + '</h2><p class="empty">No distance info for this day.</p></section>';
      var total = legs.reduce(function (s, x) { return s + x.km; }, 0);
      var rows = legs.map(function (x) {
        var pct = limit ? Math.min(100, Math.round(x.ratio * 100)) : 0;
        var lv = level(x.ratio);
        var tag = x.ratio >= 1 ? ' <span class="pill red">Over limit!</span>' : x.ratio >= .75 ? ' <span class="pill amber">Must refuel</span>' : '';
        return '<div class="leg' + (x.fuel ? ' reset' : '') + '"><div class="where"><b>' + esc(x.t) + '</b> ' + esc(shortAct(x.act)) + tag +
          '<div class="small muted">+' + x.km + ' km' + (x.fuel ? ' · tank filled here' : '') + '</div></div>' +
          '<div class="meter ' + lv + '"><i style="width:' + pct + '%"></i></div>' +
          '<div class="val">' + x.cum + ' / ' + (limit || '?') + ' km</div></div>';
      }).join('');
      return '<section class="panel"><div class="dayhead"><h2>' + esc(d.label) + ' · ~' + Math.round(total) + ' km</h2><span class="small muted">Gauge resets at ⛽</span></div>' + rows + '</section>';
    }).join('');
    return bar + blocks;
  }

  function viewAhli(t) {
    var lim = getLimiter(t), max = t.members.reduce(function (m, x) { return Math.max(m, x.range); }, 0) || 400;
    var cards = t.members.map(function (m) {
      var mk = 'mem:' + m.uid;
      if (S.edit || S.editKeys[mk]) return memEditor(m, !S.edit);
      var pct = m.range ? Math.round(m.range / max * 100) : 0;
      var isLim = lim && String(m.uid) === String(lim.uid);
      var seen = lastSeenText(m.name);
      return '<article class="idcard">' +
        '<button class="pen idpen" type="button" data-edopen="' + mk + '" aria-label="Edit member">✎</button>' +
        '<div class="idtop">' +
        '<i class="av" style="background:' + avColor(m.name) + '">' + esc((m.name || '?').charAt(0).toUpperCase()) + '</i>' +
        '<div class="idwho"><b>' + esc(m.name) + '</b>' +
        '<span class="idbike">' + (m.bike ? '🏍️ ' + esc(m.bike) : 'No bike listed') + '</span></div>' +
        '<span class="idplate">' + (m.range ? m.range + ' KM' : '—') + '</span></div>' +
        '<div class="idmid">' +
        (m.role ? '<span class="idrole">' + esc(m.role) + '</span>' : '') +
        (m.pillion ? '<span class="pill">Pillion: ' + esc(m.pillion) + '</span>' : '') +
        (isLim ? '<span class="pill amber">Benchmark</span>' : '') + '</div>' +
        (seen ? '<div class="idseen">' + esc(seen) + '</div>' : '') +
        (m.range ? '<div class="meter ' + (isLim ? 'amber' : '') + '"><i style="width:' + pct + '%"></i></div>' : '') +
        (m.fuel ? '<div class="fuelnote">' + esc(m.fuel) + '</div>' : '') + '</article>';
    }).join('');
    return '<section class="panel"><h2>' + t.members.length + ' convoy members</h2>' +
      (t.members.length ? '<div class="members">' + cards + '</div>' : '<p class="empty">No member list yet.</p>') +
      '<div class="addbar"><button class="btn sign" type="button" data-add="mem">+ Add member</button></div></section>';
  }

  function renderCarrierDropdown(p, t) {
    var rawWho = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who;
    var whoStr = String(rawWho || '').trim();
    var mNames = memberNames(t);
    var isOpen = S.openCarrierMenu === String(p.uid);

    var selectedLower = whoStr ? whoStr.split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean) : [];
    var isAll = selectedLower.some(function (x) { return /^(semua|all|everyone)$/i.test(x); });

    var optsHtml = '';
    if (mNames.length) {
      optsHtml += '<label class="c-opt all-opt">' +
        '<input type="checkbox" data-copt="' + p.uid + '" value="Everyone"' + (isAll ? ' checked' : '') + '> Everyone' +
        '</label>';
      mNames.forEach(function (nm) {
        var checked = !isAll && selectedLower.indexOf(nm.toLowerCase()) !== -1;
        optsHtml += '<label class="c-opt">' +
          '<input type="checkbox" data-copt="' + p.uid + '" value="' + esc(nm) + '"' + (checked ? ' checked' : '') + '> ' + esc(nm) +
          '</label>';
      });
    }

    optsHtml += '<div class="c-custom">' +
      '<input type="text" placeholder="Note / Custom..." value="' + esc(whoStr) + '" data-ccustom="' + p.uid + '">' +
      '<button type="button" class="btn sm sign" data-capply="' + p.uid + '">OK</button>' +
      '</div>';

    var displayLabel = whoStr || '— Carrier —';
    var labelStyle = whoStr ? '' : 'color:var(--mute);font-weight:400;';

    return '<div class="c-drop">' +
      '<button type="button" class="c-btn" data-cdrop="' + p.uid + '" aria-expanded="' + isOpen + '">' +
        '<span style="' + labelStyle + '">' + esc(displayLabel) + '</span>' +
        '<span style="font-size:.7rem;opacity:.6">▼</span>' +
      '</button>' +
      '<div class="c-menu' + (isOpen ? ' open' : '') + '">' + optsHtml + '</div>' +
    '</div>';
  }

  function viewBarang(t) {
    var ps = packStats(t);
    var pct = ps.total ? Math.round(ps.done / ps.total * 100) : 0;
    var active = getActiveMember(t);
    var names = memberNames(t);

    var whoBar = '';
    if (names.length) {
      whoBar = '<div class="who-bar">' +
        '<span>👤 <b>I am:</b></span>' +
        '<select id="whoSel" aria-label="Choose your name for packing list">' +
        '<option value="">— Pick your name —</option>' +
        names.map(function (nm) {
          var sel = active && active.toLowerCase() === nm.toLowerCase() ? ' selected' : '';
          return '<option value="' + esc(nm) + '"' + sel + '>' + esc(nm) + '</option>';
        }).join('') +
        '</select>' +
        '<span class="small muted">' + (active ? 'Your ticks are private to your name and won’t overwrite others.' : 'Pick your name so your ticks don’t overwrite teammates.') + '</span>' +
        '</div>';
    }

    var filters = [['all', 'All (' + t.pack.length + ')'], ['todo', 'Not packed'], ['must', 'Mandatory'], ['mine', 'My items']]
      .map(function (f) { return '<button class="chip" type="button" data-filter="' + f[0] + '" aria-pressed="' + (S.filter === f[0]) + '">' + f[1] + '</button>'; }).join('');

    var rows = t.pack.filter(function (p) {
      var who = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who;
      var done = active ? isPackChecked(p.uid, active) : false;
      if (S.filter === 'todo') return !done;
      if (S.filter === 'must') return isMust(who) || isMust(p.note);
      if (S.filter === 'mine') {
        if (!active || active === 'Shared') return Boolean(who && !/semua|all|everyone|wajib|must/i.test(who));
        var wLow = String(who || '').toLowerCase();
        var aLow = active.toLowerCase();
        return wLow.indexOf(aLow) !== -1 || /semua|all|everyone/i.test(wLow);
      }
      return true;
    }).map(function (p) {
      var who = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who;
      var pk = 'pack:' + p.uid;
      if (S.edit || S.editKeys[pk]) {
        return '<li class="editrow"><span aria-hidden="true">☰</span><div class="it">' +
          inp('pack', p.uid, 'item', p.item, 'Item name') +
          inp('pack', p.uid, 'note', p.note, 'Comment') +
          '</div>' +
          renderCarrierDropdown(p, t) +
          '<button class="btn sm danger" type="button" data-rm="pack" data-id="' + p.uid + '">Delete</button>' +
          (S.edit ? '' : '<button class="btn sm sign" type="button" data-edclose="' + pk + '">Done</button>') + '</li>';
      }
      var done = active ? isPackChecked(p.uid, active) : false;
      var cby = checkedByMembers(t, p.uid);
      var must = isMust(who) || isMust(p.note);
      var tagsHtml = cby.length ? '<div class="who-tags"><span class="pill ok">✓ ' + esc(cby.join(', ')) + '</span></div>' : '';

      return '<li data-packuid="' + p.uid + '" class="' + (done ? 'done' : '') + '">' +
        '<input class="tick" type="checkbox" data-pm="' + p.uid + '"' + (done ? ' checked' : '') + (active ? '' : ' disabled title="Pick your name above first"') + ' aria-label="' + esc(p.item) + '">' +
        '<div class="it"><span>' + esc(p.item) + '</span>' + (must ? ' <span class="pill red">Must</span>' : '') +
        (p.note ? ' <span class="muted small">(' + esc(p.note) + ')</span>' : '') + ' <button class="pen" type="button" data-edopen="' + pk + '" aria-label="Edit item">✎</button>' + tagsHtml + '</div>' +
        renderCarrierDropdown(p, t) +
        '</li>';
    }).join('');

    return '<section class="panel"><div class="dayhead"><h2>' + esc(ps.label) + '</h2>' +
      (active ? '<button class="btn sm" type="button" data-clear="pack">Clear ' + esc(active) + '’s ticks</button>' : '') + '</div>' +
      whoBar +
      '<div class="meter" style="margin-bottom:14px"><i style="width:' + pct + '%"></i></div>' +
      '<div class="filters">' + filters + '</div>' +
      (rows ? '<ul class="pack">' + rows + '</ul>' : '<p class="empty">No items in this category.</p>') +
      '<div class="addbar"><button class="btn sign" type="button" data-add="pack">+ Add item</button></div></section>';
  }

  /* ---------- Kewangan ---------- */
  var money = function (n) { return 'RM ' + (Math.round((+n || 0) * 100) / 100).toFixed(2); };
  var round2 = function (n) { return Math.round((+n || 0) * 100) / 100; };
  function financeStats(t) {
    var exps = t.expenses || [], pays = t.payments || [];
    var fund = +t.fund || 0;
    var collected = pays.reduce(function (s, p) { return s + (+p.amount || 0); }, 0);
    var spent = exps.reduce(function (s, e) { return s + (+e.amount || 0); }, 0);
    return { fund: fund, collected: collected, spent: spent, bal: fund + collected - spent };
  }
  function viewKewangan(t) {
    var exps = t.expenses || [], pays = t.payments || [], names = memberNames(t);
    var st = financeStats(t), fund = st.fund, collected = st.collected, spent = st.spent, bal = st.bal;
    var perHead = names.length ? spent / names.length : 0;

    /* 1. Hero: fund balance + equation */
    var hero = '<section class="kw-hero">' +
      '<div class="kw-hero-top"><div><span class="kw-label">Trip fund balance</span>' +
      '<b class="kw-bal' + (bal < 0 ? ' neg' : '') + '">' + money(bal) + '</b></div>' +
      '<label class="kw-fund"><span class="kw-label">Initial fund (RM)</span>' +
      '<input class="ed num" type="number" step="0.01" min="0" data-fin="fund" value="' + (fund || '') + '" placeholder="0.00" aria-label="Initial fund"></label></div>' +
      '<div class="kw-eq">' +
      '<div><span>Initial</span><b>' + money(fund) + '</b></div><i>+</i>' +
      '<div><span>Collected · ' + pays.length + '</span><b>' + money(collected) + '</b></div><i>−</i>' +
      '<div><span>Spent · ' + exps.length + '</span><b>' + money(spent) + '</b></div>' +
      '<div class="kw-eq-side"><span>Cost / person · ' + names.length + '</span><b>' + money(perHead) + '</b></div>' +
      '</div></section>';

    /* 2. Members */
    var members = '';
    if (names.length) {
      members = '<div class="kw-card"><div class="kw-card-h"><h2>Members</h2><span class="small muted">Share ' + money(perHead) + ' each</span></div>' +
        names.map(function (n) {
          var paid = pays.filter(function (p) { return String(p.who).trim().toLowerCase() === n.toLowerCase(); })
            .reduce(function (s, p) { return s + (+p.amount || 0); }, 0);
          var diff = round2(paid - perHead);
          var status = diff > 0.009 ? '<span class="pill ok">Surplus ' + money(diff) + '</span>' :
                       diff < -0.009 ? '<span class="pill red">Owes ' + money(-diff) + '</span>' :
                       '<span class="pill ok">Settled</span>';
          var pct = perHead > 0 ? Math.min(100, Math.round(paid / perHead * 100)) : 0;
          return '<div class="kw-mem">' +
            '<div class="kw-mem-h"><span class="kw-av" aria-hidden="true">' + esc(String(n).charAt(0).toUpperCase()) + '</span>' +
            '<div class="kw-mem-name"><b>' + esc(n) + '</b><span>' + money(paid) + ' paid of ' + money(perHead) + '</span></div>' + status + '</div>' +
            '<div class="kw-bar' + (diff > -0.009 && perHead > 0 ? ' ok' : '') + '"><i style="width:' + pct + '%"></i></div>' +
            '<div class="kw-quick">' + [50, 100, 150, 200].map(function (v) {
              return '<button class="btn sm" type="button" data-quickpay="' + esc(n) + ':' + v + '">+RM' + v + '</button>';
            }).join('') +
            '<span class="kw-custom"><input class="num" type="number" step="0.01" min="0.01" placeholder="Custom" aria-label="Custom RM for ' + esc(n) + '">' +
            '<button class="btn sm sign" type="button" data-custompay="' + esc(n) + '">Add</button></span></div></div>';
        }).join('') + '</div>';
    }

    /* 3. Add forms (field names and data-finadd kept so handlers still work) */
    var colForm = '<form class="kw-form" data-finadd="pay">' +
      (names.length ? '<select name="who" aria-label="Member">' + names.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select>' :
        '<input type="text" name="who" placeholder="Member name" required aria-label="Member name">') +
      '<input class="num" type="number" step="0.01" min="0.01" name="amt" placeholder="RM" required aria-label="Amount">' +
      '<input class="wide" type="text" name="note" placeholder="Note (e.g. Homestay deposit)" aria-label="Note">' +
      '<button class="btn sign" type="submit">Collect</button></form>';
    var expForm = '<form class="kw-form" data-finadd="exp">' +
      '<input type="text" name="what" placeholder="What was paid (e.g. Homestay)" required aria-label="Expense description">' +
      '<input class="num" type="number" step="0.01" min="0.01" name="amt" placeholder="RM" required aria-label="Amount">' +
      '<input class="wide" type="text" name="by" placeholder="Paid by / note" aria-label="Paid by or note">' +
      '<button class="btn sign" type="submit">Add expense</button></form>';
    var addCard = '<div class="kw-card"><div class="kw-card-h"><h2>Add</h2></div>' +
      '<div class="kw-sec">Collect payment</div>' + colForm +
      '<div class="kw-sec">Add expense</div>' + expForm + '</div>';

    /* 4. Ledger */
    var list = [];
    pays.forEach(function (p) { list.push({ kind: 'pay', uid: p.uid, ts: +p.ts || 0, title: p.who, note: p.note, tk: 'who', nk: 'note', amt: +p.amount || 0 }); });
    exps.forEach(function (e) { list.push({ kind: 'exp', uid: e.uid, ts: +e.ts || 0, title: e.what, note: e.by, tk: 'what', nk: 'by', amt: -(+e.amount || 0) }); });
    list = list.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { return (a.ts - b.ts) || (a.i - b.i); });
    var run = fund;
    list.forEach(function (x) { run += x.amt; x.bal = run; });
    list.reverse();

    var rows = list.map(function (x) {
      var isPay = x.kind === 'pay', pre = isPay ? 'pay:' : 'exp:';
      if (S.edit) {
        return '<div class="kw-tx ' + x.kind + '"><div class="kw-tx-edit">' +
          '<input class="ed" data-fine="' + pre + x.uid + ':' + x.tk + '" value="' + esc(x.title || '') + '" placeholder="' + (isPay ? 'Name' : 'Description') + '">' +
          '<input class="ed num" type="number" step="0.01" data-fine="' + pre + x.uid + ':amount" value="' + Math.abs(x.amt) + '">' +
          '<input class="ed wide" data-fine="' + pre + x.uid + ':' + x.nk + '" value="' + esc(x.note || '') + '" placeholder="Note">' +
          '<button class="btn sm danger" type="button" data-finrm="' + pre + x.uid + '">Delete</button></div></div>';
      }
      return '<div class="kw-tx ' + x.kind + '"><span class="kw-dot" aria-hidden="true"></span>' +
        '<div class="kw-tx-main"><b>' + esc(x.title || 'Untitled') + '</b>' +
        '<span>' + (isPay ? 'Payment' : 'Expense') + (x.note ? ' · ' + esc(x.note) : '') + '</span></div>' +
        '<div class="kw-tx-amt">' + (isPay ? '+' : '−') + money(Math.abs(x.amt)) + '</div>' +
        '<div class="kw-tx-meta"><span class="kw-tx-bal">Balance ' + money(x.bal) + '</span>' +
        '<button class="btn sm danger" type="button" data-finrm="' + pre + x.uid + '" aria-label="Delete">Delete</button></div></div>';
    }).join('');
    var ledger = '<div class="kw-card"><div class="kw-card-h"><h2>Ledger</h2><span class="small muted">' + list.length + ' entries</span></div>' +
      (list.length ? rows : '<p class="empty">No transactions yet.</p>') + '</div>';

    var price = ridePrice(), km = tripKm(t), tot = 0;
    var fRows = t.members.map(function (m) {
      var has = m.tank > 0 && m.range > 0, lit = has && km ? km / (m.range / m.tank) : 0, rm = lit * price; tot += rm;
      return '<tr><td><b>' + esc(m.name) + '</b>' + (m.bike ? '<br><span class="muted small">' + esc(m.bike) + '</span>' : '') + '</td>' +
        '<td>' + (has ? m.tank + ' L / ' + m.range + ' km' : '<span class="muted">—</span>') + '</td>' +
        '<td class="num">' + (has && km ? lit.toFixed(1) + ' L' : '—') + '</td>' +
        '<td class="num"><b>' + (has && price && km ? money(rm) : '—') + '</b></td></tr>';
    }).join('');
    var fuelBox = '<section class="panel"><h2>⛽ Fuel cost</h2>' +
      '<div class="fin-pp" style="margin-bottom:10px"><span class="small muted">RON95 price (RM / litre)</span>' +
      '<input class="ed num" type="number" step="0.01" min="0" data-rideprice="1" value="' + (price || '') + '" placeholder="e.g. 2.05"></div>' +
      (t.members.length ? '<div class="scroll"><table class="fmt"><thead><tr><th>Rider</th><th>Tank</th><th>Est. fuel</th><th>Cost</th></tr></thead><tbody>' + fRows + '</tbody></table></div>' +
        '<p class="muted small" style="margin:8px 0 0">Route distance: <b>' + (km ? Math.round(km) + ' km' : 'not set') + '</b>' + (tot ? ' · Total crew fuel: <b>' + money(tot) + '</b>' : '') + '. Set each rider\'s tank size in Members.</p>' : '<p class="empty">No riders yet.</p>') +
      '</section>';

    return '<div class="kw-wrap">' + hero + '<div class="kw-grid">' + members + addCard + '</div>' + ledger + fuelBox + '</div>';
  }

  function viewFail() {
    var list = trips().map(function (x) {
      var meta = x.builtin ? 'Built-in trip' : (x.data.days.length + ' days · ' + x.data.members.length + ' riders');
      var del = S.confirmDel === x.id
        ? '<button class="btn sm danger" type="button" data-delok="' + esc(x.id) + '">Confirm delete</button><button class="btn sm" type="button" data-delno="1">Cancel</button>'
        : '<button class="btn sm danger" type="button" data-del="' + esc(x.id) + '">Delete</button>';
      return '<div class="tripitem"><div class="grow"><b>' + esc(x.name) + '</b><div class="small muted">' + meta + '</div></div>' +
        (x.id === S.tripId ? '<span class="pill ok">Active</span>' : '<button class="btn sm" type="button" data-open="' + esc(x.id) + '">Open</button>') +
        '<button class="btn sm" type="button" data-export-id="' + esc(x.id) + '">Export</button>' + del + '</div>';
    }).join('');

    var tpl = '<details><summary style="cursor:pointer;font-weight:600">Accepted Excel (.xlsx) format</summary>' +
      '<p class="small muted" style="margin:8px 0">Each worksheet is automatically detected from its column headers — sheet names are flexible:</p>' +
      '<div class="scroll"><table class="fmt"><thead><tr><th>Sheet type</th><th>Required columns</th><th>Optional</th></tr></thead><tbody>' +
      '<tr><td><b>Daily schedule</b><br><span class="muted">1 sheet per day</span></td><td><code>Time</code>, <code>Activity</code></td><td>Top rows: <code>Activity</code> (contains date e.g. <code>26 December 2026</code>), <code>Stay</code>, <code>Google Maps</code>, <code>Waze</code>. Columns: <code>Backup</code>, <code>Comment</code> (include distance like <code>~79 km</code> for fuel gauge).</td></tr>' +
      '<tr><td><b>Members</b></td><td><code>Name</code>, <code>Vehicle</code></td><td><code>Passenger</code>, <code>Full Tank Range</code> (e.g. <code>260KM Full tank</code>).</td></tr>' +
      '<tr><td><b>Packing list</b></td><td><code>Items</code></td><td><code>Carrier</code>, <code>Comment</code> (include <code>must</code> to highlight).</td></tr>' +
      '</tbody></table></div></details>';

    var resetBtn = S.edits.dec2026 ? ' <button class="btn sm" type="button" data-reset="1">Reset default trip</button>' : '';
    var syncBox = '<section class="panel"><h2>Live room sync (multi-user)</h2>' +
      '<p class="small" style="margin-top:0">Everyone who opens the same <b>room link</b> sees the exact same schedule, ticks, member names, and packing list in real time — no account or login needed.</p>' +
      '<div class="addbar">' +
      '<button class="btn sign" type="button" id="btnCopyRoom2">Copy room link to share</button>' +
      '<button class="btn" type="button" id="btnNewRoom">Start a fresh room</button>' +
      '</div>' +
      '<p class="small muted" style="margin-bottom:0">Current room ID: <code>' + esc(roomId) + '</code></p></section>';

    return syncBox + '<section class="panel"><h2>Create or import a trip</h2>' +
      '<div class="addbar" style="margin-bottom:12px"><button class="btn sign" type="button" data-new="1">+ Create blank trip</button> <button class="btn" type="button" data-export="1">Export current trip (.xlsx)</button>' + resetBtn + '</div>' +
      '<div class="drop" id="drop"><div><b>Drop an .xlsx file here</b> or choose a file from your device</div>' +
      '<button class="btn sign" type="button" id="pickBtn">Choose .xlsx file</button>' +
      '<span class="small muted">Parsed in your browser and synced live to everyone in this room.</span></div></section>' +
      '<section class="panel"><h2>Saved trips (' + trips().length + ')</h2>' + (list || '<p class="empty">No trips yet. Create a blank trip or import an Excel file above.</p>') + '</section>' +
      '<section class="panel">' + tpl + '</section>';
  }

  /* ---------- render & events ---------- */
  function rerenderSoft() {
    var ae = document.activeElement;
    if (ae && ae.closest && ae.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) {
      S.pendingRender = true;
      renderHeader();
      return;
    }
    S.pendingRender = false;
    var scrollEl = $('chatLog'), prevScroll = scrollEl ? scrollEl.scrollTop : 0, wasNearBottom = scrollEl ? (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 60) : true;
    render(true);
    var newScrollEl = $('chatLog');
    if (newScrollEl) {
      newScrollEl.scrollTop = wasNearBottom ? newScrollEl.scrollHeight : prevScroll;
    }
  }

  function render(noAnim) {
    renderHeader();
    var m = $('main');
    document.body.classList.toggle('chat-mode', S.tab === 'chat');
    if (!noAnim) { m.classList.remove('fade'); void m.offsetWidth; m.classList.add('fade'); }
    var rec = trip();
    if (!rec) {
      parkRideMap();
      m.innerHTML = viewFail();
      bindDrop();
      return;
    }
    var t = rec.data;
    if (S.tab !== 'ride') parkRideMap();
    if (S.tab === 'summary') m.innerHTML = viewRingkasan(t);
    else if (S.tab === 'schedule') m.innerHTML = viewJadual(t);
    else if (S.tab === 'chat') { m.innerHTML = viewChat(t); afterChatRender(); }
    else if (S.tab === 'members') m.innerHTML = viewAhli(t);
    else if (S.tab === 'packing') m.innerHTML = viewBarang(t);
    else if (S.tab === 'ride') { m.innerHTML = viewRide(t); mountRideMap(); }
    else if (S.tab === 'finance') m.innerHTML = viewKewangan(t);
    else { m.innerHTML = viewFail(); bindDrop(); }
    renderFmBar();
  }

  var toastTimer;
  function toast(msg, onUndo) {
    var el = $('toast');
    el.innerHTML = esc(msg) + (onUndo ? ' <button type="button" id="undoBtn">Undo</button>' : '');
    el.hidden = false;
    if (onUndo) $('undoBtn').onclick = function () { el.hidden = true; onUndo(); };
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.hidden = true; }, onUndo ? 6000 : 3200);
  }

  function importFile(file) {
    if (!file) return;
    if (!window.XLSX) { toast('Excel parser failed to load. Please check your connection.'); return; }
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        var sheets = {};
        wb.SheetNames.forEach(function (n) { sheets[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }); });
        var parsed = ensureIds(parseTrip(sheets, file.name));
        var id = 'u' + Date.now();
        S.imported.push({ id: id, name: parsed.name, data: parsed });
        saveTrips();
        writeTripSections(id, null, parsed);
        S.tripId = id; store.set('konvoi.trip', id); S.day = null; S.tab = 'summary'; store.set('konvoi.tab', 'summary');
        render();
        toast('Imported "' + parsed.name + '" (' + parsed.days.length + ' days, ' + parsed.members.length + ' riders) & synced live.');
      } catch (err) {
        toast('Could not read file: ' + (err && err.message ? err.message : err));
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function bindDrop() {
    var d = $('drop'), b = $('pickBtn'), c2 = $('btnCopyRoom2'), nr = $('btnNewRoom');
    if (c2) c2.onclick = copyShareLink;
    if (nr) nr.onclick = function () {
      var newRoom = 'trip-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
      roomId = newRoom;
      store.set('konvoi.room', roomId);
      S.outbox = {};
      saveOutbox();
      S.lastSyncTimeStr = '';
      ensureRoomInUrl(roomId);
      connectLiveSync();
      render();
      toast('Started fresh room (' + roomId + '). Copy the link to invite others!');
    };
    if (!d) return;
    b.onclick = function () { $('fileIn').click(); };
    d.ondragover = function (e) { e.preventDefault(); d.classList.add('over'); };
    d.ondragleave = function () { d.classList.remove('over'); };
    d.ondrop = function (e) { e.preventDefault(); d.classList.remove('over'); importFile(e.dataTransfer.files[0]); };
  }

  /* ---------- delegated interaction ---------- */
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.c-drop') && S.openCarrierMenu !== null) {
      S.openCarrierMenu = null;
      render();
      return;
    }

    var menu = $('menu'), menuBtn = $('btnMenu');
    if (menu && !menu.hidden && !e.target.closest('.menu-wrap')) {
      menu.hidden = true; if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    }
    var mBtn = e.target.closest('#btnMenu');
    if (mBtn && menu) {
      var open = menu.hidden; menu.hidden = !open; mBtn.setAttribute('aria-expanded', String(open));
      return;
    }
    if (e.target.closest('#menu .mi')) {
      if (menu) menu.hidden = true; if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    }

    var cdrop = e.target.closest('[data-cdrop]');
    if (cdrop) {
      var uid = cdrop.getAttribute('data-cdrop');
      S.openCarrierMenu = (S.openCarrierMenu === uid) ? null : uid;
      render();
      return;
    }

    var capply = e.target.closest('[data-capply]');
    if (capply) {
      var uid2 = capply.getAttribute('data-capply');
      var dropEl = capply.closest('.c-drop');
      var customIn = dropEl ? dropEl.querySelector('[data-ccustom]') : null;
      var val = customIn ? customIn.value.trim() : '';
      setState(key('w', uid2), val);
      S.openCarrierMenu = null;
      render();
      return;
    }

    var tab = e.target.closest('[data-tab]');
    if (tab) {
      S.tab = tab.getAttribute('data-tab');
      store.set('konvoi.tab', S.tab);
      ensureRoomInUrl(roomId);
      S.confirmDel = null;
      S.openCarrierMenu = null;
      render();
      window.scrollTo(0, 0);
      return;
    }

    var sh = e.target.closest('[data-shift]');
    if (sh) {
      var sp = sh.getAttribute('data-shift').split('|');
      mutate(function (d) { var dy = findDay(d, sp[0]); var r = dy && byUid(dy.rows, sp[1]); if (r) { r.t = sp[2]; sortDayRows(dy); } }, true, 'Start time moved to ' + sp[2]);
      return;
    }
    var shn = e.target.closest('[data-shiftno]');
    if (shn) { var snp = shn.getAttribute('data-shiftno').split('|'); setState(key('shiftsk', snp[0], snp[1]), 1); render(); return; }
    var gtp = e.target.closest('[data-gotopack]');
    if (gtp) { S.filter = 'all'; S.tab = 'packing'; store.set('konvoi.tab', 'packing'); render(); window.scrollTo(0, 0); return; }

    var gotoEl = e.target.closest('[data-goto]');
    if (gotoEl) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var dest = gotoEl.getAttribute('data-goto');
      var puid = gotoEl.getAttribute('data-packuid');
      S.tab = dest;
      if (puid != null) S.filter = 'all';
      store.set('konvoi.tab', S.tab);
      ensureRoomInUrl(roomId);
      S.confirmDel = null;
      S.openCarrierMenu = null;
      render();
      if (puid != null) {
        var target = document.querySelector('[data-packuid="' + puid + '"]');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        window.scrollTo(0, 0);
      }
      return;
    }

    var day = e.target.closest('[data-day]');
    if (day) { S.day = day.getAttribute('data-day'); render(); return; }

    var flt = e.target.closest('[data-filter]');
    if (flt) { S.filter = flt.getAttribute('data-filter'); render(); return; }

    var clr = e.target.closest('[data-clear]');
    if (clr) {
      var w = clr.getAttribute('data-clear');
      var t = trip().data;
      if (w === 'pack') {
        var active = getActiveMember(t);
        if (!active) return;
        t.pack.forEach(function (p) { setState(packMemberKey(p.uid, active), false); });
      } else {
        var d = t.days.filter(function (x) { return x.id === w; })[0];
        if (d) d.rows.forEach(function (r) { setState(key('d', d.id, r.uid), false); });
      }
      render(); toast('Ticks cleared.'); return;
    }

    var iam = e.target.closest('[data-iam]');
    if (iam) {
      S.who = iam.getAttribute('data-iam'); store.set('konvoi.who', S.who); S.chatSel = '';
      var wm = $('whoModal'); if (wm) wm.hidden = true;
      render(); return;
    }
    var cn = e.target.closest('[data-chatname]');
    if (cn) {
      var inpEl = $('chatName'); var nm = inpEl ? inpEl.value.trim().slice(0, 24) : '';
      if (!nm) { toast('Enter your name first.'); return; }
      S.who = nm; store.set('konvoi.who', S.who);
      var wm2 = $('whoModal'); if (wm2) wm2.hidden = true;
      render(); return;
    }
    var sw = e.target.closest('[data-switchme]');
    if (sw) { S.who = ''; store.set('konvoi.who', ''); S.chatSel = ''; cancelEdit(); render(); return; }
    var dmsg = e.target.closest('[data-delmsg]');
    if (dmsg) {
      var mid = dmsg.getAttribute('data-delmsg'), itm = chatList().filter(function (x) { return x.id === mid; })[0];
      if (!itm) return;
      var mine = itm.n.toLowerCase() === String(S.who || '').toLowerCase();
      if (!mine && !isAdmin()) return;
      if (!mine && !confirm('Delete ' + itm.n + "'s message?")) return;
      if (S.chatEdit === mid) cancelEdit();
      queueWrite('chat/' + mid, null);
      S.chatSel = ''; updateChat(); return;
    }
    var cch = e.target.closest('[data-clearchat]');
    if (cch) {
      if (!isAdmin()) return;
      if (!confirm('Clear all messages in this chat?')) return;
      cancelEdit(); S.chatSel = '';
      queueWrite('chat', null);
      updateChat(); return;
    }
    var emsg = e.target.closest('[data-editmsg]');
    if (emsg) {
      var eid = emsg.getAttribute('data-editmsg'), m = chatList().filter(function (x) { return x.id === eid; })[0];
      if (!m || m.n.toLowerCase() !== String(S.who || '').toLowerCase()) return;
      S.chatEdit = eid; S.chatSel = ''; updateChat();
      var ta = $('chatIn'); if (ta) { ta.value = m.t; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      return;
    }
    var ec = e.target.closest('[data-editcancel]');
    if (ec) { cancelEdit(); return; }
    var rmsg = e.target.closest('[data-replymsg]');
    if (rmsg) {
      S.chatReply = rmsg.getAttribute('data-replymsg'); S.chatSel = ''; updateChat();
      var ta3 = $('chatIn'); if (ta3) ta3.focus();
      return;
    }
    var rc = e.target.closest('[data-replycancel]');
    if (rc) { S.chatReply = ''; updateBars(); return; }
    var rxb = e.target.closest('[data-react]');
    if (rxb) {
      if (!S.who) return;
      var rp = rxb.getAttribute('data-react').split('|'), mid2 = rp[0], ri = +rp[1];
      var m2 = chatList().filter(function (x) { return x.id === mid2; })[0]; if (!m2) return;
      var meK = fbKey(S.who), cur = m2.x['k' + ri] && m2.x['k' + ri][meK];
      queueWrite('chat/' + mid2 + '/x/k' + ri + '/' + meK, cur ? null : 1);
      S.chatSel = ''; updateChat(); return;
    }
    var pnb = e.target.closest('[data-pin]');
    if (pnb) {
      if (!isAdmin()) return;
      var pm = chatList().filter(function (x) { return x.id === pnb.getAttribute('data-pin'); })[0]; if (!pm) return;
      queueWrite('pin', { id: pm.id, n: pm.n, t: previewOf(pm) });
      S.chatSel = ''; updateChat(); return;
    }
    if (e.target.closest('[data-unpin]')) { if (isAdmin()) { queueWrite('pin', null); updateChat(); } return; }
    if (e.target.closest('[data-chatimg]')) { var fi = $('chatImgIn'); if (fi) fi.click(); return; }
    if (e.target.closest('[data-chatloc]')) { sendLocMsg(); return; }
    if (e.target.closest('[data-locstart]')) { startShare(); return; }
    if (e.target.closest('[data-locstop]')) { stopShare(); toast('Stopped sharing location.'); return; }
    if (e.target.closest('[data-sos]')) { sendSOS(); return; }
    if (e.target.closest('[data-recap]')) { openRecap(); return; }
    if (e.target.closest('[data-recapclose]') || e.target.id === 'recap') { $('recap').hidden = true; return; }
    if (e.target.closest('[data-recapdl]')) { downloadRecap(); return; }
    if (e.target.closest('[data-recapshare]')) { shareRecap(); return; }
    var fmp = e.target.closest('[data-fmplay]');
    if (fmp) { fmPlay(fmp.getAttribute('data-fmplay'), fmp.getAttribute('data-fmname')); return; }
    if (e.target.closest('[data-fmbartoggle]')) { if (S.fmUrl) fmPlay(S.fmUrl, S.fmName || ''); return; }
    if (e.target.closest('[data-fmstop]')) { fmStop(); return; }
    if (e.target.closest('[data-fmadd]')) {
      var fn = $('fmNameIn'), fu = $('fmUrlIn');
      fmAdd(fn ? fn.value.trim() : '', fu ? fu.value.trim() : '');
      if (fn) fn.value = ''; if (fu) fu.value = '';
      return;
    }
    var fmd = e.target.closest('[data-fmdel]');
    if (fmd) { fmRemove(+fmd.getAttribute('data-fmdel')); return; }
    if (e.target.closest('[data-fitall]')) { bbFitNow(); return; }
    if (e.target.closest('[data-livetrack]')) { S.liveTrack = !S.liveTrack; refreshBbMarkers(); return; }
    if (e.target.closest('[data-radio]')) { openRadio(); return; }
    if (e.target.closest('[data-radioclose]') || e.target.id === 'radio') { pttStop(); S.radioOpen = false; $('radio').hidden = true; return; }
    if (e.target.closest('[data-chatbell]')) {
      var on = store.get('konvoi.notif') === '1';
      if (on) { store.set('konvoi.notif', '0'); render(); toast('Message alerts off.'); return; }
      if (!('Notification' in window)) { toast('Notifications not supported on this browser.'); return; }
      Notification.requestPermission().then(function (p) {
        store.set('konvoi.notif', p === 'granted' ? '1' : '0'); render();
        toast(p === 'granted' ? 'Message alerts on.' : 'Notifications blocked in browser settings.');
      });
      return;
    }
    var zm = e.target.closest('[data-zoom]');
    if (zm) { $('lbImg').src = zm.src; $('lightbox').hidden = false; return; }
    if (e.target.closest('[data-closezoom]')) { $('lightbox').hidden = true; return; }
    var etog = e.target.closest('[data-emojitoggle]');
    if (etog) { var ep = $('emoPanel'); if (ep) ep.hidden = !ep.hidden; return; }
    var em = e.target.closest('[data-emoji]');
    if (em) {
      var ta2 = $('chatIn');
      if (ta2) { ta2.value += em.getAttribute('data-emoji'); ta2.focus(); }
      return;
    }
    var msgEl = e.target.closest('[data-msg]');
    if (msgEl && !e.target.closest('a,button')) {
      var id2 = msgEl.getAttribute('data-msg');
      S.chatSel = (S.chatSel === id2) ? '' : id2; updateChat(); return;
    }
    if (S.chatSel && !e.target.closest('#chatLog')) { S.chatSel = ''; updateChat(); }

    var qp = e.target.closest('[data-quickpay]');
    if (qp) {
      touchPresence();
      var parts = qp.getAttribute('data-quickpay').split(':');
      mutate(function (d) { d.payments.push({ uid: nextUid(d.payments), who: parts[0], amount: +parts[1], note: '' }); }, true, 'Added RM ' + parts[1] + ' from ' + parts[0]);
      return;
    }
    var cp = e.target.closest('[data-custompay]');
    if (cp) {
      touchPresence();
      var who = cp.getAttribute('data-custompay'), box = cp.parentNode.querySelector('input'), amt = round2(parseFloat(box && box.value));
      if (!(amt > 0)) { toast('Enter an amount first.'); if (box) box.focus(); return; }
      mutate(function (d) { d.payments.push({ uid: nextUid(d.payments), who: who, amount: amt, note: '' }); }, true, 'Added ' + money(amt) + ' from ' + who);
      return;
    }
    var frm = e.target.closest('[data-finrm]');
    if (frm) {
      touchPresence();
      var fp = frm.getAttribute('data-finrm').split(':');
      mutate(function (d) {
        if (fp[0] === 'pay') d.payments = d.payments.filter(function (x) { return String(x.uid) !== fp[1]; });
        else d.expenses = d.expenses.filter(function (x) { return String(x.uid) !== fp[1]; });
      }, true, 'Deleted');
      return;
    }

    var nw = e.target.closest('[data-new]');
    if (nw) {
      var id = 'u' + Date.now();
      var blank = ensureIds({ name: 'New trip', limiterUid: null, days: [{ id: 'd1', name: 'Day 1', label: 'Day 1', sub: '', date: '', title: '', stay: '', gmap: '', waze: '', rows: [] }], members: [], notes: [], pack: [], packNotes: [], warnings: [] });
      S.imported.push({ id: id, name: blank.name, data: blank }); saveTrips();
      writeTripSections(id, null, blank);
      S.tripId = id; store.set('konvoi.trip', id); S.day = 'd1'; S.edit = true; $('btnEdit').setAttribute('aria-pressed', 'true');
      S.tab = 'summary'; store.set('konvoi.tab', 'summary'); render(); toast('Blank trip created & synced live.'); return;
    }

    var expBtn = e.target.closest('[data-export]');
    if (expBtn) { exportExcel(trip().data); return; }

    var expId = e.target.closest('[data-export-id]');
    if (expId) {
      var target = trips().filter(function (x) { return x.id === expId.getAttribute('data-export-id'); })[0];
      if (target) exportExcel(target.data);
      return;
    }

    var eo = e.target.closest('[data-edopen]');
    if (eo) { S.editKeys[eo.getAttribute('data-edopen')] = 1; render(); return; }
    var ec2 = e.target.closest('[data-edclose]');
    if (ec2) { delete S.editKeys[ec2.getAttribute('data-edclose')]; render(); return; }

    var add = e.target.closest('[data-add]');
    if (add) {
      var k = add.getAttribute('data-add'), did = add.getAttribute('data-did');
      if (k === 'day') {
        var newId;
        mutate(function (d) { newId = 'd' + (d.days.length + 1); d.days.push({ id: newId, name: 'Day ' + (d.days.length + 1), label: 'Day ' + (d.days.length + 1), sub: '', date: '', title: '', stay: '', gmap: '', waze: '', rows: [] }); }, false);
        S.day = newId; S.editKeys['day:' + newId] = 1; render();
      } else if (k === 'row') {
        var newUid;
        mutate(function (d) { var dy = findDay(d, did); newUid = nextUid(dy.rows); dy.rows.push({ uid: newUid, t: '', act: '', alt: '', note: '' }); }, false);
        S.editKeys['row:' + newUid] = 1; render();
      } else if (k === 'mem') {
        var newMem;
        mutate(function (d) { newMem = nextUid(d.members); d.members.push({ uid: newMem, name: '', bike: '', pillion: '', fuel: '', range: 0 }); }, false);
        S.editKeys['mem:' + newMem] = 1; render();
      } else if (k === 'pack') {
        var newPack;
        mutate(function (d) { newPack = nextUid(d.pack); d.pack.push({ uid: newPack, item: '', who: '', note: '' }); }, false);
        S.editKeys['pack:' + newPack] = 1; render();
      }
      return;
    }

    var rm = e.target.closest('[data-rm]');
    if (rm) {
      var k2 = rm.getAttribute('data-rm'), id = rm.getAttribute('data-id'), did2 = rm.getAttribute('data-did');
      mutate(function (d) {
        if (k2 === 'day') { d.days = d.days.filter(function (x) { return x.id !== id; }); if (S.day === id) S.day = null; }
        else if (k2 === 'row') { var dy = findDay(d, did2); dy.rows = dy.rows.filter(function (x) { return String(x.uid) !== id; }); }
        else if (k2 === 'mem') d.members = d.members.filter(function (x) { return String(x.uid) !== id; });
        else if (k2 === 'pack') d.pack = d.pack.filter(function (x) { return String(x.uid) !== id; });
      }, true, 'Deleted');
      return;
    }

    var opn = e.target.closest('[data-open]');
    if (opn) { S.tripId = opn.getAttribute('data-open'); store.set('konvoi.trip', S.tripId); S.day = null; S.tab = 'summary'; store.set('konvoi.tab', 'summary'); render(); return; }

    var del = e.target.closest('[data-del]');
    if (del) { S.confirmDel = del.getAttribute('data-del'); render(); return; }
    if (e.target.closest('[data-delno]')) { S.confirmDel = null; render(); return; }
    var delok = e.target.closest('[data-delok]');
    if (delok) {
      var id = delok.getAttribute('data-delok');
      if (id === 'dec2026') {
        S.hideSample = true; store.set('konvoi.hideSample', '1'); delete S.edits.dec2026; store.set('konvoi.edits', JSON.stringify(S.edits));
        queueWrite('meta/hideSample', true);
        queueWrite('trips/dec2026', null);
      } else {
        S.imported = S.imported.filter(function (x) { return x.id !== id; }); saveTrips();
        queueWrite('trips/' + id, null);
      }
      if (S.tripId === id) { var nx = trips()[0]; S.tripId = nx ? nx.id : ''; store.set('konvoi.trip', S.tripId); S.day = null; }
      S.confirmDel = null; render(); toast('Trip deleted.'); return;
    }

    if (e.target.closest('[data-reset]')) {
      S.hideSample = false; store.set('konvoi.hideSample', '0'); delete S.edits.dec2026; store.set('konvoi.edits', JSON.stringify(S.edits));
      queueWrite('meta/hideSample', null);
      queueWrite('trips/dec2026', null);
      S.tripId = 'dec2026'; store.set('konvoi.trip', 'dec2026'); S.day = null; render(); toast('Default trip restored.');
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.matches('[data-radioauto]')) { store.set('konvoi.radioauto', e.target.checked ? '1' : '0'); return; }
    if (e.target.id === 'chatImgIn') {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      toast('Preparing photo…');
      compressImg(f, function (d) {
        if (!d) { toast('Photo is too large to send.'); return; }
        sendChat('', { img: d });
      });
      return;
    }
    var copt = e.target.closest('[data-copt]');
    if (copt) {
      var uid = copt.getAttribute('data-copt');
      var val = copt.value;
      var isAllOpt = val === 'Everyone';
      var t = trip().data;
      var mNames = memberNames(t);
      var rawWho = S.state[key('w', uid)] != null ? S.state[key('w', uid)] : (byUid(t.pack, uid) || {}).who;
      var curList = rawWho ? String(rawWho).split(',').map(function (s) { return s.trim(); }).filter(Boolean) : [];

      var nextList = [];
      if (isAllOpt) {
        nextList = copt.checked ? ['Everyone'] : [];
      } else {
        curList = curList.filter(function (x) { return !/^(semua|all|everyone)$/i.test(x); });
        var idx = curList.findIndex(function (x) { return x.toLowerCase() === val.toLowerCase(); });
        if (copt.checked && idx === -1) curList.push(val);
        if (!copt.checked && idx !== -1) curList.splice(idx, 1);

        if (mNames.length > 0 && curList.length >= mNames.length) {
          nextList = ['Everyone'];
        } else {
          nextList = curList;
        }
      }

      setState(key('w', uid), nextList.join(', '));
      S.openCarrierMenu = uid;
      render();
      return;
    }

    var pm = e.target.getAttribute('data-pm');
    if (pm != null) {
      var active = getActiveMember(trip().data);
      if (!active) { e.target.checked = false; toast('Pick your name above first.'); return; }
      setState(packMemberKey(pm, active), e.target.checked); if (e.target.checked) touchPresence();
      render();
      return;
    }

    var k = e.target.getAttribute('data-k');
    if (k) { setState(k, e.target.checked); if (e.target.checked) touchPresence(); render(); return; }

    var w = e.target.getAttribute('data-w');
    if (w) { setState(w, e.target.value.trim()); render(); return; }

    if (e.target.id === 'whoSel') {
      S.who = e.target.value;
      store.set('konvoi.who', S.who);
      render();
      return;
    }

    if (e.target.id === 'limSel') {
      var val = e.target.value;
      setState(key('lim', 'uid'), val);
      render();
      return;
    }

    if (e.target.id === 'tripSel') {
      S.tripId = e.target.value;
      store.set('konvoi.trip', S.tripId);
      S.day = null;
      render();
      return;
    }
    if (e.target.id === 'fileIn') { importFile(e.target.files[0]); e.target.value = ''; }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('[data-ccustom]')) {
      e.preventDefault();
      var uid = e.target.getAttribute('data-ccustom');
      setState(key('w', uid), e.target.value.trim());
      S.openCarrierMenu = null;
      render();
    }
    if (e.key === 'Enter' && e.target.id === 'chatName') { e.preventDefault(); var b = document.querySelector('[data-chatname]'); if (b) b.click(); }
    if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'chatIn') { e.preventDefault(); var f = $('chatForm'); if (f) f.requestSubmit(); }
    if (e.key === 'Escape' && S.chatEdit) { cancelEdit(); }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id === 'chatForm') {
      e.preventDefault();
      var ta = $('chatIn'); if (!ta || !S.who) return;
      var txt = ta.value.trim(); if (!txt) return;
      ta.value = ''; ta.style.height = '';
      if (S.chatEdit) {
        var eid = S.chatEdit; S.chatEdit = '';
        queueWrite('chat/' + eid + '/t', txt.slice(0, 1000));
        queueWrite('chat/' + eid + '/e', 1);
        updateChat();
        return;
      }
      sendChat(txt);
      return;
    }
    var fa = e.target.getAttribute('data-finadd');
    if (!fa) return;
    touchPresence();
    e.preventDefault();
    var fd = new FormData(e.target), amt = round2(parseFloat(fd.get('amt')));
    if (!(amt > 0)) return;
    if (fa === 'pay') {
      var who = String(fd.get('who') || '').trim(), note = String(fd.get('note') || '').trim();
      if (!who) return;
      mutate(function (d) { d.payments.push({ uid: nextUid(d.payments), who: who, amount: amt, note: note }); }, true, 'Collected ' + money(amt) + ' from ' + who);
    } else {
      var what = String(fd.get('what') || '').trim(), by = String(fd.get('by') || '').trim();
      if (!what) return;
      mutate(function (d) { d.expenses.push({ uid: nextUid(d.expenses), what: what, amount: amt, by: by }); }, true, 'Added expense ' + money(amt));
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'fmSearchIn') { S.fmSearch = e.target.value; updateFmGroups(); return; }
    if (e.target.id === 'fmVolIn') {
      S.fmVol = +e.target.value; store.set('konvoi.fmvol', String(S.fmVol));
      var a = $('fmAudio'); if (a) a.volume = S.fmVol / 100;
      return;
    }
    if (e.target.id === 'chatIn') { noteTyping(); return; }
    var el = e.target;
    var fin = el.getAttribute('data-fin');
    if (fin === 'fund') {
      var v = Math.max(0, round2(parseFloat(el.value) || 0));
      mutate(function (d) { d.fund = v; }, false);
      return;
    }
    var fine = el.getAttribute('data-fine');
    if (fine) {
      var p = fine.split(':');
      mutate(function (d) {
        var list = p[0] === 'pay' ? d.payments : d.expenses;
        var row = byUid(list, p[1]); if (!row) return;
        row[p[2]] = p[2] === 'amount' ? round2(parseFloat(el.value) || 0) : el.value;
      }, false);
      return;
    }
    var rideP = el.getAttribute('data-rideprice');
    if (rideP) {
      setState(key('ride', 'price'), Math.max(0, round2(parseFloat(el.value) || 0)));
      return;
    }
    var ed = el.getAttribute('data-ed');
    if (!ed) return;
    var id = el.getAttribute('data-id'), f = el.getAttribute('data-f'), did = el.getAttribute('data-did'), v = el.value;
    mutate(function (d) {
      if (ed === 'trip') d.name = v.trim() || 'Trip';
      else if (ed === 'day') { var dy = findDay(d, id); if (dy) dy[f] = v; }
      else if (ed === 'row') { var dy2 = findDay(d, did), r = dy2 && byUid(dy2.rows, id); if (r) { r[f] = v; if (f === 't') sortDayRows(dy2); } }
      else if (ed === 'mem') { var m = byUid(d.members, id); if (m) m[f] = (f === 'range' || f === 'tank') ? Math.max(0, +v || 0) : v; }
      else if (ed === 'pack') { var p = byUid(d.pack, id); if (p) p[f] = v; }
    }, false);
  });

  document.addEventListener('focusout', function (e) {
    if (e.target && e.target.id === 'chatIn') clearTyping();
    if (e.target && e.target.matches('[data-fin],[data-fine],[data-rideprice]')) { S.pendingRender = false; render(); return; }
    if (e.target && e.target.matches && e.target.matches('[data-ed="row"][data-f="t"]')) { S.pendingRender = false; render(); return; }
    if (S.pendingRender) {
      setTimeout(function () {
        var ae = document.activeElement;
        if (!ae || !ae.closest || !ae.closest('#main') || !/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) {
          S.pendingRender = false;
          render();
        }
      }, 60);
    }
  });

  $('btnEdit').onclick = function () {
    S.edit = !S.edit;
    S.openCarrierMenu = null;
    $('btnEdit').setAttribute('aria-pressed', String(S.edit));
    $('btnEditTxt').textContent = S.edit ? 'Done' : 'Edit all';
    render();
  };
  $('btnImport').onclick = function () { $('fileIn').click(); };
  $('btnShareLink').onclick = copyShareLink;
  $('btnSyncNow').onclick = forceSyncNow;

  window.addEventListener('hashchange', function () {
    var h = parseHash();
    var changed = false;
    if (h.room && h.room !== roomId) {
      roomId = h.room;
      store.set('konvoi.room', roomId);
      S.lastSyncTimeStr = '';
      connectLiveSync();
      changed = true;
    }
    if (h.tab && TABS.some(function (t) { return t[0] === h.tab; }) && h.tab !== S.tab) {
      S.tab = h.tab;
      store.set('konvoi.tab', S.tab);
      changed = true;
    }
    if (changed) render();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      if (S.tab === 'chat') markChatSeen();
      updateTitle();
      if (!S.es || S.es.readyState === 2) openStream();
      pullOnce().then(function () { return flush(); }).catch(function () {});
    }
  });
  window.addEventListener('online', function () {
    if (!S.es || S.es.readyState === 2) openStream();
    pullOnce().then(function () { return flush(); }).catch(function () {});
  });
  window.addEventListener('offline', function () {
    S.online = false;
    renderHeader();
  });
  setInterval(function () {
    if (document.visibilityState === 'visible') {
      if (!S.es || S.es.readyState === 2) openStream();
      pullOnce().catch(function () {});
    }
  }, 60000);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fitChat);
  window.addEventListener('resize', fitChat);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(function () {});
  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; $('btnInstall').hidden = false; });
  window.addEventListener('appinstalled', function () { deferredInstall = null; $('btnInstall').hidden = true; toast('Tripcrew installed'); });
  $('btnInstall').onclick = function () {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall.userChoice.then(function () { deferredInstall = null; $('btnInstall').hidden = true; });
  };

  function openWhoModal() {
    var tr = trip(), names = tr ? memberNames(tr.data) : [];
    var m = $('whoModal'), c = $('whoCard'); if (!m || !c) return;
    m.hidden = false;
    c.innerHTML = '<h2 id="whoTitle">Who are you?</h2>' +
      '<p class="muted small" style="margin:6px 0 14px">Pick your name so your packing ticks and chat messages are yours.</p>' +
      (names.length ? '<div class="links" style="margin-bottom:12px">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="chat-name"><input class="ed" id="chatName" type="text" maxlength="24" placeholder="' + (names.length ? 'Or type another name' : 'Your name') + '" aria-label="Your name"><button class="btn sm sign" type="button" data-chatname="1">Join</button></div>';
  }
  S.fmVol = store.get('konvoi.fmvol') == null ? 100 : +store.get('konvoi.fmvol');
  if (!S.who) openWhoModal();
  render();
  connectLiveSync();
})();