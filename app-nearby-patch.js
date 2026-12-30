/* ---------- Nearby suggestions (Near Me) ---------- */
function openNearby(query, app) {
  var openUrl = function (lat, lng) {
    var q = encodeURIComponent(query);
    var url;
    if (app === 'waze') {
      url = (lat != null && lng != null)
        ? 'https://waze.com/ul?ll=' + lat + ',' + lng + '&q=' + q + '&navigate=yes'
        : 'https://waze.com/ul?q=' + q;
    } else {
      url = (lat != null && lng != null)
        ? 'https://www.google.com/maps/search/' + q + '/@' + lat + ',' + lng + ',14z'
        : 'https://www.google.com/maps/search/?api=1&query=' + q + '+near+me';
    }
    window.open(url, '_blank', 'noopener');
  };
  if (!navigator.geolocation) { openUrl(null, null); return; }
  toast('Mencari ' + query + ' berdekatan...');
  navigator.geolocation.getCurrentPosition(
    function (p) { openUrl(p.coords.latitude.toFixed(5), p.coords.longitude.toFixed(5)); },
    function () { openUrl(null, null); },
    { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
  );
}

function viewRide(t) {
  var nearby = '<section class="panel"><h2>📍 Tempat Berdekatan (Near Me)</h2>' +
    '<p class="muted small" style="margin-top:0">Tekan mana-mana butang di bawah untuk cari lokasi terdekat dari GPS anda di Google Maps atau Waze.</p>' +
    '<div class="nearby-grid">' +
      '<div class="nearby-card">' +
        '<div class="nearby-ic">🍜</div>' +
        '<b>Tempat Makan</b>' +
        '<div class="nearby-acts">' +
          '<button class="btn sm sign" type="button" data-near="restoran tempat makan" data-app="gmap">Maps</button>' +
          '<button class="btn sm" type="button" data-near="restoran" data-app="waze">Waze</button>' +
        '</div>' +
      '</div>' +
      '<div class="nearby-card">' +
        '<div class="nearby-ic">🏡</div>' +
        '<b>Homestay</b>' +
        '<div class="nearby-acts">' +
          '<button class="btn sm sign" type="button" data-near="homestay" data-app="gmap">Maps</button>' +
          '<button class="btn sm" type="button" data-near="homestay" data-app="waze">Waze</button>' +
        '</div>' +
      '</div>' +
      '<div class="nearby-card">' +
        '<div class="nearby-ic">🏨</div>' +
        '<b>Hotel</b>' +
        '<div class="nearby-acts">' +
          '<button class="btn sm sign" type="button" data-near="hotel" data-app="gmap">Maps</button>' +
          '<button class="btn sm" type="button" data-near="hotel" data-app="waze">Waze</button>' +
        '</div>' +
      '</div>' +
      '<div class="nearby-card">' +
        '<div class="nearby-ic">⛽</div>' +
        '<b>Pam Minyak</b>' +
        '<div class="nearby-acts">' +
          '<button class="btn sm sign" type="button" data-near="petrol station pam minyak" data-app="gmap">Maps</button>' +
          '<button class="btn sm" type="button" data-near="petrol station" data-app="waze">Waze</button>' +
        '</div>' +
      '</div>' +
    '</div></section>';

  var hero = '<div class="ridehero">' +
    '<button class="btn sosbtn" type="button" data-sos="1">🆘 <span>Trigger SOS Alert</span></button>' +
    '</div>';
  var safety = '<section class="panel safetypanel">' + hero +
    '<div class="links" style="margin-top:8px"><a class="btn sm" href="tel:999">Call 999</a><a class="btn sm" href="tel:112">Call 112</a></div>' +
    '<p class="muted small" style="margin:8px 0 0">SOS posts your location link in the group chat so everyone sees it.</p></section>';
  return nearby + safety;
}
