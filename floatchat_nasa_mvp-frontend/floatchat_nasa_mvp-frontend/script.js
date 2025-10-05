/* ====== CONFIG ====== */
const regionSelect = document.getElementById("regionSelect");
const tempRange = document.getElementById("tempRange");
const tempValue = document.getElementById("tempValue");
const monthSlider = document.getElementById("monthSlider");
const monthLabel = document.getElementById("monthLabel");
const playBtn = document.getElementById("playBtn");

const chatInput = document.getElementById("chatInput");
const chatSend = document.getElementById("chatSend");
const chatOutput = document.getElementById("chatOutput");

const avgSST = document.getElementById("avgSST");
const maxSST = document.getElementById("maxSST");
const minSST = document.getElementById("minSST");
const countSST = document.getElementById("countSST");

let sstData = [];

/* ====== Load SST data ====== */
async function loadSST() {
  try {
    const res = await fetch('https://argovis.colorado.edu/api/v1/profiles');
    const data = await res.json();
    sstData = data.profiles.map((p, idx) => ({
      id: idx,
      lat: p.lat,
      lon: p.lon,
      temp: p.temp ? parseFloat(p.temp) : null,
      month: new Date(p.date).getMonth() + 1,
      oceanHeight: p.geoHeight ? parseFloat(p.geoHeight) : null
    })).filter(d => d.temp !== null);
    console.log("Loaded Argo profiles:", sstData.length);
  } catch (e) {
    console.warn("Error fetching Argo API, using mock data", e);
    sstData = [];
    for (let i = 0; i < 2500; i++) {
      sstData.push({
        id: i,
        lat: +(Math.random() * 120 - 60).toFixed(4),
        lon: +(Math.random() * 360 - 180).toFixed(4),
        temp: +(Math.random() * 32).toFixed(2),
        month: Math.floor(Math.random() * 12) + 1,
        oceanHeight: +(Math.random() * 2).toFixed(2)
      });
    }
  }
}

/* ====== Cesium init ====== */
let viewer;
let currentEntities = [];
function initCesium() {
  Cesium.Ion.defaultAccessToken = undefined;
  viewer = new Cesium.Viewer('cesiumContainer', {
    imageryProvider: new Cesium.UrlTemplateImageryProvider({
      url: "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
      credit: "OpenStreetMap"
    }),
    baseLayerPicker: false,
    timeline: false,
    animation: false,
    infoBox: true
  });
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(0, 20, 20000000),
    duration: 0.5
  });
}

/* ====== Helpers ====== */
function inRegion(pt, region) {
  const { lat, lon } = pt;
  if (region === 'global') return true;
  if (region === 'indian') return lat >= -30 && lat <= 30 && lon >= 40 && lon <= 120;
  if (region === 'pacific') return lat >= -60 && lat <= 60 && (lon >= 120 || lon <= -80);
  if (region === 'atlantic') return lat >= -60 && lat <= 60 && lon >= -80 && lon <= 20;
  return true;
}

function tempToColorRGB(t) {
  const v = Math.max(-2, Math.min(35, t));
  const x = (v + 2) / 37;
  if (x < 0.5) {
    const k = x / 0.5;
    return { r: Math.round(33*(1-k)+253*k), g: Math.round(102*(1-k)+174*k), b: Math.round(172*(1-k)+97*k) };
  } else {
    const k = (x-0.5)/0.5;
    return { r: Math.round(253*(1-k)+178*k), g: Math.round(174*(1-k)+24*k), b: Math.round(97*(1-k)+43*k) };
  }
}

/* ====== Render SST ====== */
function renderSST(month, maxTemp, region) {
  currentEntities.forEach(e => viewer.entities.remove(e));
  currentEntities = [];

  const filtered = sstData.filter(d => d.month === month && d.temp <= maxTemp && inRegion(d, region));
  const temps = filtered.map(f => f.temp);
  avgSST.innerText = temps.length ? (temps.reduce((a,b)=>a+b,0)/temps.length).toFixed(2) : '-';
  maxSST.innerText = temps.length ? Math.max(...temps).toFixed(2) : '-';
  minSST.innerText = temps.length ? Math.min(...temps).toFixed(2) : '-';
  countSST.innerText = temps.length;

  filtered.forEach(p=>{
    const c = tempToColorRGB(p.temp);
    const ent = viewer.entities.add({
      position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat, 20000),
      point: { pixelSize:6, color: Cesium.Color.fromBytes(c.r,c.g,c.b,255), outlineColor: Cesium.Color.BLACK, outlineWidth:0.5 },
      description: `Temp: ${p.temp} °C<br/>Lat: ${p.lat.toFixed(2)}, Lon: ${p.lon.toFixed(2)}<br/>Ocean Height: ${p.oceanHeight || '-'} m<br/>Month: ${p.month}`
    });
    currentEntities.push(ent);
  });

  if (region === 'indian') viewer.camera.flyTo({destination: Cesium.Cartesian3.fromDegrees(80,0,2000000), duration:0.6});
  else if (region === 'pacific') viewer.camera.flyTo({destination: Cesium.Cartesian3.fromDegrees(-160,0,2500000), duration:0.6});
  else if (region === 'atlantic') viewer.camera.flyTo({destination: Cesium.Cartesian3.fromDegrees(-30,10,2000000), duration:0.6});
  else viewer.camera.flyTo({destination: Cesium.Cartesian3.fromDegrees(0,20,20000000), duration:0.6});
}

/* ====== Hurricane Animation ====== */
let hurricaneEntity = null, hurricanePath = [], hurricaneStep = 0;

function createHurricaneAnimation() {
    if (!viewer) return;

    // Remove previous entity
    if (hurricaneEntity) viewer.entities.remove(hurricaneEntity);

    // Generate path
    hurricanePath = [];
    const startLon = -80, startLat = 10;
    const endLon = -30, endLat = 25;
    const steps = 300;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const lon = startLon + (endLon - startLon) * t;
        const lat = startLat + (endLat - startLat) * t + Math.sin(t * Math.PI * 2) * 5;
        hurricanePath.push({ lon, lat });
    }
    hurricaneStep = 0;

    // Add hurricane entity at initial position
    hurricaneEntity = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(hurricanePath[0].lon, hurricanePath[0].lat, 0),
        billboard: {
            image: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/55/Typhoon_icon.png/240px-Typhoon_icon.png',
            scale: 0.6
        }
    });

    // Animate hurricane
    viewer.scene.preUpdate.addEventListener(function () {
        if (!hurricaneEntity || hurricanePath.length === 0) return;
        const pos = hurricanePath[hurricaneStep];
        hurricaneEntity.position = Cesium.Cartesian3.fromDegrees(pos.lon, pos.lat, 0);
        hurricaneStep = (hurricaneStep + 1) % hurricanePath.length;
    });
}


/* ====== Charts ====== */
function updateCharts(region,maxTemp){
  const months=Array.from({length:12},(_,i)=>i+1);
  const monthlyAvg=months.map(m=>{
    const pts=sstData.filter(d=>inRegion(d,region)&&d.month===m&&d.temp<=maxTemp);
    return pts.length ? (pts.reduce((a,b)=>a+b.temp,0)/pts.length) : null;
  });

  Plotly.react('trendChart',[{
    x:months,y:monthlyAvg,mode:'lines+markers',name:'Monthly Avg SST',
    line:{shape:'spline',color:'rgb(255,99,71)',width:3},
    fill:'tozeroy',fillcolor:'rgba(255,99,71,0.2)',
    marker:{size:8,color:'rgb(255,69,0)',line:{width:1,color:'darkred'}},
    hovertemplate:'Month %{x}<br>Avg SST: %{y:.2f} °C<extra></extra>'
  }], {title:'Monthly Avg SST',margin:{t:40},xaxis:{title:'Month',dtick:1},yaxis:{title:'Avg SST (°C)'},hovermode:'closest'});

  const currMonth=parseInt(monthSlider.value);
  const currData=sstData.filter(d=>inRegion(d,region)&&d.month===currMonth&&d.temp<=maxTemp);
  const histX=currData.map(d=>d.temp);
  const histColors=currData.map(d=>{const {r,g,b}=tempToColorRGB(d.temp); return `rgb(${r},${g},${b})`;});

  Plotly.react('histChart',[{x:histX,type:'histogram',marker:{color:histColors,line:{width:1,color:'black'}},name:'SST distribution',opacity:0.8}],
    {title:`SST Distribution — Month ${currMonth}`,margin:{t:40},xaxis:{title:'SST (°C)'},yaxis:{title:'Count'},bargap:0.05});
}

/* ====== UI + autoplay ====== */
let playInterval=null;
function startPlay(){ playBtn.innerText='⏸ Pause'; if(playInterval) return;
  playInterval=setInterval(()=>{
    let m=parseInt(monthSlider.value); m=(m%12)+1; monthSlider.value=m; monthLabel.innerText=`Month: ${m}`; refreshAll();
  },900);
}
function stopPlay(){ playBtn.innerText='▶ Play'; if(playInterval){ clearInterval(playInterval); playInterval=null; } }
function togglePlay(){ if(playInterval) stopPlay(); else startPlay(); }

/* ====== Refresh ====== */
function refreshAll(){ 
  const month=parseInt(monthSlider.value); 
  const maxTemp=parseFloat(tempRange.value); 
  const region=regionSelect.value;
  monthLabel.innerText=`Month: ${month}`; 
  tempValue.innerText=tempRange.value; 
  renderSST(month,maxTemp,region); 
  updateCharts(region,maxTemp);
}

/* ====== Chat ====== */
function escapeHtml(text){return text.replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
function askChat(userText){
  if(!userText) return;
  chatOutput.innerHTML+=`<div class="bubble user"><b>You:</b> ${escapeHtml(userText)}</div>`;
  chatOutput.scrollTop=chatOutput.scrollHeight;
  const txt=userText.toLowerCase(); let oceanRegion='global';
  if(txt.includes('indian')) oceanRegion='indian';
  else if(txt.includes('pacific')) oceanRegion='pacific';
  else if(txt.includes('atlantic')) oceanRegion='atlantic';
  regionSelect.value=oceanRegion;

  if(txt.includes('warm')) tempRange.value=28;
  else if(txt.includes('cold')) tempRange.value=5;

  refreshAll();

  let vrAnswer="I don't have a VR simulation for that.";
  if(txt.includes("hurricane")) vrAnswer="Hurricane forms over warm ocean waters with low pressure...";
  else if(txt.includes("tsunami")) vrAnswer="Tsunamis are caused by underwater earthquakes or landslides...";

  chatOutput.innerHTML+=`<div class="bubble bot"><b>FloatChat:</b><br/>${escapeHtml(vrAnswer)}</div>`;
  chatOutput.scrollTop=chatOutput.scrollHeight;
}

/* ====== Event Listeners ====== */
tempRange.addEventListener('input', refreshAll);
monthSlider.addEventListener('input', refreshAll);
regionSelect.addEventListener('change', refreshAll);
playBtn.addEventListener('click', togglePlay);
chatSend.addEventListener('click', ()=>{ askChat(chatInput.value); chatInput.value=''; });
chatInput.addEventListener('keypress', e=>{ if(e.key==='Enter'){ askChat(chatInput.value); chatInput.value=''; } });

/* ====== Init ====== */
(async function init(){
  await loadSST();
  initCesium();
  refreshAll();
  createHurricaneAnimation();
})();
