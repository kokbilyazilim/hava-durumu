// Mersin koordinatları
const LAT = 36.8121;
const LON = 34.6415;
const REFRESH_MINUTES = 10;

const els = {
  temperature: document.getElementById('temperature'),
  description: document.getElementById('description'),
  windspeed: document.getElementById('windspeed'),
  humidity: document.getElementById('humidity'),
  updated: document.getElementById('updated'),
  error: document.getElementById('error'),
  refreshBtn: document.getElementById('refresh'),
  hourlyCanvas: document.getElementById('hourly-canvas'),
  hourlyList: document.getElementById('hourly-list'),
  dailyCards: document.getElementById('daily-cards'),
  weeklySummary: document.getElementById('weekly-summary')
};

function weatherCodeToText(code){
  if(code === 0) return 'Açık';
  if([1,2,3].includes(code)) return 'Parçalı bulutlu';
  if([45,48].includes(code)) return 'Sis';
  if([51,53,55].includes(code)) return 'Çiseleme';
  if([61,63,65].includes(code)) return 'Yağmur';
  if([71,73,75].includes(code)) return 'Kar';
  if([80,81,82].includes(code)) return 'Sağanak';
  if([95,96,99].includes(code)) return 'Fırtına';
  return 'Bilinmeyen';
}

// Tab handling
document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click', ()=> {
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-content').forEach(tc=>tc.classList.add('hidden'));
    document.getElementById(btn.dataset.tab).classList.remove('hidden');
  });
});

async function fetchWeather(){
  const base = 'https://api.open-meteo.com/v1/forecast';
  const params = new URLSearchParams({
    latitude: LAT,
    longitude: LON,
    current_weather: 'true',
    hourly: 'temperature_2m,relativehumidity_2m,windspeed_10m,precipitation',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode',
    timezone: 'Europe/Istanbul'
  });
  const url = `${base}?${params.toString()}`;

  try{
    els.error.hidden = true;
    els.updated.textContent = 'Güncelleniyor...';
    const res = await fetch(url, {cache: 'no-store'});
    if(!res.ok) throw new Error(`Sunucu hatası: ${res.status}`);
    const data = await res.json();

    const cur = data.current_weather;
    if(!cur) throw new Error('Güncel hava verisi yok.');

    // Current
    els.temperature.textContent = `${Math.round(cur.temperature)} °C`;
    els.description.textContent = weatherCodeToText(cur.weathercode);
    els.windspeed.textContent = `${cur.windspeed} m/s`;
    // humidity: from hourly array (match time)
    let humidity = '--';
    if(data.hourly && data.hourly.time && data.hourly.relativehumidity_2m){
      const idx = data.hourly.time.indexOf(cur.time);
      humidity = idx !== -1 ? data.hourly.relativehumidity_2m[idx] : data.hourly.relativehumidity_2m[0];
      els.humidity.textContent = `${humidity} %`;
    } else {
      els.humidity.textContent = '-- %';
    }
    els.updated.textContent = `Son güncelleme: ${new Date(cur.time).toLocaleString('tr-TR')}`;

    // Hourly: show next 24 hours from current time
    populateHourly(data);

    // Daily: 7 gün
    populateDaily(data);

    // Weekly summary: averages/totals from daily
    populateWeeklySummary(data);

  } catch(err){
    console.error(err);
    els.error.hidden = false;
    els.error.textContent = 'Hava verisi alınırken hata oluştu: ' + err.message;
    els.updated.textContent = 'Son güncelleme: hata';
  }
}

function populateHourly(data){
  const times = data.hourly.time;
  const temps = data.hourly.temperature_2m;
  const hums = data.hourly.relativehumidity_2m || [];
  const winds = data.hourly.windspeed_10m || [];
  const prec = data.hourly.precipitation || [];

  // determine current index (closest to now)
  const nowIso = data.current_weather.time;
  let startIdx = times.indexOf(nowIso);
  if(startIdx === -1) startIdx = 0;
  const slice = times.slice(startIdx, startIdx + 24);

  // list
  els.hourlyList.innerHTML = '';
  slice.forEach((t, i) => {
    const idx = startIdx + i;
    const d = new Date(t);
    const hour = d.getHours();
    const item = document.createElement('div');
    item.className = 'hour-item';
    item.innerHTML = `<div><strong>${hour}:00</strong></div>
                      <div>${Math.round(temps[idx])}°C</div>
                      <div>${hums[idx] !== undefined ? hums[idx] + '%' : ''}</div>`;
    els.hourlyList.appendChild(item);
  });

  // simple canvas chart for temperature (24 points)
  drawHourlyChart(slice.map((t, i)=>temps[startIdx + i]));
}

function drawHourlyChart(values){
  const canvas = els.hourlyCanvas;
  const ctx = canvas.getContext('2d');
  const w = canvas.width = Math.min(800, Math.max(400, canvas.parentElement.clientWidth));
  const h = canvas.height = 160;
  ctx.clearRect(0,0,w,h);

  if(!values || values.length === 0) return;
  const pts = values.map(v => Math.round(v));
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const pad = 12;
  const usableH = h - pad*2;
  const usableW = w - pad*2;
  const stepX = usableW / (pts.length - 1 || 1);

  // grid
  ctx.strokeStyle = '#e6f0ff';
  ctx.lineWidth = 1;
  for(let y=0; y<5; y++){
    const yy = pad + (usableH * y / 4);
    ctx.beginPath(); ctx.moveTo(pad, yy); ctx.lineTo(pad+usableW, yy); ctx.stroke();
  }

  // line
  ctx.strokeStyle = '#0078d4';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((val,i)=>{
    const x = pad + i*stepX;
    const y = pad + ((max - val) / (max - min || 1)) * usableH;
    if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.stroke();

  // points and labels for first/last
  ctx.fillStyle = '#0078d4';
  ctx.font = '12px sans-serif';
  pts.forEach((val,i)=>{
    const x = pad + i*stepX;
    const y = pad + ((max - val) / (max - min || 1)) * usableH;
    ctx.beginPath(); ctx.arc(x,y,3,0,Math.PI*2); ctx.fill();
    if(i===0 || i===pts.length-1 || i%6===0){
      ctx.fillText(val + '°', x-8, y-10);
    }
  });
}

function populateDaily(data){
  const days = data.daily.time || [];
  const tmax = data.daily.temperature_2m_max || [];
  const tmin = data.daily.temperature_2m_min || [];
  const prec = data.daily.precipitation_sum || [];
  const codes = data.daily.weathercode || [];

  els.dailyCards.innerHTML = '';
  for(let i=0;i<Math.min(7, days.length); i++){
    const d = new Date(days[i]);
    const dayName = d.toLocaleDateString('tr-TR', {weekday:'short', day:'numeric', month:'numeric'});
    const card = document.createElement('div');
    card.className = 'card-day';
    card.innerHTML = `<h4>${dayName}</h4>
                      <div>${weatherCodeToText(codes[i])}</div>
                      <div>Max: <strong>${Math.round(tmax[i])}°C</strong></div>
                      <div>Min: <strong>${Math.round(tmin[i])}°C</strong></div>
                      <div>Yağış: <strong>${prec[i]} mm</strong></div>`;
    els.dailyCards.appendChild(card);
  }
}

function populateWeeklySummary(data){
  const tmax = data.daily.temperature_2m_max || [];
  const tmin = data.daily.temperature_2m_min || [];
  const prec = data.daily.precipitation_sum || [];
  if(tmax.length === 0){ els.weeklySummary.innerHTML = '<div>Özet verisi yok</div>'; return; }

  const days = Math.min(7, tmax.length);
  const avgMax = (tmax.slice(0,days).reduce((a,b)=>a+b,0)/days).toFixed(1);
  const avgMin = (tmin.slice(0,days).reduce((a,b)=>a+b,0)/days).toFixed(1);
  const totalPrec = (prec.slice(0,days).reduce((a,b)=>a+b,0)).toFixed(1);

  els.weeklySummary.innerHTML = '';
  const sCard = document.createElement('div');
  sCard.className = 'card-day';
  sCard.innerHTML = `<h4>7 Günlük Özet</h4>
                     <div>Ortalama Max: <strong>${avgMax}°C</strong></div>
                     <div>Ortalama Min: <strong>${avgMin}°C</strong></div>
                     <div>Toplam Yağış: <strong>${totalPrec} mm</strong></div>`;
  els.weeklySummary.appendChild(sCard);
}

els.refreshBtn.addEventListener('click', () => fetchWeather());

// İlk yükleme ve periyodik yenileme
fetchWeather();
setInterval(fetchWeather, REFRESH_MINUTES * 60 * 1000);
