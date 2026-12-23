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
      /* ---------- crisp SVG line icon library (no 2D cartoon emojis) ---------- */
      var ICONS = {
        mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3M8 22h8"/>',
        bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
        bellOff: '<path d="M13.73 21a2 2 0 0 1-3.46 0M18.63 13A17.89 17.89 0 0 1 18 8M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14M18 8a6 6 0 0 0-9.33-5M1 1l22 22"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
        pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
        pushpin: '<path d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
        smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
        send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
        reply: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
        edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
        trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
        check: '<polyline points="20 6 9 17 4 12"/>',
        checkDouble: '<path d="M18 6L7 17l-5-5"/><path d="M22 10l-7.5 7.5L13 16"/>',
        x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
        plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
        fuel: '<path d="M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15"/><path d="M4 20h11M14 9h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V9l-2.5-2.5M7.5 8h4"/>',
        alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
        tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
        user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
        bed: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
        sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
        cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
        cloudSun: '<path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M19.07 4.93l-1.41 1.41M15.947 12.65a4 4 0 0 0-5.925-4.128M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/>',
        cloudRain: '<path d="M16 13v8M8 13v8M12 15v8M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/>',
        zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
        wind: '<path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"/>',
        droplet: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
        thermometer: '<path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z"/>',
        fog: '<path d="M4 14h16M4 18h12M6 10a6 6 0 0 1 12 0"/>',
        snow: '<path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="12" y1="20" x2="12.01" y2="20"/><line x1="16" y1="16" x2="16.01" y2="16"/>',
        camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
        download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
        share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
        refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>',
        radio: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
        play: '<polygon points="6 4 20 12 6 20 6 4"/>',
        pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
        stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
        volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"/>',
        search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
        calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
        list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
        message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
        compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
        arrowDown: '<polyline points="6 9 12 15 18 9"/>',
        arrowUpRight: '<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>',
        coffee: '<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>',
        wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4z"/>',
        note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
        bag: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
        route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
        shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
        phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>'
      };
      function ic(name, cls) {
        return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
      }

      /* ---------- unified modal popup system ---------- */
      var M_HANDLER = null;
      function closeModal() {
        var m = $('appModal'), c = $('appModalCard');
        if (m) m.hidden = true;
        if (c) c.innerHTML = '';
        M_HANDLER = null;
      }
      function openModal(cfg) {
        var m = $('appModal'), c = $('appModalCard');
        if (!m || !c) return;
        M_HANDLER = cfg;
        var delBtn = cfg.onDelete ? '<button class="btn sm danger" type="button" data-modaldel="1">' + ic('trash', 'sm') + ' ' + esc(cfg.delLabel || 'Delete') + '</button>' : '';
        c.innerHTML =
          '<form id="appModalForm" autocomplete="off">' +
          '<div class="modal-head">' +
            '<span class="modal-head-ico">' + ic(cfg.icon || 'plus') + '</span>' +
            '<h3>' + esc(cfg.title || 'Add') + '</h3>' +
            '<button class="modal-close" type="button" data-modalclose="1" aria-label="Close">' + ic('x', 'sm') + '</button>' +
          '</div>' +
          '<div class="modal-body">' + cfg.body + '</div>' +
          '<div class="modal-foot">' + delBtn + '<span class="spacer"></span>' +
            '<button class="btn sm" type="button" data-modalclose="1">Cancel</button>' +
            '<button class="btn sm sign" type="submit">' + esc(cfg.saveLabel || 'Save') + '</button>' +
          '</div></form>';
        m.hidden = false;
        setTimeout(function () {
          var f = c.querySelector('input:not([type=checkbox]):not([type=hidden]), select, textarea');
          if (f && f.focus) f.focus();
        }, 40);
      }
      document.addEventListener('click', function (e) {
        if (e.target && e.target.id === 'appModal') { closeModal(); return; }
        if (e.target.closest && e.target.closest('[data-modalclose]')) { closeModal(); return; }
        if (e.target.closest && e.target.closest('[data-modaldel]')) {
          if (M_HANDLER && M_HANDLER.onDelete) { var fn = M_HANDLER.onDelete; closeModal(); fn(); }
          return;
        }
        var mp = e.target.closest && e.target.closest('[data-mchip]');
        if (mp) {
          var target = $(mp.dataset.mtarget);
          if (target) target.value = mp.dataset.mchip;
          return;
        }
      });
      document.addEventListener('submit', function (e) {
        if (e.target.id !== 'appModalForm') return;
        e.preventDefault();
        if (!M_HANDLER || !M_HANDLER.onSave) return;
        var res = M_HANDLER.onSave(e.target);
        if (res !== false) closeModal();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && $('appModal') && !$('appModal').hidden) closeModal();
      });

      function openNewTripModal() {
        var defDate = isoToday();
        openModal({
          title: 'New Trip',
          icon: 'route',
          saveLabel: 'Create Trip',
          body:
            fld('Trip Name', '<input class="ed" name="name" type="text" placeholder="e.g. Cameron Highlands Ride" required>') +
            '<div class="modal-grid">' +
              fld('Start Date', '<input class="ed" name="date" type="date" value="' + esc(defDate) + '">') +
              fld('Duration (Days)', '<input class="ed" name="days" type="number" min="1" max="14" value="2">') +
            '</div>' +
            fld('Main Stay / Destination (optional)', '<input class="ed" name="stay" type="text" placeholder="e.g. Brinchang Homestay">'),
          onSave: function (form) {
            var name = (form.name.value || '').trim();
            if (!name) { toast('Enter a trip name.'); return false; }
            var startDate = (form.date.value || '').trim();
            var numDays = Math.max(1, Math.min(14, parseInt(form.days.value, 10) || 1));
            var stay = (form.stay.value || '').trim();
            var wk = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            var days = [];
            for (var i = 0; i < numDays; i++) {
              var iso = '', sub = '';
              if (startDate) {
                var p = startDate.split('-');
                var dt = new Date(+p[0], +p[1] - 1, +p[2] + i);
                iso = dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
                sub = wk[dt.getDay()];
              }
              days.push({ id: 'd' + (i + 1), name: 'Day ' + (i + 1), label: 'Day ' + (i + 1), sub: sub, date: iso, title: iso ? 'Day ' + fmtDate(iso) : 'Day ' + (i + 1), stay: stay, gmap: '', waze: '', wloc: '', rows: [] });
            }
            var nb = blankTrip();
            nb.name = name;
            nb.days = days;
            var nid = 't' + Date.now().toString(36);
            ensureIds(nb);
            S.imported.push({ id: nid, name: nb.name, data: nb });
            saveTrips();
            S.tripId = nid; S.day = 'd1'; store.set('konvoi.trip', nid);
            S.tab = 'schedule'; ensureRoomInUrl(roomId);
            writeTripSections(nid, null, nb);
            render();
            toast('Created "' + name + '" (' + numDays + ' day' + (numDays > 1 ? 's' : '') + ').');
          }
        });
      }

      function openDayModal(existingId) {
        var tr = trip(); if (!tr) return;
        var d = existingId ? findDay(tr.data, existingId) : null;
        var nextN = tr.data.days.reduce(function (m, y) { return Math.max(m, +String(y.id).slice(1) || 0); }, 0) + 1;
        openModal({
          title: d ? 'Edit ' + (d.label || 'Day') : 'Add Day',
          icon: 'calendar',
          saveLabel: d ? 'Save Day' : 'Add Day',
          body:
            '<div class="modal-grid">' +
              fld('Label', '<input class="ed" name="label" type="text" value="' + esc(d ? d.label : 'Day ' + nextN) + '" placeholder="e.g. Day ' + nextN + '" required>') +
              fld('Weekday', '<input class="ed" name="sub" type="text" value="' + esc(d ? d.sub : '') + '" placeholder="e.g. Sat">') +
              fld('Date', '<input class="ed" name="date" type="date" value="' + esc(d ? d.date : '') + '">') +
              fld('Weather Location', '<input class="ed" name="wloc" type="text" value="' + esc(d ? (d.wloc || '') : '') + '" placeholder="e.g. Taiping">') +
              '<div class="full">' + fld('Title', '<input class="ed" name="title" type="text" value="' + esc(d ? d.title : '') + '" placeholder="e.g. Penang Island Ride">') + '</div>' +
              '<div class="full">' + fld('Stay / Accommodation', '<input class="ed" name="stay" type="text" value="' + esc(d ? d.stay : '') + '" placeholder="e.g. Homestay / Hotel">') + '</div>' +
              fld('Google Maps link', '<input class="ed" name="gmap" type="url" value="' + esc(d ? d.gmap : '') + '" placeholder="https://maps.app.goo.gl/...">') +
              fld('Waze link', '<input class="ed" name="waze" type="url" value="' + esc(d ? d.waze : '') + '" placeholder="https://waze.com/ul/...">') +
            '</div>',
          onDelete: d ? function () {
            mutate(function (x) { x.days = x.days.filter(function (y) { return y.id !== d.id; }); S.day = null; }, true, 'Day deleted.');
          } : null,
          onSave: function (form) {
            var label = (form.label.value || '').trim();
            if (!label) { toast('Enter a day label.'); return false; }
            mutate(function (x) {
              var target = d ? findDay(x, d.id) : null;
              if (!target) {
                var n = x.days.reduce(function (m, y) { return Math.max(m, +String(y.id).slice(1) || 0); }, 0) + 1;
                target = { id: 'd' + n, name: label, rows: [] };
                x.days.push(target);
                S.day = target.id;
              }
              target.label = label;
              target.sub = (form.sub.value || '').trim();
              target.date = (form.date.value || '').trim();
              target.title = (form.title.value || '').trim();
              target.stay = (form.stay.value || '').trim();
              target.gmap = (form.gmap.value || '').trim();
              target.waze = (form.waze.value || '').trim();
              target.wloc = (form.wloc.value || '').trim();
            }, true);
            toast(d ? 'Day updated.' : label + ' added.');
          }
        });
      }

      function openRowModal(dayId, rowUid) {
        var tr = trip(); if (!tr) return;
        var d = findDay(tr.data, dayId); if (!d) return;
        var r = rowUid != null ? byUid(d.rows, rowUid) : null;
        openModal({
          title: r ? 'Edit Checkpoint' : 'Add Checkpoint',
          icon: 'pin',
          saveLabel: r ? 'Update' : 'Add Stop',
          body:
            '<div class="modal-grid">' +
              fld('Time', '<input class="ed" name="t" type="time" value="' + esc(r ? r.t : '') + '">') +
              fld('Location (Weather / Maps)', '<input class="ed" name="loc" type="text" value="' + esc(r ? (r.loc || '') : '') + '" placeholder="e.g. R&R Tapah">') +
              '<div class="full">' + fld('Activity', '<input class="ed" name="act" type="text" value="' + esc(r ? r.act : '') + '" placeholder="e.g. Refuel & brunch at R&R Tapah" required>') + '</div>' +
              fld('Google Maps link', '<input class="ed" name="gmap" type="url" value="' + esc(r ? (r.gmap || '') : '') + '" placeholder="https://maps.app.goo.gl/...">') +
              fld('Waze link', '<input class="ed" name="waze" type="url" value="' + esc(r ? (r.waze || '') : '') + '" placeholder="https://waze.com/ul/...">') +
              '<div class="full">' + fld('Backup activity', '<input class="ed" name="alt" type="text" value="' + esc(r ? r.alt : '') + '" placeholder="Optional backup plan">') + '</div>' +
              '<div class="full">' + fld('Comment / Distance (e.g. ~50 km)', '<textarea class="ed" name="note" placeholder="Notes or distance like ~65 km">' + esc(r ? r.note : '') + '</textarea>') + '</div>' +
            '</div>',
          onDelete: r ? function () {
            mutate(function (x) {
              var dy = findDay(x, dayId);
              if (dy) dy.rows = dy.rows.filter(function (y) { return String(y.uid) !== String(r.uid); });
            }, true, 'Checkpoint deleted.');
          } : null,
          onSave: function (form) {
            var act = (form.act.value || '').trim();
            if (!act) { toast('Enter an activity.'); return false; }
            mutate(function (x) {
              var dy = findDay(x, dayId); if (!dy) return;
              var item = r ? byUid(dy.rows, r.uid) : null;
              if (!item) { item = { uid: nextUid(dy.rows) }; dy.rows.push(item); }
              item.t = (form.t.value || '').trim();
              item.act = act;
              item.loc = (form.loc.value || '').trim();
              item.gmap = (form.gmap.value || '').trim();
              item.waze = (form.waze.value || '').trim();
              item.alt = (form.alt.value || '').trim();
              item.note = form.note.value || '';
              sortDayRows(dy);
            }, true);
            toast(r ? 'Checkpoint updated.' : 'Checkpoint added.');
          }
        });
      }

      function openMemberModal(memUid) {
        var tr = trip(); if (!tr) return;
        var m = memUid != null ? byUid(tr.data.members, memUid) : null;
        var roleOpts = MEM_ROLES.map(function (role) {
          return '<option value="' + esc(role) + '"' + (m && String(m.role || '') === role ? ' selected' : '') + '>' + (role || 'Rider (default)') + '</option>';
        }).join('');
        openModal({
          title: m ? 'Edit Member' : 'Add Member',
          icon: 'user',
          saveLabel: m ? 'Save Member' : 'Add Member',
          body:
            '<div class="modal-grid">' +
              fld('Name', '<input class="ed" name="name" type="text" value="' + esc(m ? m.name : '') + '" placeholder="e.g. Kamal" required>') +
              fld('Role / Duty', '<select class="ed" name="role">' + roleOpts + '</select>') +
              fld('Vehicle / Bike', '<input class="ed" name="bike" type="text" value="' + esc(m ? m.bike : '') + '" placeholder="e.g. Honda ADV160">') +
              fld('Passenger / Pillion', '<input class="ed" name="pillion" type="text" value="' + esc(m ? m.pillion : '') + '" placeholder="Optional">') +
              fld('Full Tank Range (km)', '<input class="ed" name="range" type="number" min="0" value="' + esc(m && m.range ? m.range : '') + '" placeholder="e.g. 260">') +
              fld('Tank Size (L)', '<input class="ed" name="tank" type="number" min="0" step="0.1" value="' + esc(m && m.tank ? m.tank : '') + '" placeholder="e.g. 8.1">') +
              '<div class="full">' + fld('Fuel Note', '<input class="ed" name="fuel" type="text" value="' + esc(m ? m.fuel : '') + '" placeholder="e.g. 2 bars left after 200km">') + '</div>' +
            '</div>',
          onDelete: m ? function () {
            mutate(function (x) {
              x.members = x.members.filter(function (y) { return String(y.uid) !== String(m.uid); });
              if (String(x.limiterUid) === String(m.uid)) x.limiterUid = null;
              if (String(S.state[key('lim', 'uid')]) === String(m.uid)) setState(key('lim', 'uid'), '');
            }, true, 'Member deleted.');
          } : null,
          onSave: function (form) {
            var name = (form.name.value || '').trim();
            if (!name) { toast('Enter member name.'); return false; }
            mutate(function (x) {
              var target = m ? byUid(x.members, m.uid) : null;
              if (!target) { target = { uid: nextUid(x.members) }; x.members.push(target); }
              target.name = name;
              target.role = (form.role.value || '').trim();
              target.bike = (form.bike.value || '').trim();
              target.pillion = (form.pillion.value || '').trim();
              target.range = Math.max(0, parseInt(form.range.value, 10) || 0);
              target.tank = Math.max(0, parseFloat(form.tank.value) || 0);
              target.fuel = (form.fuel.value || '').trim();
              if (!target.range && String(x.limiterUid) === String(target.uid)) x.limiterUid = null;
              if (!target.range && String(S.state[key('lim', 'uid')]) === String(target.uid)) setState(key('lim', 'uid'), '');
            }, true);
            toast(m ? 'Member updated.' : name + ' added.');
          }
        });
      }

      function openPackModal(packUid) {
        var tr = trip(); if (!tr) return;
        var p = packUid != null ? byUid(tr.data.pack, packUid) : null;
        var curWho = p ? (S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who) : '';
        var must = p ? (isMust(p.note) || isMust(p.who)) : false;
        var names = memberNames(tr.data);
        var whoChips = '<div class="modal-chips"><button class="chip" type="button" data-mchip="All" data-mtarget="mPackWho">All</button>' +
          names.map(function (n) { return '<button class="chip" type="button" data-mchip="' + esc(n) + '" data-mtarget="mPackWho">' + esc(n) + '</button>'; }).join('') + '</div>';
        openModal({
          title: p ? 'Edit Packing Item' : 'Add Packing Item',
          icon: 'bag',
          saveLabel: p ? 'Save Item' : 'Add Item',
          body:
            fld('Item Name', '<input class="ed" name="item" type="text" value="' + esc(p ? p.item : '') + '" placeholder="e.g. Raincoat, Powerbank" required>') +
            fld('Carrier (optional)', '<input class="ed" id="mPackWho" name="who" type="text" value="' + esc(curWho) + '" placeholder="e.g. All or Epul">') +
            whoChips +
            fld('Comment / Note', '<input class="ed" name="note" type="text" value="' + esc(p ? p.note : '') + '" placeholder="Optional note">') +
            '<label class="modal-check"><input type="checkbox" name="must"' + (must ? ' checked' : '') + '><span>Mark as Must Bring</span></label>',
          onDelete: p ? function () {
            mutate(function (x) { x.pack = x.pack.filter(function (y) { return String(y.uid) !== String(p.uid); }); }, true, 'Item deleted.');
          } : null,
          onSave: function (form) {
            var item = (form.item.value || '').trim();
            if (!item) { toast('Enter an item name.'); return false; }
            var who = (form.who.value || '').trim();
            var note = (form.note.value || '').trim();
            if (form.must.checked && !isMust(note)) note = note ? note + ' · must' : 'must';
            else if (!form.must.checked) note = note.replace(/\s*·?\s*(must|wajib|mandatory)/gi, '').trim();
            mutate(function (x) {
              var target = p ? byUid(x.pack, p.uid) : null;
              if (!target) { target = { uid: nextUid(x.pack) }; x.pack.push(target); }
              target.item = item;
              target.who = who;
              target.note = note;
              if (p) setState(key('w', p.uid), '');
            }, true);
            toast(p ? 'Item updated.' : 'Item added.');
          }
        });
      }

      function openNoteModal(noteIdx) {
        var tr = trip(); if (!tr) return;
        var all = tr.data.notes.concat(tr.data.packNotes);
        var isEdit = noteIdx != null && all[noteIdx] != null;
        openModal({
          title: isEdit ? 'Edit Note' : 'Add Note',
          icon: 'note',
          saveLabel: isEdit ? 'Save Note' : 'Add Note',
          body: fld('Note', '<textarea class="ed" name="text" rows="4" placeholder="Write a trip note or reminder..." required>' + esc(isEdit ? all[noteIdx] : '') + '</textarea>'),
          onDelete: isEdit ? function () {
            mutate(function (x) { x.notes = x.notes.concat(x.packNotes); x.packNotes = []; x.notes.splice(+noteIdx, 1); }, true, 'Note deleted.');
          } : null,
          onSave: function (form) {
            var txt = (form.text.value || '').trim();
            if (!txt) { toast('Enter a note.'); return false; }
            mutate(function (x) {
              x.notes = x.notes.concat(x.packNotes); x.packNotes = [];
              if (isEdit) x.notes[+noteIdx] = txt; else x.notes.push(txt);
            }, true);
            toast(isEdit ? 'Note updated.' : 'Note added.');
          }
        });
      }

      function openPaymentModal(presetWho) {
        var tr = trip(); if (!tr) return;
        var names = memberNames(tr.data);
        if (!names.length) { toast('Add members on the Members tab first.'); return; }
        var opts = names.map(function (nm) {
          return '<option value="' + esc(nm) + '"' + (presetWho && presetWho.toLowerCase() === nm.toLowerCase() ? ' selected' : '') + '>' + esc(nm) + '</option>';
        }).join('');
        var chips = [10, 20, 50, 100].map(function (a) {
          return '<button class="chip" type="button" data-mchip="' + a + '" data-mtarget="mPayAmt">RM ' + a + '</button>';
        }).join('');
        openModal({
          title: 'Add Payment',
          icon: 'wallet',
          saveLabel: 'Log Payment',
          body:
            fld('Member', '<select class="ed" name="who">' + opts + '</select>') +
            fld('Amount (RM)', '<input class="ed" id="mPayAmt" name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required>') +
            '<div class="modal-chips">' + chips + '</div>' +
            fld('Note (optional)', '<input class="ed" name="note" type="text" placeholder="e.g. Deposit / Transfer">'),
          onSave: function (form) {
            var who = form.who.value || '';
            var amt = parseFloat(form.amount.value) || 0;
            var note = (form.note.value || '').trim();
            if (!who || amt <= 0) { toast('Pick a member and enter an amount.'); return false; }
            addPayment(who, amt, note);
            toast('Payment logged for ' + who + '.');
          }
        });
      }

      function openExpenseModal(expUid) {
        var tr = trip(); if (!tr) return;
        var ex = expUid != null ? byUid(tr.data.expenses || [], expUid) : null;
        var presets = ['Makan', 'Homestay', 'Minyak', 'Tol', 'Lain-lain'];
        var chips = presets.map(function (p) {
          return '<button class="chip" type="button" data-mchip="' + esc(p) + '" data-mtarget="mExpItem">' + esc(p) + '</button>';
        }).join('');
        openModal({
          title: ex ? 'Edit Expense' : 'Add Expense',
          icon: 'wallet',
          saveLabel: ex ? 'Save Expense' : 'Log Expense',
          body:
            '<div class="modal-chips">' + chips + '</div>' +
            fld('Item', '<input class="ed" id="mExpItem" name="item" type="text" value="' + esc(ex ? ex.item : '') + '" placeholder="e.g. Makan, Homestay" required>') +
            fld('Amount (RM)', '<input class="ed" name="amount" type="number" min="0.01" step="0.01" value="' + esc(ex && ex.amount ? ex.amount : '') + '" placeholder="0.00" required>') +
            fld('Note (optional)', '<input class="ed" name="note" type="text" value="' + esc(ex ? (ex.note || '') : '') + '" placeholder="Optional note">'),
          onDelete: ex ? function () {
            mutate(function (x) { x.expenses = x.expenses.filter(function (y) { return String(y.uid) !== String(ex.uid); }); }, true, 'Expense deleted.');
          } : null,
          onSave: function (form) {
            var item = (form.item.value || '').trim();
            var amt = parseFloat(form.amount.value) || 0;
            var note = (form.note.value || '').trim();
            if (!item || amt <= 0) { toast('Enter an item and amount.'); return false; }
            if (ex) {
              mutate(function (x) {
                var target = byUid(x.expenses, ex.uid);
                if (target) { target.item = item; target.amount = amt; target.note = note; }
              }, true);
              toast('Expense updated.');
            } else {
              addExpense(item, amt, note);
              toast('Expense logged.');
            }
          }
        });
      }

      function openFmAddModal() {
        openModal({
          title: 'Add Radio Station',
          icon: 'radio',
          saveLabel: 'Add Station',
          body:
            fld('Station Name', '<input class="ed" name="name" type="text" maxlength="30" placeholder="e.g. Kool 101" required>') +
            fld('Stream URL (.mp3 / .aac / .m3u8)', '<input class="ed" name="url" type="url" maxlength="300" placeholder="https://..." required>'),
          onSave: function (form) {
            var nm = (form.name.value || '').trim();
            var url = (form.url.value || '').trim();
            if (!/^https:\/\//.test(url)) { toast('Stream link must start with https://'); return false; }
            fmAdd(nm, url);
            toast('Station added.');
          }
        });
      }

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

      /* ---------- Firebase Realtime Database sync (REST + live stream) ----------
         Struktur: rooms/<room>/state/<kunci>   -> setiap tick / carrier ada path sendiri
                   rooms/<room>/trips/<id>/...  -> meta, members, pack, days/<dayId> (JSON string)
                   rooms/<room>/meta/hideSample
         Changes are sent as per-path updates (PATCH), not by overwriting all data. */
      var R = {};                       // mirror of the room data from the server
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
        if (+m[1] < 5) v += 1440; // small hours = continuation of the night before, keep it last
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
      var WX_ICON = function (c) { return c === 0 ? ic('sun') : c <= 2 ? ic('cloudSun') : c === 3 ? ic('cloud') : c <= 48 ? ic('fog') : c <= 57 ? ic('cloudRain') : c <= 67 ? ic('cloudRain') : c <= 77 ? ic('snow') : c <= 82 ? ic('cloudRain') : c >= 95 ? ic('zap') : ic('cloudRain'); };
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
            rain = true; out.push(d.label + ' (' + pl.split(',').pop().trim() + '): ' + w.pop + '% chance of rain. Bring a raincoat.');
            var r0 = d.rows[0], m0 = r0 ? hhmmToMin(r0.t) : null;
            if (r0 && m0 != null && m0 >= 420 && m0 <= 660 && !S.state[key('shiftsk', d.id, r0.uid)]) {
              shifts.push({ dayId: d.id, rowUid: r0.uid, label: d.label, act: shortAct(r0.act), from: r0.t, to: minToHhmm(m0 - 60) });
            }
          }
          if (w.hi >= 34) out.push(d.label + ': hot, up to ' + w.hi + '°C. Carry extra water.');
          if (w.wind >= 40) out.push(d.label + ': strong wind up to ' + w.wind + ' km/h.');
        });
        return { list: out, rain: rain, shifts: shifts };
      }
      function wxLinks(place) {
        var w = WX[place], q = encodeURIComponent(place), has = w && w.lat != null;
        var windy = has ? 'https://www.windy.com/' + w.lat + '/' + w.lng + '?rain,' + w.lat + ',' + w.lng + ',9' : 'https://www.windy.com/';
        return '<a class="wl" href="' + windy + '" target="_blank" rel="noopener" title="Windy radar">' + ic('wind', 'sm') + ' Windy</a>' +
          '<a class="wl" href="https://www.google.com/search?q=weather+' + q + '" target="_blank" rel="noopener" title="Google weather">Google</a>' +
          '<a class="wl" href="https://www.yr.no/en/search?q=' + q + '" target="_blank" rel="noopener" title="Yr.no">Yr</a>' +
          '<a class="wl" href="https://www.accuweather.com/en/search-locations?query=' + q + '" target="_blank" rel="noopener" title="AccuWeather">' + ic('cloudSun', 'sm') + ' Accu</a>' +
          '<a class="wl" href="https://www.met.gov.my/en/forecast/weather/" target="_blank" rel="noopener" title="MET Malaysia">MET MY</a>';
      }
      function weatherLinks(place) {
        if (!place) return '';
        var q = encodeURIComponent(place);
        return '<a class="btn sm icon-only" title="AccuWeather" href="https://www.accuweather.com/en/search-locations?query=' + q + '" target="_blank" rel="noopener">' + ic('cloudSun', 'sm') + '</a>' +
          '<a class="btn sm icon-only" title="Rain radar" href="https://www.google.com/search?q=rain+radar+' + q + '" target="_blank" rel="noopener">' + ic('cloudRain', 'sm') + '</a>';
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
        var wx = (!gmapOverride && !wazeOverride && !url && loc) ? '<a class="btn sm" href="https://www.accuweather.com/en/search-locations?query=' + q + '" target="_blank" rel="noopener" aria-label="AccuWeather" title="AccuWeather">' + ic('cloudSun', 'sm') + '</a>' : '';
        return '<div class="links shortcuts">' + (map ? '<a class="btn sm" href="' + esc(map) + '" target="_blank" rel="noopener">' + ic('pin', 'sm') + ' Maps</a>' : '') + (waze ? '<a class="btn sm" href="' + esc(waze) + '" target="_blank" rel="noopener">' + ic('compass', 'sm') + ' Waze</a>' : '') + wx + '</div>';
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
      function previewOf(m) { return (m.t || (m.img ? 'Photo' : m.loc ? 'Location' : m.aud ? 'Voice clip' : '')).slice(0, 60); }
      function chatText(t) {
        var h = linkify(t), tr = trip(), me = String(S.who || '').toLowerCase(), hit = false;
        var names = tr ? memberNames(tr.data).slice().sort(function (a, b) { return b.length - a.length; }) : [];
        names.forEach(function (n) {
          var re = new RegExp('@' + esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
          h = h.replace(re, function (x) { if (n.toLowerCase() === me) hit = true; return '<span class="mention' + (n.toLowerCase() === me ? ' me' : '') + '">' + x + '</span>'; });
        });
        return { html: h, me: hit };
      }
      var CHAT_QUICK = [
        { label: 'On the way', text: 'On the way now', icon: 'flag', cls: '' },
        { label: 'Fuel stop', text: 'Stopping for fuel ahead', icon: 'fuel', cls: 'tag-fuel' },
        { label: 'Regroup', text: 'Wait up / regroup ahead', icon: 'users', cls: 'tag-alert' },
        { label: 'Rain ahead', text: 'Rain ahead, gear up', icon: 'cloudRain', cls: 'tag-rain' },
        { label: 'Break / Eat', text: 'Stopping for a quick break', icon: 'coffee', cls: '' },
        { label: 'Arrived', text: 'Arrived safely', icon: 'check', cls: 'tag-ok' }
      ];
      function chatMsgsHtml() {
        var list = chatList().slice(-200), me = String(S.who || '').toLowerCase(), meKey = S.who ? fbKey(S.who) : '';
        var trc = trip(), roleMap = memberRoleMap(trc && trc.data);
        if (!list.length) return '<div class="chat-empty"><div class="chat-empty-ico">' + ic('message') + '</div><b>No messages yet</b><span class="muted small">Start the convoy chat or tap a quick status below.</span></div>';
        var out = '', prevDay = '', prevN = '', lastMine = '';
        list.forEach(function (m) { if (!m.s && m.n.toLowerCase() === me) lastMine = m.id; });
        var seenMap = (R && R.seen && typeof R.seen === 'object') ? R.seen : {};
        list.forEach(function (m, i) {
          var day = m.ts ? chatDayLabel(m.ts) : '';
          if (day && day !== prevDay) { out += '<div class="dsep">' + esc(day) + '</div>'; prevDay = day; prevN = ''; }
          if (m.s) { out += '<div class="dsep sys">' + ic('info', 'sm') + ' ' + esc(String(m.t).replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\s]+/u, '')) + '</div>'; prevN = ''; return; }
          var mine = m.n.toLowerCase() === me, sel = S.chatSel === m.id, nx = list[i + 1];
          var last = !nx || nx.s || nx.n !== m.n, first = m.n !== prevN;
          var tm = m.ts ? fmtClock(m.ts).slice(0, 5) : '';
          var big = m.t && !m.img && /^\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D\s]{0,7}$/u.test(m.t.trim());
          var av = mine ? '' : (last ? '<i class="mav" style="background:' + avColor(m.n) + '">' + esc(m.n.charAt(0).toUpperCase()) + '</i>' : '<i class="mav sp"></i>');
          var ct = m.t ? chatText(m.t) : { html: '', me: false };
          var quote = m.r ? '<div class="mq"><b>' + esc(m.r.n || '') + '</b><span>' + esc(String(m.r.t || '').slice(0, 80)) + '</span></div>' : '';
          var img = m.img && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(m.img) ? '<img class="mimg" data-zoom="1" src="' + m.img + '" alt="Photo">' : '';
          var audOk = m.aud && AUD_RE.test(m.aud), audH = audOk ? '<div class="vclip-card"><div class="vlab">' + ic('mic', 'sm') + ' Voice clip</div><audio class="maud" controls preload="none" src="' + m.aud + '"></audio></div>' : '';
          var loc = m.loc && isFinite(m.loc.lat) && isFinite(m.loc.lng) ? '<a class="mloc-card" href="https://www.google.com/maps?q=' + (+m.loc.lat) + ',' + (+m.loc.lng) + '" target="_blank" rel="noopener"><span class="mloc-ico">' + ic('pin') + '</span><span class="mloc-txt"><b>Live Pin</b><small>' + (+m.loc.lat).toFixed(4) + ', ' + (+m.loc.lng).toFixed(4) + '</small></span><span class="mloc-arr">' + ic('arrowUpRight', 'sm') + '</span></a>' : '';
          var rx = REACTS.map(function (em, ri) {
            var o = m.x['k' + ri], names = o && typeof o === 'object' ? Object.keys(o).filter(function (k) { return o[k]; }) : [];
            return names.length ? '<button type="button" class="rx' + (meKey && names.indexOf(meKey) >= 0 ? ' mine' : '') + '" data-react="' + esc(m.id) + '|' + ri + '">' + em + ' ' + names.length + '</button>' : '';
          }).join('');
          var ticks = '';
          if (mine && m.id === lastMine) {
            var sn = Object.keys(seenMap).filter(function (k) { return k !== meKey && +seenMap[k] >= m.ts; }).length;
            ticks = sn ? ' ' + ic('checkDouble', 'sm') + ' ' + sn : ' ' + ic('check', 'sm');
          }
          var acts = '';
          if (sel) {
            acts = '<div class="chat-rx-bar"><div class="rxpick">' + REACTS.map(function (em, ri) { return '<button type="button" data-react="' + esc(m.id) + '|' + ri + '">' + em + '</button>'; }).join('') + '</div></div>' +
              '<div class="macts">' +
                '<button class="mdel" type="button" data-replymsg="' + esc(m.id) + '">' + ic('reply', 'sm') + ' Reply</button>' +
                (mine && m.t && !m.img && !m.loc ? '<button class="mdel" type="button" data-editmsg="' + esc(m.id) + '">' + ic('edit', 'sm') + ' Edit</button>' : '') +
                (isAdmin() ? '<button class="mdel" type="button" data-pin="' + esc(m.id) + '">' + ic('pushpin', 'sm') + ' Pin</button>' : '') +
                (mine || isAdmin() ? '<button class="mdel" type="button" data-delmsg="' + esc(m.id) + '">' + ic('trash', 'sm') + ' Delete</button>' : '') +
              '</div>';
          }
          var imgOnly = !!(img && !ct.html && !audH && !quote && !loc);
          out += '<div class="mrow ' + (mine ? 'me' : 'them') + (first ? '' : ' cont') + '">' + av +
            '<div class="msg ' + (mine ? 'me' : 'them') + (big ? ' big' : '') + (sel ? ' sel' : '') + (ct.me ? ' mentioned' : '') + (imgOnly ? ' imgonly' : '') + '" data-msg="' + esc(m.id) + '">' +
            (!mine && first ? '<div class="mn" style="color:' + avColor(m.n) + '">' + esc(m.n) + (roleMap[m.n.toLowerCase()] ? ' <span class="mnrole">' + esc(roleMap[m.n.toLowerCase()]) + '</span>' : '') + '</div>' : '') + quote + img + audH +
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
        var notifOn = store.get('konvoi.notif') === '1';
        var activeCount = names.filter(function (n) { var ts = lastSeenAgo(n); return ts && (Date.now() - ts) < 10 * 60000; }).length;
        var quickHtml = CHAT_QUICK.map(function (q) {
          return '<button type="button" class="qchip ' + q.cls + '" data-quick="' + esc(q.text) + '">' + ic(q.icon, 'sm') + '<span>' + esc(q.label) + '</span></button>';
        }).join('');
        return '<section class="panel chatp">' +
          '<div class="chat-head-bar">' +
            '<div class="avs">' + names.slice(0, 4).map(function (n) { return '<i class="mav" style="background:' + avColor(n) + '">' + esc(n.charAt(0).toUpperCase()) + '</i>'; }).join('') + '</div>' +
            '<div class="chat-head-meta">' +
              '<div class="chat-head-title"><span>Convoy Chat</span>' + (S.online ? '<span class="chat-live-pill"><i></i>' + (activeCount > 0 ? activeCount + ' Active' : 'Live') + '</span>' : '') + '</div>' +
              '<div class="chat-head-sub">' + names.length + ' riders · ' + esc(S.who) + ' · <button class="linkbtn" type="button" data-switchme="1">Switch</button>' + (isAdmin() ? ' · <button class="linkbtn" type="button" data-clearchat="1">Clear</button>' : '') + '</div>' +
            '</div>' +
            '<div class="chat-head-btns">' +
              '<button class="chat-hbtn" type="button" data-radio="1" title="Convoy Radio (Voice)" aria-label="Convoy Radio">' + ic('mic') + '</button>' +
              '<button class="chat-hbtn' + (notifOn ? ' on' : '') + '" type="button" data-chatbell="1" title="Message alerts" aria-label="Message alerts">' + ic(notifOn ? 'bell' : 'bellOff') + '</button>' +
            '</div>' +
          '</div>' +
          '<div id="chatPin">' + pinHtml() + '</div>' +
          '<div class="chat-log-wrap">' +
            '<div class="chat-log" id="chatLog">' + chatMsgsHtml() + '</div>' +
            '<button class="chat-scroll-btn" id="chatScrollBtn" type="button" hidden aria-label="Scroll to latest">' + ic('arrowDown', 'sm') + '</button>' +
          '</div>' +
          '<div class="typing" id="chatTyping">' + esc(typingText()) + '</div>' +
          '<div class="chat-quick-strip">' + quickHtml + '</div>' +
          '<div class="emo" id="emoPanel" hidden>' + names.map(function (n) { return '<button type="button" class="mchip" data-emoji="@' + esc(n) + ' ">@' + esc(n) + '</button>'; }).join('') + EMOJIS.map(function (x) { return '<button type="button" data-emoji="' + x + '">' + x + '</button>'; }).join('') + '</div>' +
          '<div class="editbar" id="chatEditBar"' + (S.chatEdit ? '' : ' hidden') + '><span>' + ic('edit', 'sm') + ' Editing message</span><button type="button" class="linkbtn" data-editcancel="1">Cancel</button></div>' +
          '<div class="editbar" id="chatReplyBar" hidden></div>' +
          '<form class="chat-form" id="chatForm" autocomplete="off">' +
            '<div class="chat-composer-pill">' +
              '<button class="composer-icon" type="button" data-chatimg="1" aria-label="Send photo" title="Photo">' + ic('image') + '</button>' +
              '<button class="composer-icon" type="button" data-chatloc="1" aria-label="Share location" title="Location">' + ic('pin') + '</button>' +
              '<textarea id="chatIn" rows="1" maxlength="1000" placeholder="Message convoy…" aria-label="Message"></textarea>' +
              '<button class="composer-icon" type="button" data-emojitoggle="1" aria-label="Emoji and mentions" title="Emoji / @">' + ic('smile') + '</button>' +
            '</div>' +
            '<button class="chat-send" type="submit" aria-label="Send">' + ic('send') + '</button>' +
          '</form>' +
          '<input type="file" id="chatImgIn" accept="image/*" hidden></section>';
      }
      function pinHtml() {
        var p = R && R.pin; if (!p || typeof p !== 'object' || !p.t) return '';
        return '<div class="pinbar"><span>' + ic('pushpin', 'sm') + ' <b>' + esc(p.n || '') + ':</b> ' + esc(p.t) + '</span>' + (isAdmin() ? '<button type="button" class="linkbtn" data-unpin="1" aria-label="Unpin">' + ic('x', 'sm') + '</button>' : '') + '</div>';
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
          if (r) { rb.innerHTML = '<span>' + ic('reply', 'sm') + ' <b>' + esc(r.n) + '</b>: ' + esc(previewOf(r)) + '</span><button class="linkbtn" type="button" data-replycancel="1">Cancel</button>'; rb.hidden = false; }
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
        var l = $('chatLog'), sb = $('chatScrollBtn');
        if (l) {
          l.scrollTop = l.scrollHeight;
          l.onscroll = function () {
            if (!sb) return;
            sb.hidden = (l.scrollHeight - l.scrollTop - l.clientHeight) < 120;
          };
        }
        if (sb) sb.onclick = function () { if (l) l.scrollTo({ top: l.scrollHeight, behavior: 'smooth' }); };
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
          sendChat('Shared location', { loc: { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) } });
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
        o.innerHTML = '<div class="rcard reccard"><div class="rhead"><b>' + ic('camera') + ' Trip Recap</b><button class="linkbtn" type="button" data-recapclose="1" aria-label="Close">' + ic('x') + '</button></div>' +
          '<canvas id="recapCv" class="recapcv"></canvas>' +
          '<div class="links" style="margin-top:12px;justify-content:center"><button class="btn sign" type="button" data-recapdl="1">' + ic('download', 'sm') + ' Download image</button><button class="btn" type="button" data-recapshare="1">' + ic('share', 'sm') + ' Share</button></div></div>';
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
          '<span class="fmicon" style="' + fmTileStyle(s.n) + '">' + (playing ? fmEq('fmeqtile') : ic('radio')) + '</span>' +
          '<div class="fmrowtxt"><b>' + esc(s.n) + '</b>' + (isCustom ? '<span class="fmrowsub">Custom station</span>' : '') + '</div>' +
          '<button type="button" class="fmplaybtn' + (playing ? ' act' : '') + '" data-fmplay="' + esc(s.u) + '" data-fmname="' + esc(s.n) + '" aria-label="' + (playing ? 'Pause' : 'Play') + ' ' + esc(s.n) + '">' + ic(playing ? 'pause' : 'play') + '</button>' +
          (isCustom ? '<button type="button" class="linkbtn fmdelbtn" data-fmdel="' + i + '" aria-label="Delete">' + ic('x', 'sm') + '</button>' : '') +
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
          '<div class="fmnow2"><span class="fmbarart' + (has ? '' : ' off') + '" style="' + (has ? fmTileStyle(S.fmName || '') : '') + '">' + (has && S.fmPlaying ? fmEq('fmeq') : ic('radio')) + '</span>' +
          '<div class="grow fmbartxt"><b>' + (has ? esc(S.fmName || '') : 'Tiada stesen') + '</b><span class="fmnowstat">' + (has ? (S.fmPlaying ? '<i class="fmlivedot"></i> Sedang main' : 'Dijeda') : 'Pilih stesen di bawah untuk main') + '</span></div>' +
          (has ? '<button class="fmplaybtn act" type="button" data-fmbartoggle="1" aria-label="' + (S.fmPlaying ? 'Pause' : 'Play') + '">' + ic(S.fmPlaying ? 'pause' : 'play') + '</button>' : '') + '</div>' +
          '<div class="fmvolrow"><button type="button" class="linkbtn fmstopbtn" data-fmstop="1" ' + (has ? '' : 'disabled') + '>' + ic('stop', 'sm') + ' Stop</button><span aria-hidden="true">' + ic('volume', 'sm') + '</span><input type="range" id="fmVolIn" min="0" max="100" value="' + vol + '" aria-label="Volume" ' + (has ? '' : 'disabled') + '></div></div>';
      }
      function fmPlayerHtml() {
        return '<section class="panel"><div class="fin-sec-head"><h2>' + ic('radio') + ' Internet radio</h2><button class="btn sm sign" type="button" data-fmadd-modal="1">' + ic('plus', 'sm') + ' Add station</button></div>' +
          '<p class="muted small" style="margin-top:0">Streaming over mobile data, bukan radio FM sebenar. Sesetengah pautan disumbang pengguna dan belum disahkan dari sini — kalau satu stesen tak nak main, cuba yang lain.</p>' +
          '<div id="fmNow">' + fmNowHtml() + '</div>' +
          '<input class="ed" id="fmSearchIn" type="text" placeholder="Cari stesen…" value="' + esc(S.fmSearch || '') + '" style="margin-bottom:8px">' +
          '<div id="fmGroups">' + fmGroupsHtml() + '</div>' +
          '</section>';
      }
      function updateFmNow() { var n = $('fmNow'); if (n) n.innerHTML = fmNowHtml(); }
      function fmBarHtml() {
        if (!S.fmUrl) return '';
        return '<div class="fmbarin"><span class="fmbarart" style="' + fmTileStyle(S.fmName || '') + '">' + (S.fmPlaying ? fmEq('fmeq') : ic('radio')) + '</span>' +
          '<span class="grow fmbartxt"><b>' + esc(S.fmName || '') + '</b><br><span class="muted small">' + (S.fmPlaying ? 'Sedang main' : 'Dijeda') + '</span></span>' +
          '<button class="fmplaybtn act" type="button" data-fmbartoggle="1" aria-label="' + (S.fmPlaying ? 'Pause' : 'Play') + '">' + ic(S.fmPlaying ? 'pause' : 'play') + '</button>' +
          '<button class="linkbtn" type="button" data-fmstop="1" aria-label="Stop">' + ic('x', 'sm') + '</button></div>';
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
        o.innerHTML = '<div class="rcard"><div class="rhead"><b>' + ic('mic') + ' Convoy Radio</b><button class="linkbtn" type="button" data-radioclose="1" aria-label="Close">' + ic('x') + '</button></div>' +
          '<p class="muted small" style="margin:4px 0 0">Tekan dan tahan untuk bercakap. Lepaskan untuk hantar. Maksimum 15 saat.</p>' +
          '<div class="rstage"><button type="button" class="ptt" id="pttBtn" data-ptt="1" aria-label="Hold to talk">' + ic('mic') + '<span>Tahan untuk cakap</span></button></div>' +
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
          className: '', html: '<div class="bbpin' + (fresh ? '' : ' stale') + '" style="background:' + bg + '">' + esc(String(o.n || '?').charAt(0).toUpperCase()) + '</div>',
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
        var ltb = $('liveTrackBtn'); if (ltb) { ltb.innerHTML = ic('radio', 'sm') + ' <span>Live Track: ' + (S.liveTrack ? 'ON' : 'OFF') + '</span>'; ltb.className = 'btn sm' + (S.liveTrack ? ' on' : ''); }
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
        try { var a = new Audio(m.aud); a.play().catch(function () { toast('Tekan ikon mikrofon untuk dengar klip suara.'); }); } catch (e) {}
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
        toast(m.n + ': ' + body);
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
        return '<div class="small muted" style="margin-top:4px">' + ic('fuel', 'sm') + ' ~' + Math.round(km) + ' km · ' + stops + ' fuel stop' + (stops === 1 ? '' : 's') + warn + '</div>';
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
        sendSys(S.who + ' started sharing live location');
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
        var go = function (link) { sendChat('SOS from ' + S.who + ' — need help.' + (link ? ' ' + link : '')); toast('SOS sent to chat.'); };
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
        var live = '<section class="panel"><h2>' + ic('pin') + ' Live location</h2>' +
          (me ? '<div class="links"><button class="btn sign" type="button" ' + (sharing ? 'data-locstop="1">Stop sharing' : 'data-locstart="1">Share my location') + '</button><span class="muted small" style="align-self:center">as <b>' + esc(me) + '</b></span></div>' : picker) +
          '<div id="rideMapSlot"></div>' +
          '<p class="muted small" style="margin:8px 0 0">Updates about every 15 seconds while this page stays open on your screen. Sharing stops when you close it.</p></section>';

        /* safety — compact SOS hero button */
        var hero = '<div class="ridehero">' +
          '<button class="btn sosbtn" type="button" data-sos="1">' + ic('alert') + ' <span>Trigger SOS Alert</span></button>' +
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
          (h.sub ? '<div class="hs">' + ic('pin', 'sm') + ' ' + esc(h.sub) + '</div>' : '') +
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
            hero = '<div><div class="count">✓</div><div class="count-label">done</div></div><div class="next"><div class="t">All activities done</div><div class="a">Every schedule item has been ticked.</div></div>';
          } else {
            hero = '<div><div class="count">' + esc(pl.day.label.replace('Day ', '')) + '</div><div class="count-label">today</div></div>' +
              nextBlock('Next up', pl.row.t, pl.row.act, pl.next && pl.next.r);
          }
        } else if (nowInfo.mode === 'live') {
          var cur = nowInfo.day.rows[nowInfo.cur], nxt = nowInfo.day.rows[nowInfo.cur + 1];
          hero = '<div><div class="count">' + esc(nowInfo.day.label.replace('Day ', '')) + '</div><div class="count-label">today</div></div>' +
            nextBlock('Now', cur ? cur.t : '', cur ? cur.act : '', nxt);
        } else if (nowInfo.mode === 'after') {
          hero = '<div><div class="count">✓</div><div class="count-label">done</div></div><div class="next"><div class="t">Trip finished</div><div class="a">' + esc(days[days.length - 1].title || '') + '</div></div>';
        } else {
          hero = '<div><div class="count">' + days.length + '</div><div class="count-label">days</div></div><div class="next"><div class="t">' + esc(t.name) + '</div><div class="a muted">No dates set yet.</div></div>';
        }
        var fuelStops = 0; days.forEach(function (d) { d.rows.forEach(function (r) { if (isFuelStop(r)) fuelStops++; }); });
        var stats = '<div class="stats">' +
          '<div class="stat"><b>' + days.length + '</b><span>Days</span></div>' +
          '<div class="stat"><b>' + t.members.length + '</b><span>Members</span></div>' +
          '<div class="stat"><b>' + fuelStops + '</b><span>Fuel stops</span></div>' +
          (ps.noMe ? '<div class="stat" data-tab="packing" style="cursor:pointer"><b>?</b><span>Pick your name</span></div></div>' : '<div class="stat"><b>' + ps.done + '/' + ps.total + '</b><span>' + esc(getActiveMember(t)) + ' packed</span></div></div>');

        var att = [];
        var activeWho = getActiveMember(t);
        var allNames = memberNames(t);
        t.pack.forEach(function (p) {
          if (!(isMust(p.note) || isMust(p.who))) return;
          var missing = allNames.length ? allNames.filter(function (nm) { return !isPackChecked(p.uid, nm); }) : (S.state[key('p', p.uid)] || isPackChecked(p.uid, 'Shared') ? [] : ['everyone']);
          if (!missing.length) return;
          var shown = missing.length > 3 ? missing.slice(0, 3).join(', ') + ' +' + (missing.length - 3) : missing.join(', ');
          att.push(['red', 'Must', p.item + ' · not packed by ' + shown, 'packing', 'must']);
        });
        var noWho = t.pack.filter(function (p) {
          var hasCarrier = !!(S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who);
          var anyChecked = checkedByMembers(t, p.uid).length > 0 || !!S.state[key('p', p.uid)];
          return !hasCarrier && !anyChecked;
        }).length;
        if (noWho) att.push(['amber', 'Carrier', noWho + ' items have no carrier yet', 'packing', 'nocarrier']);
        days.forEach(function (d) { analyze(d, lim && lim.range).forEach(function (a) { var lv = level(a.ratio); if (lv) att.push([lv, 'Fuel', d.label + ': ' + a.cum + ' km before refuelling at ' + shortAct(a.act) + ' (' + Math.round(a.ratio * 100) + '% of ' + lim.name + "'s range)", 'schedule']); }); });
        t.members.filter(function (m) { return !m.range; }).forEach(function (m) { att.push(['amber', 'Member', m.name + ' has no tank range' + (m.bike ? '' : ' / no vehicle'), 'members']); });
        var attIcon = { Must: ic('alert', 'sm'), Carrier: ic('tag', 'sm'), Fuel: ic('fuel', 'sm'), Member: ic('user', 'sm') };
        var hasMe = !!(memberNames(t).length && activeWho);
        var mine = [];
        if (hasMe) {
          t.pack.forEach(function (p) { if ((isMust(p.note) || isMust(p.who)) && !isPackChecked(p.uid, activeWho)) mine.push({ lv: 'red', kind: 'Must', text: p.item, uid: p.uid }); });
          t.members.forEach(function (m) { if (String(m.name).toLowerCase() === String(activeWho).toLowerCase() && !m.range) mine.push({ lv: 'amber', kind: 'Member', text: 'Set your vehicle and tank range', tab: 'members' }); });
        }
        var attView = S.attView || (hasMe ? 'me' : 'all');
        if (attView === 'me' && !hasMe) attView = 'all';
        var lvRank = { red: 0, amber: 1 };
        var attHtml, attCount;
        if (attView === 'me') {
          mine.sort(function (x, y) { return lvRank[x.lv] - lvRank[y.lv]; });
          attCount = mine.length;
          var shownMine = S.attAll ? mine : mine.slice(0, 3);
          attHtml = mine.length ? '<ul class="list">' + shownMine.map(function (m) {
            return '<li><span class="pill ' + (m.lv === 'red' ? 'red' : 'amber') + '">' + (attIcon[m.kind] || '') + ' ' + m.kind + '</span><span class="grow">' + esc(m.text) + '</span>' +
              (m.uid ? '<button class="btn sm sign" type="button" data-quickpack="' + esc(m.uid) + '">✓ Packed</button>' : '<button class="btn sm" type="button" data-tab="' + (m.tab || 'members') + '">Set</button>') + '</li>';
          }).join('') + '</ul>' + (mine.length > 3 ? '<button class="linkbtn" type="button" data-attall="1" style="margin-top:8px">' + (S.attAll ? 'Show less' : 'Show all (' + mine.length + ')') + '</button>' : '') : '<p class="empty">All done on your side.</p>';
        } else {
          attCount = att.length;
          var groups = {}, order = [];
          att.forEach(function (a) { if (!groups[a[1]]) { groups[a[1]] = []; order.push(a[1]); } groups[a[1]].push(a); });
          order.sort(function (x, y) { return Math.min.apply(0, groups[x].map(function (a) { return a[0] === 'red' ? 0 : 1; })) - Math.min.apply(0, groups[y].map(function (a) { return a[0] === 'red' ? 0 : 1; })); });
          var lbl = { Must: 'must-have items not fully packed', Carrier: 'items have no carrier', Fuel: 'fuel legs near the limit', Member: 'riders need setup' };
          attHtml = att.length ? '<ul class="list">' + order.map(function (k) {
            var g = groups[k], red = g.some(function (a) { return a[0] === 'red'; }), tab = g[0][3] || (k === 'Must' || k === 'Carrier' ? 'packing' : 'members');
            var cnt = k === 'Carrier' ? (parseInt(g[0][2], 10) || g.length) : g.length;
            return '<li class="rowlink" data-tab="' + tab + '"' + (g[0][4] ? ' data-setfilter="' + g[0][4] + '"' : '') + '><span class="pill ' + (red ? 'red' : 'amber') + '">' + (attIcon[k] || '') + ' ' + cnt + '</span><span class="grow">' + esc(lbl[k] || k) + '</span><span class="muted small">›</span></li>';
          }).join('') + '</ul>' : '<p class="empty">Nothing needs attention.</p>';
        }
        var attTabs = hasMe ? '<div class="seg"><button type="button" data-attview="me" class="' + (attView === 'me' ? 'on' : '') + '">Me' + (mine.length ? ' · ' + mine.length : '') + '</button><button type="button" data-attview="all" class="' + (attView === 'all' ? 'on' : '') + '">Group' + (att.length ? ' · ' + att.length : '') + '</button></div>' : '';
        var dl = nowInfo.mode === 'before' && nowInfo.n != null && attCount ? ' <span class="muted small">H-' + nowInfo.n + '</span>' : '';

        var notes = t.notes.concat(t.packNotes);
        var weatherHtml = '';
        days.forEach(function (d) { var pl = dayPlace(t, d); if (pl && d.date && dayDiff(d.date) >= 0 && dayDiff(d.date) <= 15) wxLoad(pl); });
        var wrows = days.map(function (d) {
          var pl = dayPlace(t, d); if (!pl) return '';
          var dd = d.date ? dayDiff(d.date) : null, w = wxDay(pl, d.date), st = WX[pl] && WX[pl].st, kind = 'none', body;
          if (w) {
            kind = w.code >= 95 ? 'storm' : (w.code >= 51 && w.code <= 82) || w.pop >= 60 ? 'rain' : w.code <= 2 ? 'sun' : 'cloud';
            body = '<div class="wx-main"><span class="wx-ic">' + WX_ICON(w.code) + '</span><span class="wx-t"><b>' + w.hi + '°</b><small>' + w.lo + '° low</small></span></div>' +
              '<div class="wx-rain"><div class="wx-rb"><i style="width:' + Math.min(100, w.pop) + '%"></i></div><span>' + ic('droplet', 'sm') + ' ' + w.pop + '%' + (w.mm >= 1 ? ' · ' + Math.round(w.mm) + ' mm' : '') + '</span></div>' +
              '<div class="wx-sub">' + (w.wind >= 1 ? ic('wind', 'sm') + ' ' + w.wind + ' km/h' : '') + '</div>';
          } else {
            var msg = dd != null && dd > 15 ? 'Forecast opens in ' + (dd - 15) + ' d' : dd != null && dd < 0 ? 'Past' : st === 'loading' ? 'Loading…' : st === 'err' ? 'Unavailable. Use the links below.' : '—';
            body = '<div class="wx-main"><span class="wx-ic">' + ic('thermometer') + '</span><span class="wx-t"><small>' + msg + '</small></span></div>';
          }
          return '<article class="wxc wx-' + kind + '"><div class="wx-h"><b>' + esc(d.label) + '</b><span>' + (d.date ? fmtDate(d.date) : '') + '</span></div><div class="wx-pl">' + ic('pin', 'sm') + ' ' + esc(pl) + '</div>' + body + '<div class="wx-links">' + wxLinks(pl) + '</div></article>';
        }).join('');
        var wa = wxAlerts(t), hasRainMust = t.pack.some(function (p) { return /rain|hujan/i.test(p.item) && isMust(p.note); });
        var shiftHtml = wa.shifts.map(function (sh) {
          return '<div class="wx-shift"><span>Move <b>' + esc(sh.act) + '</b> (' + esc(sh.label) + ') from ' + esc(sh.from) + ' to <b>' + esc(sh.to) + '</b> to beat the rain?</span>' +
            '<div class="links"><button class="btn sm sign" type="button" data-shiftyes="' + esc(sh.dayId) + '|' + esc(sh.rowUid) + '|' + esc(sh.to) + '">Yes, move it</button>' +
            '<button class="btn sm" type="button" data-shiftno="' + esc(sh.dayId) + '|' + esc(sh.rowUid) + '">Not now</button></div></div>';
        }).join('');
        var alertHtml = (wa.list.length || shiftHtml) ? '<div class="wx-alert">' + wa.list.map(function (a) { return '<div>' + esc(a) + '</div>'; }).join('') +
          (wa.rain && !hasRainMust ? '<button class="btn sm sign" type="button" data-rainmust="1" style="margin-top:8px">+ Mark raincoat as must</button>' : '') + shiftHtml + '</div>' : '';
        var wtable = '<table class="wxtable"><tbody>' + days.map(function (d) {
          var pl = dayPlace(t, d); if (!pl) return '';
          var w = wxDay(pl, d.date);
          return '<tr><td>' + esc(d.label) + '</td><td class="muted small">' + (d.date ? fmtDate(d.date) : '') + '</td>' +
            (w ? '<td>' + WX_ICON(w.code) + '</td><td class="num">' + w.hi + '°/' + w.lo + '°</td><td class="num">' + ic('droplet', 'sm') + ' ' + w.pop + '%</td>' : '<td colspan="3" class="muted small">—</td>') + '</tr>';
        }).join('') + '</tbody></table>';
        var wxToggle = '<button class="btn sm" type="button" data-wxview="1" style="margin-left:auto">' + ic(S.wxCompact ? 'calendar' : 'list', 'sm') + ' ' + (S.wxCompact ? 'Cards' : 'All days') + '</button>';
        var weatherHtml = wrows ? '<section class="panel"><h2 style="display:flex;align-items:center;gap:8px">' + ic('cloudSun') + ' Weather' + wxToggle + '</h2>' + alertHtml +
          (S.wxCompact ? wtable : '<div class="wxrow">' + wrows + '</div>') +
          '<p class="muted small" style="margin:8px 0 0">Forecast by Open-Meteo, up to 16 days ahead. Set each day\'s town under Edit, Schedule, Weather location.</p></section>' : '';
        var notesHtml = '';
        var noteRows = notes.map(function (n, i) {
          if (S.edit) return '<li style="display:block"><div class="erow">' + inp('note', i, 'text', n, 'Note') + '<div class="rowact"><button class="btn sm danger" type="button" data-rm="note" data-id="' + i + '">Delete</button></div></div></li>';
          return '<li><span class="grow">' + linkify(n) + '</span><button class="pen" type="button" data-edopen="note:' + i + '" aria-label="Edit note">' + ic('edit', 'sm') + '</button></li>';
        }).join('');
        notesHtml = '<section class="panel"><h2>' + (S.edit ? 'Notes' : 'Trip notes') + '</h2>' +
          (noteRows ? '<ul class="list">' + noteRows + '</ul>' : '<p class="empty">No notes yet.</p>') +
          '<div class="addbar"><button class="btn sm sign" type="button" data-add="note">+ Add note</button></div></section>';
        var stayHtml;
        if (S.edit) {
          stayHtml = days.map(function (d) {
            return '<li style="display:block"><div class="pill" style="margin-bottom:8px">' + ic('pin', 'sm') + ' ' + esc(d.label) + (d.date ? ' · ' + fmtDate(d.date) : '') + '</div><div class="fgrid">' +
              fld('Stay / Accommodation', inp('day', d.id, 'stay', d.stay, 'Stay name')) +
              fld('Google Maps link', inp('day', d.id, 'gmap', d.gmap, 'https://')) +
              fld('Waze link', inp('day', d.id, 'waze', d.waze, 'https://')) +
              fld('Weather location', inp('day', d.id, 'wloc', d.wloc || '', dayPlace(t, d) || 'Town or city')) + '</div></li>';
          }).join('');
        } else {
          stayHtml = days.map(function (d) {
            if (!d.stay) return '';
            var link = d.gmap || d.waze || '';
            var pill = '<span class="pill">' + ic('pin', 'sm') + ' ' + esc(d.label) + '</span><span class="grow">' + esc(d.stay) + '</span>' + (link ? '<span class="muted small">Open ' + ic('arrowUpRight', 'sm') + '</span>' : '');
            return link ? '<li class="rowlink"><a class="rowlink-a" href="' + esc(link) + '" target="_blank" rel="noopener">' + pill + '</a></li>' : '<li>' + pill + '</li>';
          }).join('');
        }
        /* --- dashboard cards --- */
        var names2 = memberNames(t), nm2 = Math.max(names2.length, 1);
        var packTot = t.pack.length * names2.length, packDone = 0;
        t.pack.forEach(function (p) { names2.forEach(function (n) { if (isPackChecked(p.uid, n)) packDone++; }); });
        var packPct = packTot ? packDone / packTot : 0;
        var setPct = t.members.length ? t.members.filter(function (m) { return m.range > 0 && m.bike; }).length / t.members.length : 0;
        var mustItems = t.pack.filter(function (p) { return isMust(p.note) || isMust(p.who); }), mustTot = mustItems.length * names2.length, mustDone = 0;
        mustItems.forEach(function (p) { names2.forEach(function (n) { if (isPackChecked(p.uid, n)) mustDone++; }); });
        var mustPct = mustTot ? mustDone / mustTot : 1;
        var readyPct = Math.round((packPct * 0.5 + setPct * 0.2 + mustPct * 0.3) * 100);
        var rcol = readyPct >= 80 ? 'ok' : readyPct >= 50 ? 'amber' : 'red';
        var readyHtml = '<section class="panel"><h2>' + ic('shield') + ' Trip readiness <span class="pill ' + rcol + '">' + readyPct + '%</span></h2><div class="meter"><i style="width:' + readyPct + '%"></i></div>' +
          '<div class="rd-grid"><div><b>' + Math.round(packPct * 100) + '%</b><span>Packed</span></div><div><b>' + Math.round(mustPct * 100) + '%</b><span>Must items</span></div><div><b>' + Math.round(setPct * 100) + '%</b><span>Riders set up</span></div></div></section>';

        var locMap = (R && R.loc && typeof R.loc === 'object') ? R.loc : {};
        var liveNames = {};
        Object.keys(locMap).forEach(function (k) { var o = locMap[k]; if (o && o.n && Date.now() - (o.ts || 0) < 5 * 60000) liveNames[String(o.n).toLowerCase()] = 1; });
        var lastMsg = chatList().slice(-1)[0], liveCount = Object.keys(liveNames).length;
        var crewHtml = '<section class="panel"><h2>' + ic('users') + ' Crew' + (liveCount ? ' <span class="pill ok">' + liveCount + ' live</span>' : '') + '</h2><div class="crew">' + names2.map(function (n) {
          return '<div class="cm" data-tab="ride"><i class="mav" style="background:' + avColor(n) + '">' + esc(n.charAt(0).toUpperCase()) + (liveNames[n.toLowerCase()] ? '<u class="ldot"></u>' : '') + '</i><span>' + esc(n.split(' ')[0]) + '</span></div>';
        }).join('') + '</div>' +
          '<div class="chat-peek" data-tab="chat"><span class="muted small">' + ic('message', 'sm') + ' ' + (lastMsg ? '<b>' + esc(lastMsg.n) + ':</b> ' + esc(previewOf(lastMsg).length > 52 ? previewOf(lastMsg).slice(0, 52) + '…' : previewOf(lastMsg)) : 'No messages yet. Open chat') + '</span><span class="muted small">›</span></div></section>';

        var todayHtml = '';
        if (nowInfo.mode === 'live') {
          var td = nowInfo.day, tdDone = td.rows.filter(function (r) { return !!S.state[key('d', td.id, r.uid)]; }).length;
          var tdKm = 0; analyze(td, lim && lim.range).forEach(function (a) { tdKm += a.km; });
          var tdLink = td.gmap || td.waze || '';
          todayHtml = '<section class="panel today"><h2>' + ic('calendar') + ' Today · ' + esc(td.title || td.label) + '</h2><div class="small muted">' + tdDone + ' of ' + td.rows.length + ' stops done' + (tdKm ? ' · ~' + Math.round(tdKm) + ' km' : '') + '</div>' +
            '<div class="meter" style="margin:8px 0"><i style="width:' + (td.rows.length ? tdDone / td.rows.length * 100 : 0) + '%"></i></div>' +
            (td.stay ? '<div>' + ic('bed', 'sm') + ' ' + esc(td.stay) + '</div>' : '') +
            '<div class="links" style="margin-top:10px"><button class="btn sm sign" type="button" data-tab="schedule">Open schedule</button>' + (tdLink ? '<a class="btn sm" href="' + esc(tdLink) + '" target="_blank" rel="noopener">' + ic('pin', 'sm') + ' Stay on map</a>' : '') + '</div></section>';
        }
        var quickShare = '<div class="links quick-actions" style="justify-content:flex-end"><button class="btn sm sign" type="button" data-recap="1">' + ic('camera', 'sm') + ' Trip Recap</button><button class="btn sm" type="button" data-syncnow="1">' + ic('refresh', 'sm') + ' Sync Now</button></div>';
        return (S.edit ? '<section class="panel"><h2>Trip name</h2>' + inp('trip', 'x', 'name', t.name, 'Trip name') + '</section>' : '') +
          '<section class="hero">' + hero + '</section>' +
          quickShare +
          todayHtml +
          stats +
          '<div class="grid2">' + readyHtml + crewHtml + '</div>' +
          '<div class="grid2"><section class="panel"><h2>' + ic('alert') + ' Needs attention' + (attCount ? ' <span class="pill' + (attView === 'me' ? (mine.some(function (m) { return m.lv === 'red'; }) ? ' red' : ' amber') : (att.some(function (a) { return a[0] === 'red'; }) ? ' red' : ' amber')) + '">' + attCount + '</span>' : '') + dl + '</h2>' + attTabs + attHtml + '</section>' +
          '<section class="panel"><h2>' + ic('bed') + ' Stay</h2><ul class="list">' + (stayHtml || '<li class="muted">No stay details yet.</li>') + '</ul></section></div>' + weatherHtml + notesHtml;
      }

      function nextPending(t) {
        var all = [];
        t.days.forEach(function (d) { d.rows.forEach(function (r) { all.push({ d: d, r: r }); }); });
        for (var i = 0; i < all.length; i++) {
          if (!S.state[key('d', all[i].d.id, all[i].r.uid)]) {
            return { day: all[i].d, row: all[i].r, next: all[i + 1] || null, first: i === 0, doneCount: i };
          }
        }
        return null;
      }

      function liveInfo(t) {
        var days = t.days.filter(function (d) { return d.date; });
        if (!days.length) return { mode: 'none' };
        var today = isoToday();
        var d = days.filter(function (x) { return x.date === today; })[0];
        if (d) {
          var m = mins(d.rows), n = new Date(), nowM = n.getHours() * 60 + n.getMinutes(), cur = 0;
          m.forEach(function (v, i) { if (v != null && v <= nowM) cur = i; });
          return { mode: 'live', day: d, cur: cur };
        }
        var diff = dayDiff(days[0].date);
        if (diff > 0) return { mode: 'before', n: diff };
        if (dayDiff(days[days.length - 1].date) < 0) return { mode: 'after' };
        return { mode: 'none' };
      }

      function viewJadual(t) {
        if (!t.days.length) return '<section class="panel"><h2>Schedule</h2><p class="empty">No days in this trip yet.</p><button class="btn sign" data-add="day">+ Add Day 1</button></section>';
        var live = liveInfo(t);
        if (!S.day || !t.days.some(function (d) { return d.id === S.day; })) S.day = (live.mode === 'live' ? live.day.id : t.days[0].id);
        var d = t.days.filter(function (x) { return x.id === S.day; })[0];
        var chips = '<div class="daytabs">' + t.days.map(function (x) { return '<button class="chip" data-day="' + x.id + '" aria-pressed="' + (x.id === S.day) + '">' + esc(x.label) + (x.sub ? ' · ' + esc(x.sub) : '') + '</button>'; }).join('') + '<button class="chip" data-add="day">+ Day</button>' + '</div>';
        if (S.edit) {
          var did = ' data-did="' + d.id + '"';
          var head = '<div class="fgrid">' + fld('Label (e.g. Day 1)', inp('day', d.id, 'label', d.label, 'Label')) + fld('Weekday', inp('day', d.id, 'sub', d.sub, 'Weekday')) +
            fld('Date', '<input type="date" class="ed" data-ed="day" data-id="' + d.id + '" data-f="date" value="' + esc(d.date) + '">') + fld('Title', inp('day', d.id, 'title', d.title, 'Title')) +
            fld('Stay / Accommodation', inp('day', d.id, 'stay', d.stay, 'Stay')) + fld('Google Maps link', inp('day', d.id, 'gmap', d.gmap, 'https://')) + fld('Waze link', inp('day', d.id, 'waze', d.waze, 'https://')) + fld('Weather location', inp('day', d.id, 'wloc', d.wloc || '', dayPlace(t, d) || 'Town or city')) + '</div>';
          var erows = d.rows.map(function (r) {
            return '<li class="erow">' + fld('Time', '<input type="time" class="ed" data-ed="row" data-id="' + r.uid + '"' + did + ' data-f="t" value="' + esc(r.t) + '">') +
              fld('Activity', inp('row', r.uid, 'act', r.act, 'Activity', did)) +
              rowLocFields(r, did) +
              '<div class="full">' + fld('Backup activity', inp('row', r.uid, 'alt', r.alt, 'Backup', did)) + '</div>' +
              '<div class="full">' + fld('Comment / Distance (e.g. ~50 km)', '<textarea class="ed" data-ed="row" data-id="' + r.uid + '"' + did + ' data-f="note">' + esc(r.note) + '</textarea>') + '</div>' +
              '<div class="rowact"><button class="btn sm danger" data-rm="row" data-id="' + r.uid + '"' + did + '>Delete activity</button></div></li>';
          }).join('');
          return '<section class="panel"><h2>Edit schedule</h2>' + chips + '<div style="height:14px"></div>' + head + '<ul class="elist">' + erows + '</ul>' +
            '<div class="addbar"><button class="btn sm sign" data-add="row"' + did + '>+ Add activity</button><button class="btn sm danger" data-rm="day" data-id="' + d.id + '">Delete this day</button></div></section>';
        }
        var done = 0; d.rows.forEach(function (r) { if (S.state[key('d', d.id, r.uid)]) done++; });
        var links = (d.gmap ? '<a class="btn sm" href="' + esc(d.gmap) + '" target="_blank" rel="noopener">Google Maps ↗</a>' : '') + (d.waze ? '<a class="btn sm" href="' + esc(d.waze) + '" target="_blank" rel="noopener">Waze ↗</a>' : '') + weatherLinks(dayPlace(t, d));
        var cur = (live.mode === 'live' && live.day.id === d.id) ? live.cur : -1;
        var editingRow = d.rows.filter(function (r) { return S.editKeys['row:' + r.uid]; })[0];
        var rows = d.rows.map(function (r, i) {
          var ck = !!S.state[key('d', d.id, r.uid)];
          return '<li class="' + (ck ? 'done ' : '') + (i === cur ? 'now ' : '') + (isFuelStop(r) ? 'fuel' : '') + '"><div class="time num">' + esc(r.t || '—') + '</div>' +
            '<input class="tick" type="checkbox" data-done="' + d.id + '_' + r.uid + '" aria-label="Mark done" ' + (ck ? 'checked' : '') + '>' +
            '<div><div class="act">' + (i === cur ? '<span class="pill sign">Now</span> ' : '') + esc(r.act) + ' <button class="pen" type="button" data-edopen="row:' + r.uid + '" aria-label="Edit activity">' + ic('edit', 'sm') + '</button></div>' +
            (r.alt ? '<div class="alt">Backup: ' + esc(r.alt) + '</div>' : '') + (r.note ? '<div class="note">' + linkify(r.note) + '</div>' : '') + locBtns(r.loc, r.act, r.gmap, r.waze) + '</div></li>';
        }).join('');
        return '<section class="panel">' + '<div class="dayhead"><div><h2>' + esc(d.title || d.label) + ' <button class="pen" type="button" data-edopen="day:' + d.id + '" aria-label="Edit day">' + ic('edit', 'sm') + '</button></h2><div class="muted small">' + esc(d.stay) + '</div>' + fuelLine(t, d) + '</div><div class="links">' + links + '</div></div>' +
          chips + '<div style="margin:14px 0 4px" class="small muted">' + done + ' / ' + d.rows.length + ' activities done</div><div class="meter"><i style="width:' + (d.rows.length ? done / d.rows.length * 100 : 0) + '%"></i></div>' +
          (rows ? '<ul class="tl">' + rows + '</ul>' : '<p class="empty">No activities yet. Tap <b>+ Add activity</b> to add the first stop.</p>') +
          '<div class="addbar"><button class="btn sm sign" type="button" data-add="row" data-did="' + d.id + '">' + ic('plus', 'sm') + ' Add activity</button></div></section>';
      }

      function limiterSelectorHtml(t, lim) {
        var ranged = t.members.filter(function (m) { return m.range > 0; });
        if (!ranged.length || !lim) return '';
        var curVal = S.state[key('lim', 'uid')] != null ? String(S.state[key('lim', 'uid')]) : (t.limiterUid != null ? String(t.limiterUid) : '');
        var opts = '<option value=""' + (curVal === '' ? ' selected' : '') + '>Auto (Shortest tank range)</option>' +
          ranged.map(function (m) {
            return '<option value="' + esc(m.uid) + '"' + (curVal === String(m.uid) ? ' selected' : '') + '>' + esc(m.name) + ' (' + m.range + ' km)</option>';
          }).join('');
        return '<div class="lim-bar">' +
          '<div style="flex:1;min-width:200px"><b>' + ic('fuel', 'sm') + ' Fuel Range Reference: ' + esc(lim.name) + ' (' + lim.range + ' km)</b><div class="small">You can switch this to any rider to set the group\'s reference distance before refuelling.</div></div>' +
          '<select data-setlimiter="1" aria-label="Select Fuel Range Reference">' + opts + '</select>' +
          '</div>';
      }

      function viewAhli(t) {
        if (S.edit) {
          return '<section class="panel"><h2>Edit members</h2><div class="members">' + t.members.map(function (m) {
            return memEditor(m, false);
          }).join('') + '</div><div class="addbar"><button class="btn sm sign" data-add="mem">+ Add member</button></div></section>';
        }
        if (!t.members.length) return '<section class="panel"><h2>Group members</h2><p class="empty">No members added yet.</p><div class="addbar"><button class="btn sm sign" type="button" data-add="mem">+ Add member</button></div></section>';
        var lim = getLimiter(t), max = Math.max.apply(null, t.members.map(function (m) { return m.range; }).concat([1]));
        return '<section class="panel"><h2>Group members</h2>' +
          '<p class="muted small" style="margin-top:0">The <b>Fuel Range Reference</b> sets the benchmark tank distance between fuel stops for the group. You can assign it to any rider below.</p>' +
          limiterSelectorHtml(t, lim) +
          '<div class="members">' + t.members.map(function (m, mi) {
            var isLim = lim && String(m.uid) === String(lim.uid);
            var plate = 'MY-' + String(mi + 1).padStart(2, '0');
            var roleBadge = m.role ? '<span class="idrole">' + esc(m.role) + '</span>' : '';
            var pill = isLim ? '<span class="pill amber">' + ic('fuel', 'sm') + ' Fuel Reference</span>' : (m.pillion ? '<span class="pill">' + esc(m.pillion) + '</span>' : '');
            var setBtn = (!isLim && m.range > 0) ? '<button class="btn sm" type="button" data-picklim="' + esc(m.uid) + '" style="margin-top:4px">Set as Fuel Reference</button>' : '';
            return '<article class="member idcard"><button class="pen idpen" type="button" data-edopen="mem:' + m.uid + '" aria-label="Edit member">' + ic('edit', 'sm') + '</button><div class="idtop"><i class="av" style="background:' + avColor(m.name) + '">' + esc(String(m.name || '?').trim().charAt(0).toUpperCase()) + '</i>' +
              '<div class="idwho"><b>' + esc(m.name) + '</b><span class="idbike">' + esc(m.bike || 'No vehicle set') + '</span></div>' +
              '<div class="idplate">' + plate + '</div></div>' +
              '<div class="idmid">' + roleBadge + pill + '</div>' +
              (lastSeenText(m.name) ? '<div class="idseen">' + esc(lastSeenText(m.name)) + '</div>' : '') +
              (m.range ? '<div class="meter ' + (isLim ? 'amber' : '') + '"><i style="width:' + m.range / max * 100 + '%"></i></div><div class="num"><b>' + m.range + ' km</b> <span class="muted small">full tank' + (m.tank ? ' · ' + m.tank + ' L' : '') + '</span></div>' : (m.tank ? '<div class="num small"><b>' + m.tank + ' L</b> <span class="muted">tank size</span></div>' : '<div class="muted small">Tank range not set</div>')) +
              (m.fuel ? '<div class="fuelnote">' + esc(m.fuel) + '</div>' : '') +
              setBtn + '<div class="idstripe"></div></article>';
          }).join('') + '</div><div class="addbar"><button class="btn sm sign" type="button" data-add="mem">+ Add member</button></div></section>';
      }

      function parseCarriers(raw, names) {
        var str = String(raw || '').trim();
        if (!str) return { all: false, picked: [], extra: '' };
        if (/^(all|everyone|semua)$/i.test(str)) return { all: true, picked: [], extra: '' };
        var parts = str.split(/\s*(?:,|&|@|\+|\/|\band\b|\bdan\b)\s*/i).map(function (s) { return s.trim(); }).filter(Boolean);
        var picked = [], extras = [], isAll = false;
        parts.forEach(function (part) {
          if (/^(all|everyone|semua)$/i.test(part)) { isAll = true; return; }
          var match = names.filter(function (nm) {
            return part.toLowerCase() === nm.toLowerCase() || part.toLowerCase().indexOf(nm.toLowerCase() + ' ') === 0;
          })[0];
          if (match) {
            if (picked.indexOf(match) === -1) picked.push(match);
          } else {
            extras.push(part);
          }
        });
        if (isAll) return { all: true, picked: [], extra: '' };
        return { all: false, picked: picked, extra: extras.join(', ') };
      }

      function formatCarriers(parsed) {
        if (parsed.all) return 'All';
        var arr = parsed.picked.slice();
        if (parsed.extra) arr.push(parsed.extra);
        return arr.join(' @ ');
      }

      function carrierDropdownHtml(uid, rawWho, names) {
        var parsed = parseCarriers(rawWho, names);
        var isOpen = String(S.openCarrierMenu) === String(uid);
        var btnLabel = 'Select carrier';
        if (parsed.all) btnLabel = 'ALL (Everyone)';
        else if (parsed.picked.length === 1 && !parsed.extra) btnLabel = parsed.picked[0];
        else if (parsed.picked.length > 1) btnLabel = parsed.picked[0] + ' +' + (parsed.picked.length - 1 + (parsed.extra ? 1 : 0));
        else if (parsed.extra) btnLabel = parsed.extra;

        var optsHtml = '<label class="c-opt all-opt">' +
          '<input type="checkbox" data-ctoggle="' + uid + '" data-cval="ALL"' + (parsed.all ? ' checked' : '') + '>' +
          '<span>ALL (Everyone)</span></label>';

        names.forEach(function (nm) {
          var ck = !parsed.all && parsed.picked.indexOf(nm) > -1;
          optsHtml += '<label class="c-opt">' +
            '<input type="checkbox" data-ctoggle="' + uid + '" data-cval="' + esc(nm) + '"' + (ck ? ' checked' : '') + '>' +
            '<span>' + esc(nm) + '</span></label>';
        });

        optsHtml += '<div class="c-custom">' +
          '<input type="text" placeholder="Custom / note..." value="' + esc(parsed.extra) + '" data-ccustom="' + uid + '" aria-label="Custom carrier note">' +
          '<button type="button" class="btn sm" data-cclose="1">OK</button>' +
          '</div>';

        return '<div class="c-drop">' +
          '<button type="button" class="c-btn" data-cmenu="' + uid + '" aria-expanded="' + isOpen + '">' +
            '<span>' + esc(btnLabel) + '</span><span>▾</span>' +
          '</button>' +
          '<div class="c-menu' + (isOpen ? ' open' : '') + '" data-cmenubox="' + uid + '">' + optsHtml + '</div>' +
        '</div>';
      }

      function viewBarangan(t) {
        var names = memberNames(t);
        var activeWho = getActiveMember(t);
        var ps = packStats(t);

        var whoBar = '';
        if (names.length) {
          if (!activeWho) {
            whoBar = '<div class="who-bar" style="display:grid"><span><b>Who are you?</b> <span class="muted small">Pick your name once. You can only tick your own items.</span></span>' +
              '<div class="links">' + names.map(function (nm) {
                return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>';
              }).join('') + '</div></div>';
          } else {
            whoBar = '<div class="who-bar"><span class="small">You are <b>' + esc(activeWho) + '</b></span>' +
              '<button class="btn sm" type="button" data-switchme="1">Not you?</button>' +
              '<span class="muted small">Only you can tick for ' + esc(activeWho) + '. Other members\' ticks show as tags.</span></div>';
          }
        }

        var rows = t.pack.map(function (p) {
          var ck = names.length ? isPackChecked(p.uid, activeWho) : (!!S.state[key('p', p.uid)] || isPackChecked(p.uid, 'Shared'));
          var whoList = checkedByMembers(t, p.uid);
          var rawWho = S.state[key('w', p.uid)] != null ? S.state[key('w', p.uid)] : p.who;
          var parsedWho = parseCarriers(rawWho, names);
          return { p: p, i: p.uid, ck: ck, whoList: whoList, rawWho: rawWho, parsedWho: parsedWho };
        }).filter(function (x) {
          if (S.edit || S.filter === 'all') return true;
          if (S.filter === 'must') return isMust(x.p.note) || isMust(x.p.who);
          if (S.filter === 'nocarrier') {
            var hc = !!(x.rawWho && String(x.rawWho).trim());
            return !hc && !x.whoList.length && !S.state[key('p', x.i)];
          }
          if (S.filter.indexOf('member:') === 0) {
            var targetNm = S.filter.slice(7);
            return x.parsedWho.all || x.parsedWho.picked.some(function (n) { return n.toLowerCase() === targetNm.toLowerCase(); });
          }
          return S.filter === 'todo' ? !x.ck : x.ck;
        });

        var f = function (id, l) { return '<button class="chip" data-filter="' + esc(id) + '" aria-pressed="' + (S.filter === id) + '">' + esc(l) + '</button>'; };
        var memberFilterHtml = names.length
          ? '<select class="ed" style="width:auto;min-height:36px;padding:4px 10px;font-size:.85rem" data-filtermember="1" aria-label="Filter by carrier">' +
              '<option value="">Carrier: Any</option>' +
              names.map(function (nm) {
                var val = 'member:' + nm;
                return '<option value="' + esc(val) + '"' + (S.filter === val ? ' selected' : '') + '>' + esc(nm) + ' + All</option>';
              }).join('') +
            '</select>'
          : '';

        var list = rows.map(function (x) {
          var whoIn = carrierDropdownHtml(x.i, x.rawWho, names);
          var carrierBadges = '';
          if (x.parsedWho.all) {
            carrierBadges += '<span class="pill sign">ALL</span>';
          } else {
            x.parsedWho.picked.forEach(function (nm) {
              carrierBadges += '<span class="pill">' + esc(nm) + '</span>';
            });
            if (x.parsedWho.extra) {
              carrierBadges += '<span class="pill amber">' + esc(x.parsedWho.extra) + '</span>';
            }
          }
          var checkedBadges = x.whoList.map(function (nm) { return '<span class="pill ok">✓ ' + esc(nm) + '</span>'; }).join('');
          var tagsHtml = (carrierBadges || checkedBadges)
            ? '<div class="who-tags">' + carrierBadges + checkedBadges + '</div>'
            : '';

          if (S.edit) {
            return '<li class="editrow' + (x.ck ? ' done' : '') + '"><input class="tick" type="checkbox" data-pack="' + x.i + '" aria-label="Mark done for ' + esc(activeWho) + '" ' + (x.ck ? 'checked' : '') + (names.length && !activeWho ? ' disabled' : '') + '>' +
              '<div class="it">' + inp('pack', x.i, 'item', x.p.item, 'Item name') + inp('pack', x.i, 'note', x.p.note, 'Comment (write "must" or "wajib" if essential)') + '</div>' + whoIn +
              '<button class="btn sm danger" data-rm="pack" data-id="' + x.i + '">Delete</button></li>';
          }
          return '<li class="' + (x.ck ? 'done' : '') + '"><input class="tick" type="checkbox" data-pack="' + x.i + '" aria-label="Mark packed (' + esc(activeWho) + '): ' + esc(x.p.item) + '" ' + (x.ck ? 'checked' : '') + (names.length && !activeWho ? ' disabled' : '') + '>' +
            '<div class="it"><span>' + esc(x.p.item) + '</span> <button class="pen" type="button" data-edopen="pack:' + x.i + '" aria-label="Edit item">' + ic('edit', 'sm') + '</button>' + (isMust(x.p.note) || isMust(x.p.who) ? ' <span class="pill red">Must bring</span>' : '') +
            (x.p.note && !isMust(x.p.note) ? '<div class="muted small">' + esc(x.p.note) + '</div>' : '') +
            tagsHtml + '</div>' + whoIn + '</li>';
        }).join('');

        return '<section class="panel"><h2>Packing list</h2>' +
          whoBar +
          '<div class="small muted" style="margin-bottom:6px">' + esc(ps.label) + '</div><div class="meter" style="margin-bottom:14px"><i style="width:' + (ps.total ? ps.done / ps.total * 100 : 0) + '%"></i></div>' +
          (S.edit ? '' : '<div class="filters">' + f('all', 'All') + f('todo', 'To pack') + f('done', 'Packed') + f('must', 'Must bring') + f('nocarrier', 'No carrier') + memberFilterHtml + '</div>') +
          (list ? '<ul class="pack' + (S.edit ? ' edit' : '') + '">' + list + '</ul>' : '<p class="empty">' + (t.pack.length ? 'No items match this filter.' : 'No packing items yet. Tap + Add item.') + '</p>') +
          '<div class="addbar"><button class="btn sm sign" type="button" data-add="pack">+ Add item</button></div>' + '</section>';
      }

      function viewMinyak(t) {
        var lim = getLimiter(t);
        if (!lim) return '<section class="panel"><h2>Fuel monitor</h2><p class="empty">Enter full-tank range for members (e.g. "260 km") on the <b>Members</b> tab to track distances between fuel stops.</p></section>';
        var any = false;
        var blocks = t.days.map(function (d) {
          var a = analyze(d, lim.range); if (!a.length) return ''; any = true;
          return '<section class="panel"><h2>' + esc(d.label) + (d.sub ? ' · ' + esc(d.sub) : '') + '</h2>' + a.map(function (x) {
            var lv = level(x.ratio);
            return '<div class="leg ' + (x.fuel ? 'reset' : '') + '"><div class="where">' + esc(shortAct(x.act)) + '<div class="muted small num">+' + x.km + ' km · ' + esc(x.t) + '</div></div>' +
              '<div class="meter ' + lv + '"><i style="width:' + Math.min(100, x.ratio * 100) + '%"></i></div>' +
              '<div class="val">' + Math.round(x.cum) + ' km' + (lv ? '<br><span class="pill ' + lv + '">' + (lv === 'red' ? 'Over limit' : 'Getting low') + '</span>' : '') + '</div></div>';
          }).join('') + '</section>';
        }).join('');
        return '<section class="panel"><h2>Fuel monitor</h2>' +
          limiterSelectorHtml(t, lim) +
          '<p class="muted small" style="margin:0">Each row shows cumulative distance since the last fill-up; the fuel icon indicates a refuel stop. Distances are read from "~N km" in schedule comments, assuming a full tank at the start of each day.</p></section>' +
          (any ? blocks : '<section class="panel"><p class="empty">No distance estimates ("~N km") found in schedule comments.</p></section>');
      }

      /* ---------- finance: running fund + payment log ---------- */
      function fmtRM(n) {
        var v = +n || 0;
        return (v < 0 ? '-' : '') + 'RM ' + Math.abs(v).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      function fundKey(nm) { return key('cp', 'fund', encodeURIComponent(String(nm).toLowerCase())); }
      function paidRows(t) {
        var names = memberNames(t), pp = +t.fund || 0, entries = t.payments || [];
        return names.map(function (nm) {
          var low = nm.toLowerCase();
          var mine = entries.filter(function (p) { return String(p.who || '').trim().toLowerCase() === low; });
          var legacy = !mine.length && !!S.state[fundKey(nm)];
          var paid = legacy ? pp : mine.reduce(function (a, p) { return a + (+p.amount || 0); }, 0);
          return { name: nm, paid: paid, legacy: legacy, pct: pp ? Math.min(100, paid / pp * 100) : 0, lunas: pp > 0 && paid >= pp - 0.005 };
        });
      }
      function finData(t) {
        var names = memberNames(t), pp = +t.fund || 0, entries = t.payments || [], rows = paidRows(t);
        var collected = entries.reduce(function (a, p) { return a + (+p.amount || 0); }, 0) +
          rows.reduce(function (a, r) { return a + (r.legacy ? r.paid : 0); }, 0);
        var spent = (t.expenses || []).reduce(function (a, e) { return a + (+e.amount || 0); }, 0);
        var target = names.length * pp;
        return {
          names: names, pp: pp, target: target, collected: collected, spent: spent, rows: rows,
          lunasN: rows.filter(function (r) { return r.lunas; }).length,
          cash: collected - spent,
          outstanding: target - collected
        };
      }
      function transactions(t) {
        var list = [];
        (t.payments || []).forEach(function (p) { list.push({ ts: p.ts || 0, kind: 'pay', label: p.who, note: p.note, amount: +p.amount || 0 }); });
        (t.expenses || []).forEach(function (e) { list.push({ ts: e.ts || 0, kind: 'exp', label: e.item, note: e.note, amount: -(+e.amount || 0) }); });
        list.sort(function (a, b) { return a.ts - b.ts; });
        var bal = 0;
        list.forEach(function (x) { bal += x.amount; x.bal = bal; });
        return list;
      }
      /* old tick-box payments become one log entry the first time the log is changed */
      function legacyMigrate(x) {
        var entries = x.payments || [];
        memberNames(x).forEach(function (nm) {
          var low = nm.toLowerCase();
          var has = entries.some(function (p) { return String(p.who || '').trim().toLowerCase() === low; });
          if (!has && S.state[fundKey(nm)]) entries.push({ uid: nextUid(entries), who: nm, amount: +x.fund || 0, note: 'Old tick-box payment', ts: 0 });
        });
        x.payments = entries;
      }
      function addPayment(who, amt, note) {
        mutate(function (x) {
          legacyMigrate(x);
          x.payments.push({ uid: nextUid(x.payments), who: who, amount: amt, note: note || '', ts: Date.now() });
        }, true);
      }
      function addExpense(item, amt, note) {
        mutate(function (x) {
          x.expenses.push({ uid: nextUid(x.expenses), item: item, amount: amt, note: note || '', ts: Date.now() });
        }, true);
      }
      function finHidden() { try { return JSON.parse(store.get('konvoi.finHide') || '{}') || {}; } catch (e) { return {}; } }
      function viewFinance(t) {
        var f = finData(t), editing = S.edit, ex = t.expenses || [], entries = t.payments || [];
        var stat = function (v, l, money) { return '<div class="stat"><b class="num' + (money ? ' money' : '') + '">' + v + '</b><span>' + l + '</span></div>'; };
        var cashCls = f.cash < -0.005 ? 'red' : (f.cash > 0.005 ? 'ok' : '');
        var outCls = f.outstanding > 0.005 ? 'amber' : (f.outstanding < -0.005 ? 'ok' : '');
        var outTxt = f.outstanding > 0.005 ? fmtRM(f.outstanding) + ' still to collect' : (f.outstanding < -0.005 ? fmtRM(-f.outstanding) + ' surplus' : 'Fully collected');
        var opts = function (cur, blank) {
          return (blank ? '<option value="">— Select —</option>' : '') + f.names.map(function (nm) {
            return '<option value="' + esc(nm) + '"' + (cur && String(cur).trim().toLowerCase() === nm.toLowerCase() ? ' selected' : '') + '>' + esc(nm) + '</option>';
          }).join('');
        };
        var top = '<section class="panel"><div class="fin-total">' +
          '<div><span class="small muted">Cash on hand</span><b class="num ' + cashCls + '">' + fmtRM(f.cash) + '</b>' +
          '<span class="small muted">Collected minus spent. Goes red only if more was spent than collected.</span></div>' +
          '<label class="fin-pp"><span class="small muted">Per person (RM)</span>' +
          '<input type="number" min="0" step="0.01" class="ed" data-ed="fund" data-id="fund" data-f="pp" value="' + (f.pp || '') + '" placeholder="0.00" aria-label="Per person (RM)"></label>' +
          '</div>' +
          '<div class="stats" style="margin-top:12px">' + stat(fmtRM(f.target), 'Target', true) + stat(fmtRM(f.collected), 'Collected', true) +
          stat(fmtRM(f.spent), 'Spent', true) + stat(f.lunasN + '/' + f.names.length, 'Settled') + '</div>' +
          '<p class="small" style="margin:10px 0 0"><span class="pill ' + outCls + '">' + outTxt + '</span></p></section>';

        var members = !f.names.length ? '<p class="empty">Add members on the Members tab first.</p>' :
          '<div class="fin-stack">' + f.rows.map(function (r, i) {
            var pill = !f.pp ? '' : (r.lunas ? '<span class="pill ok">Lunas</span>' : '<span class="pill amber">Baki ' + fmtRM(f.pp - r.paid) + '</span>');
            var quick = [10, 20, 50].map(function (a) {
              return '<button class="btn sm" type="button" data-pay="' + esc(r.name) + '" data-amt="' + a + '">+RM' + a + '</button>';
            }).join('');
            return '<div class="fin-block"><div class="fin-head"><b>' + esc(r.name) + '</b>' +
              (r.legacy ? '<span class="pill">Old payment</span>' : '') + pill + '</div>' +
              '<div class="meter"><i style="width:' + r.pct + '%"></i></div>' +
              '<div class="num small">' + fmtRM(r.paid) + ' of ' + fmtRM(f.pp) + '</div>' +
              '<div class="fin-quick">' + quick +
              '<span class="fin-custom"><input type="number" min="0" step="0.01" id="cust-' + i + '" placeholder="RM" aria-label="Custom amount for ' + esc(r.name) + '">' +
              '<button class="btn sm" type="button" data-paycustom="' + esc(r.name) + '" data-idx="' + i + '">Add</button></span></div></div>';
          }).join('') + '</div>';
        var members_panel = '<section class="panel"><h2>Per member</h2>' + members + '</section>';

        var form = !f.names.length ? '' : '<div style="margin-bottom:10px"><button class="btn sm sign" type="button" data-addpay-modal="1">' + ic('plus', 'sm') + ' Add payment</button></div>';
        var legacyN = f.rows.filter(function (r) { return r.legacy; }).length;
        var log = (entries.length ? '<ul class="list">' + entries.slice().reverse().map(function (p) {
            return '<li><span class="grow"><b>' + esc(p.who) + '</b>' + (p.note ? ' <span class="muted small">· ' + esc(p.note) + '</span>' : '') + '</span>' +
              '<span class="num pay-in">+' + fmtRM(p.amount) + '</span>' +
              '<button class="pen" type="button" data-rm="pay" data-id="' + p.uid + '" aria-label="Delete payment">✕</button>' + '</li>';
          }).join('') + '</ul>' : '<p class="empty">No payments logged yet.</p>') +
          (legacyN ? '<p class="muted small">' + legacyN + ' member(s) have an old tick-box payment. It moves into this log when you add a new payment.</p>' : '');
        var fh = finHidden();
        var togg = function (k) { return '<button class="btn sm" type="button" data-fintoggle="' + k + '" aria-expanded="' + (fh[k] ? 'false' : 'true') + '">' + (fh[k] ? 'Show' : 'Hide') + '</button>'; };
        var pay_panel = '<section class="panel"><div class="fin-sec-head"><h2>Payment log</h2>' + togg('pay') + '</div>' + form +
          (fh.pay ? '<p class="muted small fin-collapsed">Log hidden. Tap Show to see ' + entries.length + ' payment(s).</p>' : log) + '</section>';

        var expForm = '<div style="margin-bottom:10px"><button class="btn sm sign" type="button" data-addexp-modal="1">' + ic('plus', 'sm') + ' Add expense</button></div>';
        var exHtml = ex.map(function (e) {
          if (editing) return '<div class="fin-row"><div class="fin-edit">' +
            inp('exp', e.uid, 'item', e.item, 'Item') +
            '<input type="number" min="0" step="0.01" class="ed" data-ed="exp" data-id="' + e.uid + '" data-f="amount" value="' + (e.amount || '') + '" placeholder="RM" aria-label="Amount">' +
            inp('exp', e.uid, 'note', e.note, 'Note (optional)', ' style="grid-column:1/-1"') +
            '<button class="btn sm danger" type="button" data-rm="exp" data-id="' + e.uid + '">Delete</button></div></div>';
          return '<div class="fin-row"><span class="grow"><b>' + esc(e.item || 'Untitled') + '</b>' +
            (e.note ? '<div class="small muted">' + linkify(e.note) + '</div>' : '') + '</span><span class="amt exp-out">-' + fmtRM(e.amount) + '</span><button class="pen" type="button" data-edopen="exp:' + e.uid + '" aria-label="Edit expense">' + ic('edit', 'sm') + '</button></div>';
        }).join('');
        var spend = '<section class="panel"><h2>Expenses</h2>' + expForm +
          (exHtml || '<p class="empty">No expenses yet.</p>') + '</section>';

        var tx = transactions(t).slice().reverse();
        var txHtml = tx.length ? '<ul class="list">' + tx.map(function (x) {
          var sign = x.amount >= 0 ? '+' : '-';
          var cls = x.kind === 'pay' ? 'ok' : 'red';
          return '<li><span class="grow"><b>' + esc(x.label || 'Untitled') + '</b>' + (x.note ? ' <span class="muted small">· ' + esc(x.note) + '</span>' : '') + '</span>' +
            '<span class="pill ' + cls + '">' + sign + fmtRM(Math.abs(x.amount)) + '</span>' +
            '<span class="small muted num">bal ' + fmtRM(x.bal) + '</span></li>';
        }).join('') + '</ul>' : '<p class="empty">No transactions yet.</p>';
        var txPanel = '<section class="panel"><div class="fin-sec-head"><h2>Recent activity</h2>' + togg('tx') + '</div>' +
          (fh.tx ? '<p class="muted small fin-collapsed">Hidden. Tap Show to see the latest payments and expenses.</p>' :
          '<p class="muted small" style="margin-top:0">Every payment and expense, newest first, with the running cash balance after it.</p>' + txHtml) + '</section>';

        return top + members_panel + pay_panel + spend + txPanel;
      }

      function blankTrip() {
        return { name: 'New Trip', limiterUid: null, days: [], members: [], notes: [], pack: [], packNotes: [], warnings: [] };
      }
      function viewWelcome() {
        return '<section class="panel"><h2>Plan your first trip</h2><p class="muted">Keep your schedule, members, packing list, and fuel stops together in one place.</p>' +
          '<div class="links"><button class="btn sign" type="button" data-new="1">+ New Trip</button><button class="btn" type="button" data-pick="1">Import .xlsx</button><button class="btn" type="button" data-loadsample="1">Load sample trip</button></div></section>';
      }
      var VIEWS = { summary: viewRingkasan, schedule: viewJadual, chat: viewChat, members: viewAhli, packing: viewBarangan, ride: viewRide, finance: viewFinance };
      function renderWhoModal() {
        var wm = $('whoModal'), wc = $('whoCard'); if (!wm || !wc) return;
        var tr = trip();
        if (!tr || S.who) { wm.hidden = true; wm.dataset.shown = '0'; return; }
        if (wm.dataset.shown === '1') return;
        var names = memberNames(tr.data);
        wc.innerHTML = '<h2 id="whoTitle">Who are you?</h2><p class="muted" style="margin:6px 0 14px">Pick your name so chat, packing and live location know it is you.</p>' +
          (names.length ? '<div class="links">' + names.map(function (nm) { return '<button class="chip" type="button" data-iam="' + esc(nm) + '">' + esc(nm) + '</button>'; }).join('') + '</div>' : '') +
          '<div class="chat-name"><input class="ed" id="modalName" type="text" maxlength="24" placeholder="' + (names.length ? 'Not listed? Type your name' : 'Your name') + '" aria-label="Your name"><button class="btn sm sign" type="button" data-modalname="1">Join</button></div>';
        wm.hidden = false; wm.dataset.shown = '1';
      }
      function render() {
        renderHeader();
        renderWhoModal();
        renderFmBar();
        var dtEl = document.querySelector && document.querySelector('.daytabs'), dtl = dtEl ? dtEl.scrollLeft : 0;
        if (!trip()) { parkRideMap(); $('main').innerHTML = viewWelcome(); wireDrop(); return; }
        var t = trip().data;
        $('btnEdit').setAttribute('aria-pressed', S.edit); var etx = $('btnEditTxt'); if (etx) etx.textContent = S.edit ? 'Done' : 'Edit all';
        parkRideMap();
        $('main').innerHTML = (S.edit ? '<div class="banner">Edit mode active. Changes are saved and synced automatically.</div>' : '') + VIEWS[S.tab](t);
        if (S.tab === 'ride') mountRideMap();
        chatWatch();
        wireDrop();
        var dt2 = document.querySelector && document.querySelector('.daytabs'); if (dt2 && dtl) dt2.scrollLeft = dtl;
        var mn = $('main');
        if (S.lastTab !== S.tab) { S.lastTab = S.tab; if (mn.classList) { mn.classList.remove('fade'); void mn.offsetWidth; mn.classList.add('fade'); } }
        if (document.body) document.body.classList.toggle('chat-mode', S.tab === 'chat' && !!S.who);
        if (S.tab === 'chat') afterChatRender();
      }
      function rerenderSoft() {
        chatWatch();
        if (S.tab === 'ride') refreshBbMarkers();
        if (S.tab === 'chat' && $('chatLog')) { updateChat(); return; }
        var a = document.activeElement;
        if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a.type !== 'checkbox'))) { S.pendingRender = true; return; }
        S.pendingRender = false;
        render();
      }

      /* ---------- import ---------- */
      var toastT;
      function toast(msg, undo) {
        var el = $('toast'); el.textContent = msg; el.hidden = false;
        if (undo) { var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.onclick = function () { el.hidden = true; undo(); }; el.appendChild(b); }
        clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, undo ? 8000 : 4500);
      }
      function toastAsk(msg, yesLabel, noLabel, onYes) {
        var el = $('toast'); el.textContent = msg; el.hidden = false;
        var by = document.createElement('button'); by.type = 'button'; by.className = 'sign'; by.textContent = yesLabel;
        by.onclick = function () { el.hidden = true; onYes(); };
        var bn = document.createElement('button'); bn.type = 'button'; bn.textContent = noLabel;
        bn.onclick = function () { el.hidden = true; };
        el.appendChild(by); el.appendChild(bn);
        clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 15000);
      }
      function remindedKey(dayId, rowUid) { return 'konvoi.remind.' + S.tripId + '.' + dayId + '_' + rowUid; }
      function checkScheduleReminders() {
        var tr = trip(); if (!tr) return;
        var x = tr.data, li = liveInfo(x); if (li.mode !== 'live') return;
        var d = li.day, m = mins(d.rows), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
        for (var i = 0; i < d.rows.length; i++) {
          var r = d.rows[i];
          if (m[i] == null || m[i] > nowM) continue;
          if (S.state[key('d', d.id, r.uid)]) continue;
          var rk = remindedKey(d.id, r.uid);
          if (store.get(rk)) continue;
          store.set(rk, '1');
          toastAsk('Dah lepas ' + (r.t || '') + ' — ' + shortAct(r.act) + '. Tandakan siap?', 'Ya', 'Belum lagi', function () {
            setState(key('d', d.id, r.uid), true);
            if (S.who) sendSys(S.who + ' completed: ' + shortAct(r.act));
            render();
          });
          break;
        }
      }
      function importFile(file) {
        if (!file) return;
        if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) { toast('File must be a .xlsx spreadsheet.'); return; }
        if (!window.XLSX) { toast('Excel reader failed to load. Check your connection and try again.'); return; }
        var fr = new FileReader();
        fr.onerror = function () { toast('Could not read the file.'); };
        fr.onload = function () {
          try {
            var wb = XLSX.read(new Uint8Array(fr.result), { type: 'array' }), sheets = {};
            wb.SheetNames.forEach(function (n) { sheets[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null, blankrows: true }); });
            var data = ensureIds(parseTrip(sheets, file.name));
            if (!data.days.length && !data.members.length && !data.pack.length) { toast('No recognised sheets found. Check the Files tab for supported formats.'); return; }
            var id = 't' + Date.now().toString(36);
            var rec = { id: id, name: data.name, data: data };
            S.imported.push(rec); saveTrips();
            S.tripId = id; S.day = null; store.set('konvoi.trip', id); S.tab = 'summary'; ensureRoomInUrl(roomId);
            writeTripSections(id, null, data);
            render();
            toast(data.name + ': ' + data.days.length + ' days, ' + data.members.length + ' members, ' + data.pack.length + ' items.');
          } catch (e) { toast('Could not parse the file as an Excel workbook.'); }
        };
        fr.readAsArrayBuffer(file);
      }
      function wireDrop() {
        var d = $('drop'); if (!d) return;
        d.ondragover = function (e) { e.preventDefault(); d.classList.add('over'); };
        d.ondragleave = function () { d.classList.remove('over'); };
        d.ondrop = function (e) { e.preventDefault(); d.classList.remove('over'); importFile(e.dataTransfer.files[0]); };
      }
      window.addEventListener('dragover', function (e) { e.preventDefault(); });
      window.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0]); });

      /* ---------- events ---------- */
      document.addEventListener('click', function (e) {
        if (!e.target.closest('.c-drop') && S.openCarrierMenu != null) {
          S.openCarrierMenu = null;
          document.querySelectorAll('.c-menu.open').forEach(function (m) { m.classList.remove('open'); });
        }
        var b = e.target.closest('[data-tab],[data-day],[data-filter],[data-pick],[data-open],[data-del],[data-delyes],[data-delno],[data-add],[data-pay],[data-paycustom],[data-addpay],[data-addpay-modal],[data-preset],[data-addexp],[data-addexp-modal],[data-fmadd-modal],[data-rm],[data-resetedit],[data-new],[data-loadsample],[data-picklim],[data-iam],[data-switchme],[data-setfilter],[data-export],[data-copylink],[data-syncnow],[data-cmenu],[data-cclose],[data-recap],[data-recapclose],[data-recapdl],[data-recapshare],[data-shiftyes],[data-shiftno],[data-wxview],[data-fmplay],[data-fmdel],[data-fmstop],[data-fmbartoggle],[data-fmadd],[data-radio],[data-radioclose],[data-radioauto],[data-fitall],[data-livetrack],[data-zoom],[data-closezoom],[data-react],[data-replymsg],[data-replycancel],[data-pin],[data-unpin],[data-chatbell],[data-chatloc],[data-chatimg],[data-rainmust],[data-attview],[data-attall],[data-quickpack],[data-clearchat],[data-emojitoggle],[data-emoji],[data-editmsg],[data-editcancel],[data-quick],[data-modalname],[data-locstart],[data-locstop],[data-sos],[data-addfuel],[data-msg],[data-delmsg],[data-chatname],[data-edopen],[data-edclose],[data-fintoggle],#btnEdit,#btnImport,#btnShareLink,#btnSyncNow');
        if (!b) return;
        var d = b.dataset;
        if (d.cmenu != null) {
          S.openCarrierMenu = (String(S.openCarrierMenu) === String(d.cmenu)) ? null : d.cmenu;
          render();
          return;
        }
        if (d.cclose) {
          S.openCarrierMenu = null;
          render();
          return;
        }
        if (d.edopen) {
          var epParts = d.edopen.split(':'), ekType = epParts[0], ekId = epParts.slice(1).join(':');
          if (ekType === 'day') { openDayModal(ekId); return; }
          if (ekType === 'row') { openRowModal(S.day, ekId); return; }
          if (ekType === 'mem') { openMemberModal(ekId); return; }
          if (ekType === 'pack') { openPackModal(ekId); return; }
          if (ekType === 'note') { openNoteModal(+ekId); return; }
          if (ekType === 'exp') { openExpenseModal(ekId); return; }
          S.editKeys[d.edopen] = 1; render(); return;
        }
        if (d.addpayModal) { openPaymentModal(); return; }
        if (d.addexpModal) { openExpenseModal(); return; }
        if (d.fmaddModal) { openFmAddModal(); return; }
        if (d.edclose) { delete S.editKeys[d.edclose]; render(); return; }
        if (d.chatname) {
          var nv = (($('chatName') || {}).value || '').trim();
          if (!nv) { toast('Enter a name.'); return; }
          S.who = nv.slice(0, 24); store.set('konvoi.who', S.who); render(); return;
        }
        if (d.delmsg) { queueWrite('chat/' + d.delmsg, null); S.chatSel = ''; if (S.chatEdit === d.delmsg) cancelEdit(); updateChat(); return; }
        if (d.msg) { S.chatSel = S.chatSel === d.msg ? '' : d.msg; updateChat(); return; }
        if (d.zoom) { $('lbImg').src = b.src; $('lightbox').hidden = false; return; }
        if (d.closezoom) { $('lightbox').hidden = true; return; }
        if (d.react) {
          var rp = d.react.split('|'), rk = 'chat/' + rp[0] + '/x/k' + rp[1] + '/' + fbKey(S.who || '');
          if (!S.who) { toast('Pick your name first.'); return; }
          var rmsg = chatList().filter(function (m) { return m.id === rp[0]; })[0], ro = rmsg && rmsg.x['k' + rp[1]];
          queueWrite(rk, ro && ro[fbKey(S.who)] ? null : true); S.chatSel = ''; updateChat(); return;
        }
        if (d.replymsg) { S.chatReply = d.replymsg; S.chatSel = ''; updateChat(); var ri = $('chatIn'); if (ri) ri.focus(); return; }
        if (d.replycancel) { S.chatReply = ''; updateChat(); return; }
        if (d.pin) {
          if (!isAdmin()) return;
          var pm = chatList().filter(function (m) { return m.id === d.pin; })[0];
          if (pm) queueWrite('pin', { n: pm.n, t: previewOf(pm).slice(0, 200), ts: Date.now() });
          S.chatSel = ''; updateChat(); toast('Pinned.'); return;
        }
        if (d.unpin) { if (isAdmin()) { queueWrite('pin', null); updateChat(); } return; }
        if (d.chatbell) {
          if (store.get('konvoi.notif') === '1') { store.set('konvoi.notif', '0'); toast('System alerts off.'); render(); return; }
          var done = function () { store.set('konvoi.notif', '1'); toast('Alerts on. In-app popups always work; system alerts need the app open or installed.'); render(); };
          if (window.Notification && Notification.permission === 'default') Notification.requestPermission().then(done, done); else done();
          return;
        }
        if (d.chatloc) { if (S.who) sendLocMsg(); else toast('Pick your name first.'); return; }
        if (d.chatimg) { var fi = $('chatImgIn'); if (fi && S.who) fi.click(); return; }
        if (d.recap) { openRecap(); return; }
        if (d.recapclose) { var rc = $('recap'); rc.hidden = true; rc.innerHTML = ''; return; }
        if (d.recapdl) { downloadRecap(); return; }
        if (d.recapshare) { shareRecap(); return; }
        if (d.fmplay) { if (S.radioOpen) { pttStop(); S.radioOpen = false; var rr2 = $('radio'); rr2.hidden = true; rr2.innerHTML = ''; } fmPlay(d.fmplay, d.fmname); return; }
        if (d.fmdel) { fmRemove(+d.fmdel); return; }
        if (d.fmstop) { fmStop(); return; }
        if (d.fmbartoggle) { if (S.fmUrl) fmPlay(S.fmUrl, S.fmName); return; }
        if (d.fmadd) {
          var ni = $('fmNameIn'), ui = $('fmUrlIn');
          fmAdd((ni && ni.value || '').trim(), (ui && ui.value || '').trim());
          return;
        }
        if (d.radio) { if (S.fmPlaying) fmStop(); openRadio(); return; }
        if (d.radioclose) { pttStop(); S.radioOpen = false; var rr = $('radio'); rr.hidden = true; rr.innerHTML = ''; return; }
        if (d.radioauto) { store.set('konvoi.radioauto', b.checked ? '1' : '0'); return; }
        if (d.fitall) { bbFitNow(); return; }
        if (d.livetrack) { S.liveTrack = !S.liveTrack; refreshBbMarkers(); return; }
        if (d.emojitoggle) { var ep = $('emoPanel'); if (ep) ep.hidden = !ep.hidden; return; }
        if (d.emoji) {
          var et = $('chatIn');
          if (et) { var a1 = et.selectionStart || 0, b1 = et.selectionEnd || 0; et.value = et.value.slice(0, a1) + d.emoji + et.value.slice(b1); et.selectionStart = et.selectionEnd = a1 + d.emoji.length; et.focus(); et.dispatchEvent(new Event('input')); }
          return;
        }
        if (d.editmsg) {
          var em = chatList().filter(function (m) { return m.id === d.editmsg; })[0]; if (!em) return;
          S.chatEdit = em.id; S.chatSel = ''; updateChat();
          var et2 = $('chatIn'); if (et2) { et2.value = em.t; et2.focus(); et2.dispatchEvent(new Event('input')); }
          var bar = $('chatEditBar'); if (bar) bar.hidden = false;
          return;
        }
        if (d.editcancel) { cancelEdit(); return; }
        if (d.clearchat) {
          if (!isAdmin()) return;
          if (!chatList().length) { toast('Chat is already empty.'); return; }
          if (confirm('Delete ALL messages in this room for everyone? This cannot be undone.')) {
            queueWrite('chat', null); S.chatSel = ''; cancelEdit(); updateChat(true); toast('Chat cleared.');
          }
          return;
        }
        if (d.attview) { S.attView = d.attview; S.attAll = false; render(); return; }
        if (d.attall) { S.attAll = !S.attAll; render(); return; }
        if (d.quickpack) {
          var qt = trip(), qw = qt && getActiveMember(qt.data);
          if (!qw) { toast('Pick your name first.'); return; }
          setState(packMemberKey(d.quickpack, qw), true); toast('Marked as packed.'); render(); return;
        }
        if (d.wxview) { S.wxCompact = !S.wxCompact; render(); return; }
        if (d.shiftyes) {
          var sp = d.shiftyes.split('|');
          mutate(function (x) { var dd = x.days.filter(function (dy) { return dy.id === sp[0]; })[0], r = dd && byUid(dd.rows, sp[1]); if (r) r.t = sp[2]; });
          setState(key('shiftsk', sp[0], sp[1]), true); toast('Schedule updated to ' + sp[2] + '.'); render(); return;
        }
        if (d.shiftno) {
          var sn = d.shiftno.split('|'); setState(key('shiftsk', sn[0], sn[1]), true); render(); return;
        }
        if (d.rainmust) {
          mutate(function (x) {
            var hit = false;
            x.pack.forEach(function (p) { if (/rain|hujan/i.test(p.item)) { hit = true; if (!isMust(p.note)) p.note = (p.note ? p.note + ' · ' : '') + 'must'; } });
            if (!hit) x.pack.push({ uid: nextUid(x.pack), item: 'Raincoat', who: '', note: 'must' });
          });
          toast('Raincoat marked as must.'); render(); return;
        }
        if (d.quick) { if (S.who) sendChat(d.quick); return; }
        if (d.modalname) {
          var mv = (($('modalName') || {}).value || '').trim();
          if (!mv) { toast('Enter a name.'); return; }
          S.who = mv.slice(0, 24); store.set('konvoi.who', S.who); render(); return;
        }
        if (d.locstart) { startShare(); return; }
        if (d.locstop) { stopShare(); return; }
        if (d.sos) { sendSOS(); return; }
        if (d.addfuel) {
          var ft = trip().data, ftot = fuelTotal(ft, ridePrice());
          if (ftot <= 0) { toast('Enter the petrol price and tank sizes first.'); return; }
          addExpense('Minyak (est.)', Math.round(ftot * 100) / 100, 'Estimated from ~' + Math.round(tripKm(ft)) + ' km');
          toast('Added to expenses.'); return;
        }
        if (b.id === 'btnEdit') { S.edit = !S.edit; render(); return; }
        if (b.id === 'btnSyncNow' || d.syncnow) { forceSyncNow(); return; }
        if (b.id === 'btnShareLink' || d.copylink) { copyShareLink(); return; }
        if (d.export) { if (trip()) exportExcel(trip().data); return; }
        if (d.iam) { S.who = d.iam; store.set('konvoi.who', S.who); render(); toast('Hi ' + d.iam + '. You can now tick your items.'); return; }
        if (d.switchme) { if (confirm('Switch identity? You will need to pick your name again.')) { S.who = ''; store.set('konvoi.who', ''); render(); } return; }
        if (d.picklim) {
          setState(key('lim', 'uid'), d.picklim);
          mutate(function (x) { x.limiterUid = d.picklim; }, true);
          toast('Fuel Range Reference updated.');
          return;
        }
        if (d.new) { openNewTripModal(); return; }
        if (d.loadsample) { S.hideSample = false; store.set('konvoi.hideSample', '0'); S.tripId = 'dec2026'; queueWrite('meta/hideSample', null); render(); return; }
        if (d.resetedit) { delete S.edits.dec2026; store.set('konvoi.edits', JSON.stringify(S.edits)); queueWrite('trips/dec2026', null); render(); toast('Restored to the original trip.'); return; }
        if (d.fintoggle) { var fhs = finHidden(); fhs[d.fintoggle] = !fhs[d.fintoggle]; store.set('konvoi.finHide', JSON.stringify(fhs)); render(); return; }
        if (d.pay) { addPayment(d.pay, +d.amt); return; }
        if (d.preset) { var pi = $('finItem'); if (pi) pi.value = d.preset; return; }
        if (d.addexp) {
          var ei = (($('finItem') || {}).value || '').trim(), ea = parseFloat(($('finExAmt') || {}).value) || 0, en = (($('finExNote') || {}).value || '').trim();
          if (!ei || ea <= 0) { toast('Enter an item and an amount.'); return; }
          addExpense(ei, ea, en); return;
        }
        if (d.paycustom != null) {
          var ci = $('cust-' + b.dataset.idx), ca = parseFloat(ci ? ci.value : '') || 0;
          if (ca <= 0) { toast('Enter an amount first.'); return; }
          addPayment(d.paycustom, ca, ''); return;
        }
        if (d.addpay) {
          var pw = ($('finWho') || {}).value || '', pa = parseFloat(($('finAmt') || {}).value) || 0, pn = (($('finNote') || {}).value || '').trim();
          if (!pw || pa <= 0) { toast('Pick a member and enter an amount.'); return; }
          addPayment(pw, pa, pn); return;
        }
        if (d.add) {
          if (d.add === 'pack') { openPackModal(); return; }
          if (d.add === 'mem') { openMemberModal(); return; }
          if (d.add === 'exp') { openExpenseModal(); return; }
          if (d.add === 'note') { openNoteModal(); return; }
          if (d.add === 'row') { openRowModal(d.did || S.day); return; }
          if (d.add === 'day') { openDayModal(); return; }
          return;
        }
        if (d.rm) {
          mutate(function (x) {
            var keep = function (arr) { return arr.filter(function (y) { return String(y.uid) !== d.id; }); };
            if (d.rm === 'pack') x.pack = keep(x.pack);
            else if (d.rm === 'mem') {
              x.members = keep(x.members);
              if (String(x.limiterUid) === d.id) x.limiterUid = null;
              if (String(S.state[key('lim', 'uid')]) === d.id) setState(key('lim', 'uid'), '');
            }
            else if (d.rm === 'note') { x.notes = x.notes.concat(x.packNotes); x.packNotes = []; x.notes.splice(+d.id, 1); }
            else if (d.rm === 'pay') x.payments = keep(x.payments);
            else if (d.rm === 'exp') x.expenses = keep(x.expenses);
            else if (d.rm === 'row') { var dy = findDay(x, d.did); if (dy) dy.rows = keep(dy.rows); }
            else if (d.rm === 'day') { x.days = x.days.filter(function (y) { return y.id !== d.id; }); S.day = null; }
          }, true, 'Deleted.');
          return;
        }
        if (b.id === 'btnImport' || d.pick) { $('fileIn').click(); return; }
        if (d.setfilter) S.filter = d.setfilter;
        if (d.tab) { S.tab = d.tab; store.set('konvoi.tab', S.tab); ensureRoomInUrl(roomId); window.scrollTo(0, 0); }
        else if (d.day) S.day = d.day;
        else if (d.filter) S.filter = d.filter;
        else if (d.open) { S.tripId = d.open; S.day = null; store.set('konvoi.trip', S.tripId); }
        else if (d.del) S.confirmDel = d.del;
        else if (d.delno) S.confirmDel = null;
        else if (d.delyes) {
          if (d.delyes === 'dec2026') { S.hideSample = true; store.set('konvoi.hideSample', '1'); queueWrite('meta/hideSample', true); }
          else { S.imported = S.imported.filter(function (x) { return x.id !== d.delyes; }); saveTrips(); queueWrite('trips/' + d.delyes, null); }
          if (S.tripId === d.delyes) S.tripId = ''; S.confirmDel = null;
        }
        render();
      });

      document.addEventListener('change', function (e) {
        var el = e.target;
        if (el.id === 'fileIn') { importFile(el.files[0]); el.value = ''; return; }
        if (el.id === 'tripSel') { S.tripId = el.value; S.day = null; store.set('konvoi.trip', S.tripId); render(); return; }
        if (el.dataset.pickwho) {
          S.who = el.value;
          store.set('konvoi.who', S.who);
          render();
          return;
        }
        if (el.dataset.filtermember) {
          S.filter = el.value || 'all';
          render();
          return;
        }
        if (el.dataset.ctoggle != null) {
          var uid = el.dataset.ctoggle, val = el.dataset.cval;
          var curTrip = trip();
          if (!curTrip) return;
          var names = memberNames(curTrip.data);
          var pObj = byUid(curTrip.data.pack, uid);
          var rawWho = S.state[key('w', uid)] != null ? S.state[key('w', uid)] : (pObj ? pObj.who : '');
          var parsed = parseCarriers(rawWho, names);
          if (val === 'ALL') {
            parsed = parsed.all ? { all: false, picked: [], extra: '' } : { all: true, picked: [], extra: '' };
          } else {
            parsed.all = false;
            var idx = parsed.picked.indexOf(val);
            if (idx > -1) parsed.picked.splice(idx, 1);
            else parsed.picked.push(val);
          }
          var formatted = formatCarriers(parsed);
          setState(key('w', uid), formatted);
          mutate(function (x) { var p = byUid(x.pack, uid); if (p) p.who = formatted; }, false);
          S.openCarrierMenu = uid;
          render();
          return;
        }
        if (el.dataset.ccustom != null) {
          var cuid = el.dataset.ccustom;
          var curTrip2 = trip();
          if (!curTrip2) return;
          var names2 = memberNames(curTrip2.data);
          var pObj2 = byUid(curTrip2.data.pack, cuid);
          var rawWho2 = S.state[key('w', cuid)] != null ? S.state[key('w', cuid)] : (pObj2 ? pObj2.who : '');
          var parsed2 = parseCarriers(rawWho2, names2);
          parsed2.all = false;
          parsed2.extra = el.value.trim();
          var formatted2 = formatCarriers(parsed2);
          setState(key('w', cuid), formatted2);
          mutate(function (x) { var p = byUid(x.pack, cuid); if (p) p.who = formatted2; }, false);
          S.openCarrierMenu = cuid;
          render();
          return;
        }
        if (el.dataset.setlimiter) {
          setState(key('lim', 'uid'), el.value);
          mutate(function (x) { x.limiterUid = el.value || null; }, true);
          toast('Fuel Range Reference updated.');
          return;
        }
        if (el.dataset.rideprice != null) { setState(key('ride', 'price'), el.value); render(); return; }
        if (el.dataset.rc != null) {
          if (!S.who) { el.checked = false; toast('Pick your name first.'); return; }
          setState(key('rc', el.dataset.rc, encodeURIComponent(S.who.toLowerCase())), el.checked); render(); return;
        }
        if (el.dataset.done) {
          var p = el.dataset.done.split('_');
          touchPresence();
          setState(key('d', p[0], p[1]), el.checked);
          if (el.checked && S.who) {
            var tt = trip(), dd0 = tt && tt.data.days.filter(function (x) { return x.id === p[0]; })[0], rr0 = dd0 && byUid(dd0.rows, p[1]);
            if (rr0) sendSys(S.who + ' completed: ' + shortAct(rr0.act));
          }
          render();
        } else if (el.dataset.pack != null && el.dataset.pack !== '') {
          var curTrip = trip();
          var activeWho = curTrip && memberNames(curTrip.data).length ? getActiveMember(curTrip.data) : 'Shared';
          if (!activeWho) { el.checked = false; toast('Pick your name first.'); render(); return; }
          setState(packMemberKey(el.dataset.pack, activeWho), el.checked);
          render();
        } else if (el.dataset.ed) {
          var k = el.dataset.ed, id = el.dataset.id, f = el.dataset.f, v = el.value;
          mutate(function (x) {
            if (k === 'trip') x.name = v.trim() || x.name;
            else if (k === 'pack') { var p = byUid(x.pack, id); if (p) p[f] = v.trim(); if (f === 'who') setState(key('w', id), ''); }
            else if (k === 'row') { var dy = findDay(x, el.dataset.did); var r = dy && byUid(dy.rows, id); if (r) { r[f] = f === 'note' ? v : v.trim(); if (f === 't' && dy) sortDayRows(dy); } }
            else if (k === 'mem') {
              var m = byUid(x.members, id);
              if (m) {
                if (f === 'range') {
                  m.range = Math.max(0, parseInt(v, 10) || 0);
                  if (!m.range && String(x.limiterUid) === String(id)) x.limiterUid = null;
                  if (!m.range && String(S.state[key('lim', 'uid')]) === String(id)) setState(key('lim', 'uid'), '');
                } else if (f === 'tank') {
                  m.tank = Math.max(0, parseFloat(v) || 0);
                } else m[f] = v.trim();
              }
            }
            else if (k === 'exp') { var ex = byUid(x.expenses, id); if (ex) ex[f] = f === 'amount' ? (parseFloat(v) || 0) : v.trim(); }
            else if (k === 'fund') { x.fund = Math.max(0, parseFloat(v) || 0); }
            else if (k === 'day') { var dd = findDay(x, id); if (dd) dd[f] = v.trim(); }
            else if (k === 'note') { x.notes = x.notes.concat(x.packNotes); x.packNotes = []; x.notes[+id] = v.trim(); }
          }, (k === 'row' && f === 't') || k === 'fund' || k === 'exp');
        }
      });

      document.addEventListener('visibilitychange', function () {
        if (document.hidden) return;
        if (!S.es || S.es.readyState === 2) openStream();
        flush().then(function () { return pullOnce(); }).catch(function () {});
      });
      window.addEventListener('online', function () {
        openStream();
        flush().then(function () { return pullOnce(); }).catch(function () {});
      });
      window.addEventListener('offline', function () { S.online = false; renderHeader(); });
      document.addEventListener('focusout', function () {
        if (!S.pendingRender) return;
        setTimeout(function () { if (S.pendingRender) rerenderSoft(); }, 400);
      });

      document.addEventListener('submit', function (e) {
        if (e.target.id !== 'chatForm') return;
        e.preventDefault();
        var ta = $('chatIn'), v = ta ? ta.value.trim() : '';
        if (!v || !S.who) return;
        if (S.chatEdit) {
          var ex = chatList().filter(function (m) { return m.id === S.chatEdit; })[0];
          if (!ex) { toast('That message no longer exists.'); cancelEdit(); return; }
          if (ex.t !== v) { queueWrite('chat/' + S.chatEdit + '/t', v.slice(0, 1000)); queueWrite('chat/' + S.chatEdit + '/e', true); }
          cancelEdit(); clearTyping(); updateChat(); return;
        }
        sendChat(v); ta.value = ''; ta.style.height = ''; ta.focus();
      });
      document.addEventListener('input', function (e) {
        if (e.target.id === 'fmSearchIn') { S.fmSearch = e.target.value; updateFmGroups(); return; }
        if (e.target.id === 'fmVolIn') { var fv = +e.target.value; S.fmVol = fv; var fau = $('fmAudio'); if (fau) fau.volume = fv / 100; return; }
        if (e.target.id !== 'chatIn') return;
        var ta = e.target; ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
        if (ta.value.trim() && !S.chatEdit) noteTyping();
      });
      document.addEventListener('keydown', function (e) {
        if (e.target.id !== 'chatIn' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
        if (!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches)) return;
        e.preventDefault();
        var f = $('chatForm'); if (f && f.requestSubmit) f.requestSubmit();
      });

      document.addEventListener('change', function (e) {
        if (e.target.id !== 'chatImgIn') return;
        var f = e.target.files && e.target.files[0]; e.target.value = '';
        if (!f || !S.who) return;
        toast('Preparing photo…');
        compressImg(f, function (d) { if (!d) { toast('Could not use that photo.'); return; } sendChat('', { img: d }); toast('Photo sent.'); });
      });
      setInterval(function () { var te = $('chatTyping'); if (S.tab === 'chat' && te) te.textContent = typingText(); }, 3000);
      window.addEventListener('resize', fitChat);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { fitChat(); var l = $('chatLog'); if (l) l.scrollTop = l.scrollHeight; });
      document.addEventListener('focusin', function (e) {
        if (e.target.id !== 'chatIn') return;
        setTimeout(function () { fitChat(); var l = $('chatLog'); if (l) l.scrollTop = l.scrollHeight; }, 250);
      });

      window.addEventListener('hashchange', function () {
        var parsed = parseHash();
        var changed = false;
        if (parsed.tab && TABS.some(function (t) { return t[0] === parsed.tab; }) && parsed.tab !== S.tab) {
          S.tab = parsed.tab;
          store.set('konvoi.tab', S.tab);
          changed = true;
        }
        if (parsed.room && parsed.room !== roomId) {
          roomId = parsed.room;
          store.set('konvoi.room', roomId);
          closeStream();
          connectLiveSync();
          changed = true;
        }
        if (changed) render();
      });

      render();
      connectLiveSync();
setInterval(function () { if (S.tab === 'summary' || S.tab === 'schedule' || S.tab === 'ride') rerenderSoft(); checkScheduleReminders(); }, 60000);
    })();
    (function () {
      var b = document.getElementById('btnMenu'), m = document.getElementById('menu');
      function close() { m.hidden = true; b.setAttribute('aria-expanded', 'false'); }
      b.addEventListener('click', function () { var open = m.hidden; m.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
      document.addEventListener('click', function (e) { if (!m.hidden && !e.target.closest('#btnMenu')) close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    })();
    /* ---------- PWA: install shortcut, standalone (no URL bar), lock zoom ---------- */
    (function () {
      var btn = document.getElementById('btnInstall'), deferred = null;
      var standalone = function () { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; };
      var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      function say(m) { var el = document.getElementById('toast'); if (!el) return alert(m); el.textContent = m; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(function () { el.hidden = true; }, 7000); }

      if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
      }
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault(); deferred = e;
        if (btn && !standalone()) btn.hidden = false;
      });
      window.addEventListener('appinstalled', function () { deferred = null; if (btn) btn.hidden = true; say('Tripcrew installed. Open it from your home screen / app list.'); });
      if (btn && isIOS && !standalone()) btn.hidden = false;
      if (btn) btn.addEventListener('click', function () {
        if (deferred) {
          deferred.prompt();
          deferred.userChoice.then(function () { deferred = null; btn.hidden = true; });
        } else if (isIOS) {
          say('iPhone: tap Share, then "Add to Home Screen".');
        } else {
          say('Chrome menu (⋮), then "Install app" or "Add to Home screen".');
        }
      });

      /* lock zoom: pinch, double-tap, ctrl+wheel, ctrl +/- */
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) {
        document.addEventListener(n, function (e) { e.preventDefault(); }, { passive: false });
      });
      document.addEventListener('touchmove', function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
      var lastTouch = 0;
      document.addEventListener('touchend', function (e) {
        var now = Date.now(); if (now - lastTouch < 300) e.preventDefault(); lastTouch = now;
      }, { passive: false });
      window.addEventListener('wheel', function (e) { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
      window.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '0')) e.preventDefault();
      });
    })();
