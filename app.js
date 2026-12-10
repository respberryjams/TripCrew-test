/* === Auto logo ikut nama tempat === */
function brandLogo(name = '', small = false) {
  const n = name.toLowerCase();
  let src = '', alt = '';

  if (n.includes('petronas'))      { src = 'images/petronas.png'; alt = 'Petronas'; }
  else if (n.includes('rnr') || n.includes('r&r') || n.includes('plus')) 
                                    { src = 'images/plus.png'; alt = 'PLUS'; }
  else if (n.includes('shell'))    { src = 'images/shell.png'; alt = 'Shell'; }
  else if (n.includes('caltex'))   { src = 'images/caltex.png'; alt = 'Caltex'; }
  else if (n.includes('bhp'))      { src = 'images/bhp.png'; alt = 'BHP'; }
  else if (n.includes('petron'))   { src = 'images/petron.png'; alt = 'Petron'; }
  else return `<span class="icon">📍</span>`; // tempat lain kekal pin

  return `<img class="brand-logo${small ? ' small-logo' : ''}" src="${src}" alt="${alt}" loading="lazy" onerror="this.outerHTML='<span class=\\'icon\\'>📍</span>'">`;
}
let joined=false,fuel=78,riding=false,synced=true,mapMini=null,mapFull=null;

function toast(m){const t=document.getElementById('toast');t.textContent=m;t.hidden=false;clearTimeout(t._h);t._h=setTimeout(()=>t.hidden=true,2200)}

function showPage(p,btn){
  document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));
  document.getElementById('page-'+p).classList.add('active');
  document.querySelectorAll('.bnav button').forEach(x=>x.classList.remove('active'));
  if(btn)btn.classList.add('active');
  else{let b=document.querySelector(`[data-page="${p}"]`);if(b)b.classList.add('active')}
  window.scrollTo(0,0);
  setTimeout(()=>{if(p==='map'&&mapFull)mapFull.invalidateSize();if(p==='rides'&&mapMini)mapMini.invalidateSize()},150);
}

function joinRide(){joined=!joined;let b=document.getElementById('joinBtn');b.textContent=joined?'Joined ✓':'Join Ride';b.style.background=joined?'#2f6b3a':'#9a4a1e';document.getElementById('joinCount').textContent=joined?'You joined! • 13 riders • 7 spots left':'12 riders joined • 8 spots left';toast(joined?'Welcome! 🏍️':'You left the ride')}
function changeTrip(v){document.getElementById('tripTitle').textContent='Next Ride — '+v;document.getElementById('tripMeta').textContent=v+' • 120mi • 5 Stops • ~6h 20m';toast('Trip: '+v)}
function toggleSync(){synced=!synced;document.getElementById('syncBadge').textContent=synced?'● SYNCED':'○ OFFLINE';toast(synced?'Synced!':'Offline mode')}
function startRide(){riding=!riding;document.getElementById('startBtn').textContent=riding?'■ STOP RIDE':'▶ START RIDE';document.getElementById('rideStatus').textContent=riding?'Status: Riding':'Status: Not Started';toast(riding?'Ride started! 🏍️':'Ride stopped')}
function sendSOS(){toast('🆘 SOS sent to crew!');alert('SOS sent to crew!')}
function focusStop(name){showPage('map');toast('Focus: '+name)}

function setFuel(v){fuel=v;updateFuel()}
function rideConsume(){fuel=Math.max(0,fuel-10);updateFuel();if(fuel<=20)toast('⚠️ Minyak low!')}
function cycleFuel(){fuel=fuel<=20?100:fuel-25;updateFuel()}
function updateFuel(){
  let bar=document.getElementById('fuelBar');if(bar)bar.style.width=fuel+'%';
  let deg=-55+(fuel/100)*110;
  ['needle','needle2'].forEach(id=>{let el=document.getElementById(id);if(el)el.style.transform=`translateY(-50%) rotate(${deg}deg)`});
  document.getElementById('fuelPct').textContent=fuel+'%';
  let t=fuel>=90?'FULL':fuel>=50?'HALF':fuel>=20?'LOW':'EMPTY';
  document.getElementById('fuelText').textContent=t;
  document.getElementById('fuelText2').textContent=t;
  document.getElementById('fuelLabel').textContent=fuel+'% — '+(fuel>50?'Full Tank':fuel>20?'Half Tank':'LOW! Cari Minyak');
  document.getElementById('statFuel').textContent='RM '+Math.round(fuel*0.5);
}
function addFuelLog(){let inp=document.getElementById('fuelAmt');let v=inp.value;if(!v){toast('Isi RM dulu');return}let d=document.createElement('div');d.className='row between mt';d.innerHTML=`<span>New Station</span><b>RM ${v}</b>`;document.getElementById('fuelLog').appendChild(d);inp.value='';toast('Fuel log RM '+v+' added')}

function tick(el){el.closest('li').style.opacity=el.checked?0.5:1;if(el.checked)toast('Done! 👍')}
function tickPack(el){el.closest('li').classList.toggle('done',el.checked);updatePackCount()}
function updatePackCount(){let all=document.querySelectorAll('#packList li').length;let done=document.querySelectorAll('#packList li.done').length;document.getElementById('packCount').textContent=done+' / '+all+' packed'}
function addItem(){let inp=document.getElementById('newItem');let v=inp.value.trim();if(!v){toast('Taip barang dulu');return}let li=document.createElement('li');li.innerHTML=`<input type="checkbox" onchange="tickPack(this)"><span>${v}</span><b>You</b>`;document.getElementById('packList').appendChild(li);inp.value='';updatePackCount();toast('Added: '+v)}

function sendChat(){let inp=document.getElementById('chatInput');let v=inp.value.trim();if(!v){toast('Taip mesej dulu');return}let d=document.createElement('div');d.className='msg';d.innerHTML='<b>You:</b> '+v;document.getElementById('chatBox').appendChild(d);inp.value='';document.getElementById('chatBox').scrollTop=9999;toast('Sent!')}
function saveProfile(){toast('Profile saved: '+document.getElementById('profileName').value)}

function centerMap(which){if(which==='mini'&&mapMini)mapMini.setView([2.2,102.4],8);if(which==='full'&&mapFull)mapFull.setView([2.2,102.4],8);toast('Map centered')}
function openMaps(){window.open('https://www.google.com/maps/dir/Johor+Bahru/Melaka','_blank')}
function makeMap(id){
  let m=L.map(id).setView([2.2,102.4],8);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);
  L.polyline([[1.4927,103.7414],[2.05,102.9],[2.1896,102.2501],[2.1944,102.2490]],{color:'#7a4a1a',weight:4,dashArray:'8,6'}).addTo(m);
  L.marker([1.4927,103.7414]).addTo(m).bindPopup('Start: Johor Bahru');
  L.marker([2.1896,102.2501]).addTo(m).bindPopup('Pit Stop: Ayer Keroh');
  L.marker([2.1944,102.2490]).addTo(m).bindPopup('Finish: Melaka Town');
  return m;
}

window.addEventListener('load',()=>{mapMini=makeMap('mapMini');mapFull=makeMap('mapFull');updateFuel();updatePackCount();toast('Tripcrew loaded — semua function ready!')});
document.getElementById('chatInput')?.addEventListener('keydown',e=>{if(e.key==='Enter')sendChat()});
document.getElementById('newItem')?.addEventListener('keydown',e=>{if(e.key==='Enter')addItem()});
