/* Tripcrew app.js - Full */
let page='rides', editing=false, joined=false, riding=false, fuel=78, liveTrack=false;
let mapMini=null, mapFull=null, deferredInstall=null;

let trips=[
 {id:1,name:'Shah Alam → Melaka',dist:'145 km',duration:'2h 30m',stops:[
  {name:'Petronas Shah Alam',note:'Start • Meet Up • Full Tank — 0km',time:'8:00 AM',lat:3.0738,lng:101.5183},
  {name:'RnR PLUS Seremban',note:'Stop 1 • RnR PLUS • Rehat & Makan — 65km',time:'9:15 AM',lat:2.7297,lng:101.9381},
  {name:'Petronas Ayer Keroh',note:'Stop 2 • Top Up Minyak — 125km',time:'10:30 AM',lat:2.2719,lng:102.2817},
  {name:'RnR PLUS Ayer Keroh',note:'Stop 3 • RnR PLUS • Regroup — 130km',time:'10:45 AM',lat:2.2896,lng:102.2501},
  {name:'Melaka Town',note:'Finish • Jonker Walk — 145km',time:'11:30 AM',lat:2.1944,lng:102.2490}
 ]},
 {id:2,name:'Johor → Melaka',dist:'212 km',duration:'3h 45m',stops:[
  {name:'Petronas Johor Bahru',note:'Start • Full Tank',time:'8:00 AM',lat:1.4927,lng:103.7414},
  {name:'RnR PLUS Pagoh',note:'RnR PLUS • Rehat',time:'10:00 AM',lat:2.15,lng:102.75},
  {name:'Melaka Town',note:'Finish',time:'12:00 PM',lat:2.1944,lng:102.2490}
 ]},
 {id:3,name:'KL → Cameron',dist:'185 km',duration:'3h 20m',stops:[
  {name:'Petronas KL',note:'Start • Full Tank',time:'7:30 AM',lat:3.139,lng:101.6869},
  {name:'RnR PLUS Tapah',note:'RnR PLUS • Breakfast',time:'9:30 AM',lat:4.2,lng:101.27},
  {name:'Cameron Highlands',note:'Finish',time:'11:30 AM',lat:4.4699,lng:101.38}
 ]}
];
let tripId=1;
let pack=[{name:'Helmet + Visor spare',who:'All',done:false},{name:'Raincoat',who:'All',done:false},{name:'Powerbank + Cable',who:'Ali',done:false},{name:'Touch n Go / RFID',who:'All',done:false}];
let chats=[{who:'Ali',text:'Jumpa 8am Petronas Shah Alam'},{who:'Abu',text:'Aku dah full tank, jumpa RnR PLUS Seremban'}];
let fuelLog=[{station:'Petronas Shah Alam',amount:18}];

const $=id=>document.getElementById(id);
const trip=()=>trips.find(t=>t.id===tripId)||trips[0];
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,2300)}

/* Auto logo original ikut nama tempat */
function brandLogo(name='',small=false){
  const n=String(name).toLowerCase();let src='',alt='';
  if(n.includes('petronas')){src='images/petronas.png';alt='Petronas'}
  else if(n.includes('rnr')||n.includes('r&r')||n.includes('plus')){src='images/plus.png';alt='PLUS'}
  else if(n.includes('shell')){src='images/shell.png';alt='Shell'}
  else if(n.includes('caltex')){src='images/caltex.png';alt='Caltex'}
  else if(n.includes('bhp')){src='images/bhp.png';alt='BHP'}
  else if(n.includes('petron')){src='images/petron.png';alt='Petron'}
  else return `<span class="icon">📍</span>`;
  return `<img class="brand-logo${small?' small-logo':''}" src="${src}" alt="${alt}" loading="lazy" onerror="this.outerHTML='<span class=&quot;icon&quot;>📍</span>'">`;
}

function renderTripSelect(){
  $('tripSel').innerHTML=trips.map(t=>`<option value="${t.id}" ${t.id===tripId?'selected':''}>${esc(t.name)}</option>`).join('');
  $('subtitle').textContent=trip().name+' • '+trip().dist+' • '+trip().stops.length+' Stops';
}
function renderNav(){
  const items=[['rides','🏍️','Rides'],['crew','👥','Crew'],['map','🧭','Map'],['fuel','⛽','Fuel'],['profile','👤','Profile']];
  $('tabs').innerHTML=items.map(i=>`<button role="tab" class="${page===i[0]?'active':''}" onclick="showPage('${i[0]}')">${i[1]} ${i[2]}</button>`).join('');
  $('bnav').innerHTML=items.map(i=>`<button class="${page===i[0]?'active':''}" onclick="showPage('${i[0]}')"><span>${i[1]}</span><small>${i[2]}</small></button>`).join('');
}
function showPage(p){page=p;renderNav();render();window.scrollTo(0,0)}

function stopHTML(s){
  return `<div class="stop" onclick="focusStop('${esc(s.name)}')">${brandLogo(s.name)}<div class="flex1"><b>${esc(s.name)}</b><span>${esc(s.note)}</span></div><div class="t">${esc(s.time)}</div></div>`;
}
function gaugeHTML(id,textId){
  const deg=-55+(fuel/100)*110, txt=fuel>=90?'FULL':fuel>=50?'HALF':fuel>=20?'LOW':'EMPTY';
  return `<div class="gauge" onclick="cycleFuel()"><b>FUEL</b><div class="needle" id="${id}" style="transform:translateY(-50%) rotate(${deg}deg)"></div><small id="${textId}">${txt}</small></div>`;
}

function render(){
  renderTripSelect();
  const t=trip();
  if(page==='rides'){
    $('main').innerHTML=`
    <section class="card center"><h2>Next Ride — ${esc(t.name)}</h2><p class="muted">${esc(t.name)} • ${t.dist} • ${t.stops.length} Stops • ~${t.duration}</p>
      <button class="btn primary" onclick="joinRide()">${joined?'Joined ✓':'Join Ride'}</button>
      <p class="small muted">${joined?'You joined! • 13 riders':'12 riders joined • 8 spots left'}</p>
      <div class="row center"><button class="btn primary" onclick="startRide()">${riding?'■ STOP RIDE':'▶ START RIDE'}</button><button class="btn dark" onclick="sendSOS()">🆘 SOS</button><button class="btn" onclick="showPage('crew')">💬 Chat</button></div>
      <p class="small muted">Status: ${riding?'Riding':'Not Started'} ${editing?'• Edit Mode ON':''}</p>
    </section>
    <div class="stats"><div class="stat"><b>${t.dist}</b><span>TOTAL DISTANCE</span></div><div class="stat"><b>${t.duration}</b><span>EST. DURATION</span></div><div class="stat"><b>RM ${Math.round(fuel*.5)}</b><span>FUEL EST.</span></div><div class="stat"><b>${t.stops.length} Stops</b><span>PETRONAS • RnR PLUS</span></div></div>
    <section class="panel"><h2>Fuel</h2>${gaugeHTML('needle','fuelText')}<p class="center small muted">Tap gauge • <b>${fuel}%</b></p></section>
    <section class="panel"><h2>Route Map</h2><div id="mapMini"></div><div class="row mt"><button class="btn" onclick="showPage('map')">🧭 Full Map</button><button class="btn primary" onclick="openMaps()">Google Maps</button></div></section>
    <section class="panel"><h2>Route Stops</h2>${t.stops.map(stopHTML).join('')}</section>
    <section class="panel"><h2>Today's Route</h2><ul class="tl">${t.stops.map(s=>`<li><span class="time">${esc(s.time)}</span>${brandLogo(s.name,true)}<div><b>${esc(s.name)}</b><div class="small muted">${esc(s.note)}</div></div></li>`).join('')}</ul></section>
    <section class="panel"><h2>Packing List</h2><ul class="pack">${pack.map((p,i)=>`<li class="${p.done?'done':''}"><input type="checkbox" ${p.done?'checked':''} onchange="tickPack(${i},this)"><span>${esc(p.name)}</span><b>${esc(p.who)}</b></li>`).join('')}</ul>
      <div class="row mt"><input type="text" id="newItem" placeholder="Tambah barang..."><button class="btn primary" onclick="addItem()">+ Add</button></div>
      <p class="small muted">${pack.filter(p=>p.done).length} / ${pack.length} packed</p></section>`;
    setTimeout(()=>{mapMini=makeMap('mapMini',8)},50);
  }
  if(page==='crew'){
    $('main').innerHTML=`
    <section class="panel"><h2>Crew Members</h2>
      ${[['A','Ali','Honda CB350',''],['B','Abu','Yamaha RX100','blue'],['M','Aiman','Royal Enfield 350','green']].map(c=>`<div class="crew"><div class="avatar ${c[3]}">${c[0]}</div><div class="flex1"><b>${c[1]}</b><div class="small muted">${c[2]}</div></div><button class="btn" onclick="toast('Calling ${c[1]}...')">📞 Call</button></div>`).join('')}
      <button class="btn primary" onclick="copyLink()">+ Invite Crew</button></section>
    <section class="panel"><h2>Crew Chat</h2><div class="chatbox" id="chatBox">${chats.map(c=>`<div class="msg"><b>${esc(c.who)}:</b> ${esc(c.text)}</div>`).join('')}</div>
      <div class="row mt"><input type="text" id="chatInput" placeholder="Type message..."><button class="btn primary" onclick="sendChat()">Send</button></div></section>`;
    $('chatInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat()});
  }
  if(page==='map'){
    $('main').innerHTML=`<section class="panel"><h2>Route Map</h2><div id="mapSlot"></div></section>
    <section class="panel"><h2>Next Stop</h2>${stopHTML(t.stops[1]||t.stops[0])}<button class="btn primary" onclick="openMaps()">🧭 Navigate</button></section>`;
    const host=$('rideMapHost');host.hidden=false;$('mapSlot').appendChild(host);
    setTimeout(()=>{mapFull=makeMap('rideCanvas',8);$('rideMapStatus').textContent=t.name+' • '+t.stops.length+' stops'},50);
  }else{
    const host=$('rideMapHost');if(host&&host.parentElement.id==='mapSlot'){document.body.appendChild(host);host.hidden=true}
  }
  if(page==='fuel'){
    $('main').innerHTML=`
    <section class="panel"><h2>Fuel Gauge</h2>${gaugeHTML('needle2','fuelText2')}
      <div class="row between"><b>${fuel}% — ${fuel>50?'Full Tank':fuel>20?'Half Tank':'LOW! Cari Petronas'}</b><span class="small muted">Next: Petronas 42km</span></div>
      <div class="meter"><i style="width:${fuel}%"></i></div>
      <div class="row"><button class="btn" onclick="setFuel(100)">Full</button><button class="btn" onclick="setFuel(50)">Half</button><button class="btn" onclick="setFuel(20)">Low ⚠️</button><button class="btn primary" onclick="rideConsume()">Ride -10%</button></div></section>
    <section class="panel"><h2>Fuel Log</h2>${fuelLog.map(l=>`<div class="row between" style="margin-bottom:9px"><span>${brandLogo(l.station,true)} ${esc(l.station)}</span><b>RM ${l.amount}</b></div>`).join('')}
      <div class="row mt"><input type="number" id="fuelAmt" placeholder="RM amount..."><button class="btn primary" onclick="addFuelLog()">+ Add Log</button></div></section>`;
  }
  if(page==='profile'){
    $('main').innerHTML=`<section class="panel center"><div class="avatar" style="width:96px;height:96px;font-size:48px;margin:0 auto 10px">🏍️</div><h2>You — Rider</h2><p class="muted">Shah Alam • Member since 2024</p>
    <div class="stats"><div class="stat"><b>12</b><span>RIDES</span></div><div class="stat"><b>1,240km</b><span>TOTAL</span></div></div>
    <input type="text" id="profileName" value="You — Rider"><div class="row center mt"><button class="btn primary" onclick="toast('Profile saved: '+document.getElementById('profileName').value)">Save Profile</button><button class="btn dark" onclick="toast('Logged out')">Logout</button></div></section>`;
  }
}

function makeMap(id,zoom){
  const el=$(id);if(!el||typeof L==='undefined')return null;
  if(el._leaflet_id){el._leaflet_id=null;el.innerHTML=''}
  const pts=trip().stops.map(s=>[s.lat,s.lng]);
  const m=L.map(id).setView(pts[0],zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
  L.polyline(pts,{color:'#ff6a13',weight:4,dashArray:'8,6'}).addTo(m);
  trip().stops.forEach(s=>L.marker([s.lat,s.lng]).addTo(m).bindPopup('<b>'+esc(s.name)+'</b><br>'+esc(s.note)));
  m.fitBounds(pts,{padding:[30,30]});
  setTimeout(()=>m.invalidateSize(),150);
  return m;
}
function openMaps(){const s=trip().stops;window.open('https://www.google.com/maps/dir/'+encodeURIComponent(s[0].name)+'/'+encodeURIComponent(s[s.length-1].name),'_blank')}
function focusStop(name){showPage('map');toast('Focus: '+name)}
function joinRide(){joined=!joined;render();toast(joined?'Welcome! 🏍️':'You left the ride')}
function startRide(){riding=!riding;render();toast(riding?'Ride started! 🏍️':'Ride stopped')}
function sendSOS(){toast('🆘 SOS sent to crew!');alert('SOS sent to crew! Location shared.')}
function setFuel(v){fuel=v;render()}
function rideConsume(){fuel=Math.max(0,fuel-10);render();if(fuel<=20)toast('⚠️ Minyak low! Cari Petronas')}
function cycleFuel(){fuel=fuel<=20?100:fuel-25;render()}
function tickPack(i,el){pack[i].done=el.checked;render()}
function addItem(){const v=$('newItem').value.trim();if(!v)return toast('Taip barang dulu');pack.push({name:v,who:'You',done:false});render();toast('Added: '+v)}
function sendChat(){const v=$('chatInput').value.trim();if(!v)return toast('Taip mesej dulu');chats.push({who:'You',text:v});render();toast('Sent!')}
function addFuelLog(){const v=$('fuelAmt').value;if(!v)return toast('Isi RM dulu');fuelLog.push({station:'Petronas Ayer Keroh',amount:v});render();toast('Fuel log RM '+v+' added')}
function copyLink(){navigator.clipboard?.writeText(location.href);toast('Room link copied!')}
function saveLocal(){localStorage.setItem('tripcrew',JSON.stringify({trips,tripId,pack,chats,fuelLog,fuel}));$('syncBadgeTxt').textContent='Synced';toast('Synced!')}

function exportXlsx(){
  if(typeof XLSX==='undefined')return toast('XLSX library belum load');
  const rows=trip().stops.map(s=>({Trip:trip().name,Stop:s.name,Note:s.note,Time:s.time,Lat:s.lat,Lng:s.lng}));
  const ws=XLSX.utils.json_to_sheet(rows),wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,'Stops');XLSX.writeFile(wb,'tripcrew.xlsx');toast('Exported .xlsx');
}
function importXlsx(file){
  const r=new FileReader();
  r.onload=e=>{
    const wb=XLSX.read(e.target.result,{type:'array'}),ws=wb.Sheets[wb.SheetNames[0]];
    const rows=XLSX.utils.sheet_to_json(ws);
    if(!rows.length)return toast('File kosong');
    trips.push({id:Date.now(),name:rows[0].Trip||'Imported Trip',dist:'-',duration:'-',stops:rows.map(x=>({name:x.Stop||x.Name||'Stop',note:x.Note||'',time:x.Time||'',lat:+x.Lat||3.07,lng:+x.Lng||101.51}))});
    tripId=trips[trips.length-1].id;render();toast('Imported .xlsx');
  };
  r.readAsArrayBuffer(file);
}

document.addEventListener('DOMContentLoaded',()=>{
  try{const s=JSON.parse(localStorage.getItem('tripcrew')||'null');if(s){trips=s.trips||trips;tripId=s.tripId||1;pack=s.pack||pack;chats=s.chats||chats;fuelLog=s.fuelLog||fuelLog;fuel=s.fuel??78}}catch(e){}
  renderNav();render();
  $('tripSel').addEventListener('change',e=>{tripId=+e.target.value;render();toast('Trip: '+trip().name)});
  $('btnSyncNow').onclick=saveLocal;
  $('btnShareLink').onclick=copyLink;
  $('btnEdit').onclick=()=>{editing=!editing;$('btnEdit').setAttribute('aria-pressed',editing);$('btnEditTxt').textContent=editing?'Done':'Edit all';render();toast(editing?'Edit Mode ON':'Edit Mode OFF')};
  $('btnMenu').onclick=()=>{const m=$('menu');m.hidden=!m.hidden;$('btnMenu').setAttribute('aria-expanded',!m.hidden)};
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-new]')){const name=prompt('Nama trip baru?','Shah Alam → Melaka');if(name){trips.push({id:Date.now(),name,dist:'145 km',duration:'2h 30m',stops:JSON.parse(JSON.stringify(trips[0].stops))});tripId=trips[trips.length-1].id;render();toast('New trip created')}$('menu').hidden=true}
    if(e.target.closest('[data-export]')){exportXlsx();$('menu').hidden=true}
    if(e.target.closest('[data-fitall]')&&mapFull){mapFull.fitBounds(trip().stops.map(s=>[s.lat,s.lng]),{padding:[30,30]});toast('Fit All')}
    if(e.target.closest('[data-livetrack]')){liveTrack=!liveTrack;$('liveTrackBtn').textContent='📡 Live Track: '+(liveTrack?'ON':'OFF');toast('Live Track '+(liveTrack?'ON':'OFF'))}
    if(e.target.closest('[data-closezoom]'))$('lightbox').hidden=true;
  });
  $('btnImport').onclick=()=>{$('menu').hidden=true;$('fileIn').click()};
  $('fileIn').addEventListener('change',e=>{if(e.target.files[0])importXlsx(e.target.files[0])});
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('btnInstall').hidden=false});
  $('btnInstall').onclick=async()=>{if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('btnInstall').hidden=true}};
});
