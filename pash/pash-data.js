/* ══════════════════════════════════════════════════════════════
   PASH — Shared data utilities (localStorage)
   ══════════════════════════════════════════════════════════════ */

const MONTHS_SQ = ['Janar','Shkurt','Mars','Prill','Maj','Qershor',
                   'Korrik','Gusht','Shtator','Tetor','Nëntor','Dhjetor'];

/* Write to localStorage; warn the user if the browser refuses (quota/private mode) */
function _save(key,v){
  try{ localStorage.setItem(key,JSON.stringify(v)); }
  catch(e){ console.error('Ruajtja dështoi',key,e); if(typeof toast==='function') toast('⚠ Të dhënat NUK u ruajtën: '+e.message); else alert('Të dhënat NUK u ruajtën: '+e.message); }
}
/* Ask the browser to keep this site's data permanently (not evicted under storage pressure) */
if(navigator.storage && navigator.storage.persist){ navigator.storage.persist().catch(()=>{}); }

const DB = {
  get furnitoret(){ return JSON.parse(localStorage.getItem('pash_furnitoret')||'[]') },
  set furnitoret(v){ _save('pash_furnitoret',v) },
  get zerat(){ return JSON.parse(localStorage.getItem('pash_zerat')||'[]') },
  set zerat(v){ _save('pash_zerat',v) },
  get blerjet(){ return JSON.parse(localStorage.getItem('pash_blerjet')||'[]') },
  set blerjet(v){ _save('pash_blerjet',v) },
  get shpenzime(){ return JSON.parse(localStorage.getItem('pash_shpenzime')||'[]') },
  set shpenzime(v){ _save('pash_shpenzime',v) },
  get arka(){ return JSON.parse(localStorage.getItem('pash_arka')||'[]') },
  set arka(v){ _save('pash_arka',v) },
};

function genId(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6) }

function nextNr(list){ return list.length ? Math.max(...list.map(x=>x.nr||0))+1 : 1 }

function fmtL(n){
  return new Intl.NumberFormat('sq-AL',{minimumFractionDigits:0,maximumFractionDigits:2}).format(n||0)+' L'
}

function fmtDate(iso){
  if(!iso) return '';
  const d=new Date(iso);
  return d.getDate()+' '+MONTHS_SQ[d.getMonth()]+' '+d.getFullYear();
}

function todayISO(){
  const n=new Date();
  return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');
}

function esc(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') }

function initials(name){
  return (name||'?').split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?';
}

function monthLabel(y,m){ return MONTHS_SQ[m]+' '+y }

let _toastTimer;
function toast(msg){
  let el=document.getElementById('toast');
  if(!el){ el=document.createElement('div'); el.id='toast'; document.body.appendChild(el); }
  el.textContent=msg; el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer=setTimeout(()=>el.classList.remove('show'),2600);
}

/* ══════════════════════════════════════════════════════════════
   BACKUP — export / import / auto-daily
   ══════════════════════════════════════════════════════════════ */

function exportBackup(silent=false){
  const payload = {
    version: 1,
    exported: new Date().toISOString(),
    data: {
      furnitoret: DB.furnitoret,
      zerat:      DB.zerat,
      blerjet:    DB.blerjet,
      shpenzime:  DB.shpenzime,
      arka:       DB.arka
    }
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], {type:'application/json'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const d    = new Date();
  const date = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  a.href     = url;
  a.download = `PASH_backup_${date}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  localStorage.setItem('pash_last_backup', date);
  if(!silent) toast('✓ Backup u ruajt: PASH_backup_'+date+'.json');
}

function importBackup(file){
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const p = JSON.parse(e.target.result);
      if(!p.data) throw new Error('Format i gabuar');
      if(p.data.furnitoret) DB.furnitoret = p.data.furnitoret;
      if(p.data.zerat)      DB.zerat      = p.data.zerat;
      if(p.data.blerjet)    DB.blerjet    = p.data.blerjet;
      if(p.data.shpenzime)  DB.shpenzime  = p.data.shpenzime;
      if(p.data.arka)       DB.arka       = p.data.arka;
      toast('✓ Të dhënat u restauruan nga backup.');
      setTimeout(()=>location.reload(), 1200);
    } catch(err){
      toast('⚠ Skedari i backup-it është i pavlefshëm.');
    }
  };
  reader.readAsText(file);
}

function autoBackup(){
  const today = todayISO();
  const last  = localStorage.getItem('pash_last_backup');
  if(last === today) return; // tashmë u bë sot
  /* Backup vetëm nëse ka të dhëna */
  const hasData = DB.blerjet.length || DB.shpenzime.length || DB.furnitoret.length;
  if(!hasData) return;
  /* Vonesë e vogël që faqja të ngarkohet plotësisht */
  setTimeout(()=>{
    exportBackup(true);
    toast('💾 Auto-backup ditor u ruajt në Downloads.');
  }, 2000);
}

/* ══════════════════════════════════════════════════════════════
   DATE PICKER COMPONENT
   ══════════════════════════════════════════════════════════════ */
const DP = {
  mode:'day', year:new Date().getFullYear(), month:new Date().getMonth(),
  selected:null, onchange:null,

  open(){ document.getElementById('dp-popup').classList.add('open'); this.render(); },
  close(){ document.getElementById('dp-popup').classList.remove('open'); },
  toggle(){ document.getElementById('dp-popup').classList.contains('open')?this.close():this.open(); },

  render(){
    if(this.mode==='day') this._renderDays();
    else if(this.mode==='month') this._renderMonths();
    else this._renderYears();
    const t=this.mode==='day'?`${MONTHS_SQ[this.month]} ${this.year}`:this.mode==='month'?`${this.year}`:`${this.year-5} – ${this.year+6}`;
    document.getElementById('dp-title').textContent=t+' ▾';
  },

  _renderDays(){
    const body=document.getElementById('dp-body');
    const WD=['Hë','Ma','Më','En','Pr','Sh','Di'];
    let h=`<div class="dp-weekdays">${WD.map(d=>`<span>${d}</span>`).join('')}</div><div class="dp-days">`;
    const first=new Date(this.year,this.month,1).getDay();
    const dim=new Date(this.year,this.month+1,0).getDate();
    const prevDim=new Date(this.year,this.month,0).getDate();
    const start=(first===0?6:first-1);
    for(let i=start-1;i>=0;i--) h+=`<span class="dp-day other">${prevDim-i}</span>`;
    const tod=new Date();
    for(let d=1;d<=dim;d++){
      const isT=d===tod.getDate()&&this.month===tod.getMonth()&&this.year===tod.getFullYear();
      const isS=this.selected?.type==='date'&&this.selected.y===this.year&&this.selected.m===this.month&&this.selected.d===d;
      h+=`<span class="dp-day${isT?' today':''}${isS?' sel':''}" data-d="${d}">${d}</span>`;
    }
    const fill=(start+dim)%7===0?0:7-(start+dim)%7;
    for(let d=1;d<=fill;d++) h+=`<span class="dp-day other">${d}</span>`;
    h+='</div>';
    body.innerHTML=h;
    body.querySelectorAll('.dp-day[data-d]').forEach(el=>el.addEventListener('click',()=>{
      this.selected={type:'date',y:this.year,m:this.month,d:+el.dataset.d};
      this._update(); this.close();
    }));
  },

  _renderMonths(){
    const body=document.getElementById('dp-body');
    body.innerHTML=`<div class="dp-months">${MONTHS_SQ.map((n,m)=>{
      const s=this.selected?.type==='month'&&this.selected.y===this.year&&this.selected.m===m;
      return `<span class="dp-month${s?' sel':''}" data-m="${m}">${n.slice(0,3)}</span>`;
    }).join('')}</div>`;
    body.querySelectorAll('.dp-month').forEach(el=>el.addEventListener('click',()=>{
      this.selected={type:'month',y:this.year,m:+el.dataset.m};
      this.month=+el.dataset.m; this.mode='day';
      this._update();
    }));
  },

  _renderYears(){
    const body=document.getElementById('dp-body');
    let h='<div class="dp-months">';
    for(let y=this.year-5;y<=this.year+6;y++){
      const s=this.selected?.type==='year'&&this.selected.y===y;
      h+=`<span class="dp-month${s?' sel':''}" data-y="${y}">${y}</span>`;
    }
    h+='</div>';
    body.innerHTML=h;
    body.querySelectorAll('[data-y]').forEach(el=>el.addEventListener('click',()=>{
      this.selected={type:'year',y:+el.dataset.y};
      this.year=+el.dataset.y; this.mode='month';
      this._update();
    }));
  },

  nav(dir){
    if(this.mode==='day'){this.month+=dir;if(this.month>11){this.month=0;this.year++;}if(this.month<0){this.month=11;this.year--;}}
    else if(this.mode==='month'){this.year+=dir;}
    else{this.year+=dir*12;}
    this.render();
  },

  toggleMode(){
    this.mode=this.mode==='day'?'month':this.mode==='month'?'year':'day';
    this.render();
  },

  clear(){
    this.selected=null;
    document.getElementById('dp-label').textContent='Të gjithë datat';
    if(this.onchange)this.onchange();
    this.close();
  },

  today(){
    const t=new Date();
    this.selected={type:'date',y:t.getFullYear(),m:t.getMonth(),d:t.getDate()};
    this.year=t.getFullYear(); this.month=t.getMonth(); this.mode='day';
    this._update(); this.close();
  },

  _update(){
    const el=document.getElementById('dp-label');
    if(!this.selected){el.textContent='Të gjithë datat';}
    else if(this.selected.type==='date') el.textContent=`${this.selected.d} ${MONTHS_SQ[this.selected.m].slice(0,3)} ${this.selected.y}`;
    else if(this.selected.type==='month') el.textContent=`${MONTHS_SQ[this.selected.m]} ${this.selected.y}`;
    else el.textContent=`${this.selected.y}`;
    if(this.onchange)this.onchange();
    this.render();
  },

  matches(dateStr){
    if(!this.selected) return true;
    if(!dateStr) return false;
    const d=new Date(dateStr); if(isNaN(d)) return false;
    const s=this.selected;
    if(s.type==='date') return d.getFullYear()===s.y&&d.getMonth()===s.m&&d.getDate()===s.d;
    if(s.type==='month') return d.getFullYear()===s.y&&d.getMonth()===s.m;
    if(s.type==='year') return d.getFullYear()===s.y;
    return true;
  }
};

/* Close DP on outside click */
document.addEventListener('click',e=>{
  const popup=document.getElementById('dp-popup');
  const wrap=document.getElementById('dp-wrap');
  if(popup&&wrap&&!wrap.contains(e.target)) DP.close();
});

/* Furnitor total spent */
function furnitorTotal(fid){
  return periodBlerjet().filter(b=>b.furnitori_id===fid).reduce((s,b)=>s+(b.totali||0),0);
}
function furnitorPaguar(fid){
  return periodBlerjet().filter(b=>b.furnitori_id===fid&&b.statusi==='paguar').reduce((s,b)=>s+(b.totali||0),0);
}

/* Zëri total used */
function zeriTotal(zid){
  let s=0;
  periodBlerjet().forEach(b=>(b.items||[]).forEach(it=>{ if(it.zeri_id===zid) s+=it.totali||0; }));
  return s;
}

/* ── Time filter: Muaj | Vit | Gjithë + period picker (all list pages) ── */
function periodBlerjet(){ return DB.blerjet.filter(b=>DP.matches(b.data)); }

const TimeFilter = {
  seg(){ const s=DP.selected; return !s?'all' : s.type==='date'?null : s.type; },
  set(seg){
    const s=DP.selected, y=s?s.y:new Date().getFullYear(), m=(s&&s.m!==undefined)?s.m:new Date().getMonth();
    DP.year=y; DP.month=m;
    if(seg==='all'){ DP.clear(); }
    else if(seg==='month'){ DP.selected={type:'month',y,m}; DP.mode='month'; DP._update(); }
    else { DP.selected={type:'year',y}; DP.mode='year'; DP._update(); }
  },
  sync(){
    const seg=this.seg();
    document.querySelectorAll('.tf-seg button').forEach(b=>b.classList.toggle('active',b.dataset.seg===seg));
    FilterReset.sync();
  },
  mount(){
    if(typeof renderList!=='function') return;
    let wrap=document.getElementById('dp-wrap');
    if(!wrap){
      const before=document.querySelector('.view-toggle');
      if(!before) return;
      wrap=document.createElement('div'); wrap.className='dp-wrap'; wrap.id='dp-wrap';
      wrap.innerHTML=`<button class="dp-trigger" id="dp-trigger" onclick="DP.toggle()"><i class="ri-calendar-line"></i><span id="dp-label">Të gjithë datat</span></button>
        <div class="dp-popup" id="dp-popup">
          <div class="dp-nav"><button class="dp-nav-btn" onclick="DP.nav(-1)">&#9664;</button><button class="dp-title" id="dp-title" onclick="DP.toggleMode()">—</button><button class="dp-nav-btn" onclick="DP.nav(1)">&#9654;</button></div>
          <div id="dp-body"></div>
          <div class="dp-footer"><button class="dp-clear" onclick="DP.clear()">Pastro</button><button class="dp-today" onclick="DP.today()">Sot</button></div>
        </div>`;
      before.parentNode.insertBefore(wrap,before);
      DP.onchange=renderList;
    }
    const seg=document.createElement('div'); seg.className='tf-seg';
    seg.innerHTML=[['month','Muaj'],['year','Vit'],['all','Gjithë']]
      .map(([k,l])=>`<button type="button" data-seg="${k}" onclick="TimeFilter.set('${k}')">${l}</button>`).join('');
    wrap.parentNode.insertBefore(seg,wrap);
    const update=DP._update, clear=DP.clear, toggle=DP.toggle;
    DP._update=function(){
      const want=TimeFilter.seg();
      update.call(this); TimeFilter.sync();
      if((want==='month'&&this.mode==='day')||(want==='year'&&this.mode==='month')) this.close();
    };
    DP.clear=function(){ clear.call(this); TimeFilter.sync(); };
    DP.toggle=function(){
      const s=TimeFilter.seg();
      if(s==='month') this.mode='month'; else if(s==='year') this.mode='year';
      toggle.call(this);
    };
    this.sync();
    FilterReset.mount();
  }
};

/* ── X at the end of the toolbar: shown when any filter is active, resets them all ── */
const FilterReset = {
  btn:null, bar:null,
  fields(){ return [...this.bar.querySelectorAll('input.search-input,select')]; },
  active(){
    return !!DP.selected
      || (typeof typeFlt!=='undefined' && !!typeFlt)
      || this.fields().some(el=>el.value!=='');
  },
  sync(){ if(this.btn) this.btn.style.display=this.active()?'inline-flex':'none'; },
  reset(){
    this.fields().forEach(el=>{ el.value=''; });
    if(typeof setTypeFlt==='function') setTypeFlt('');
    DP.year=new Date().getFullYear(); DP.month=new Date().getMonth(); DP.mode='day';
    DP.clear();   /* re-renders the list */
    this.sync();
  },
  mount(){
    const search=document.getElementById('search');
    if(!search) return;
    this.bar=search.closest('.search-wrap').parentNode;
    const b=document.createElement('button');
    b.type='button'; b.className='tf-reset'; b.title='Pastro filtrat';
    b.setAttribute('aria-label','Pastro filtrat');
    b.innerHTML='<i class="ri-close-line"></i>';
    b.onclick=()=>this.reset();
    const dp=document.getElementById('dp-wrap');
    if(dp) dp.after(b); else this.bar.appendChild(b);   /* next to the filters, before the record count */
    this.btn=b;
    ['input','change','click','hashchange'].forEach(ev=>
      window.addEventListener(ev,()=>setTimeout(()=>this.sync(),0)));
    this.sync();
  }
};
/* Paneli has its own period filter */
document.addEventListener('DOMContentLoaded',()=>{ if(!document.getElementById('pt-all')) TimeFilter.mount(); });

/* ── Word search: every typed word must appear somewhere, in any order, ignoring ë/ç accents ── */
function searchNorm(s){
  return Array.from(String(s??''),c=>c.normalize('NFD')[0].toLowerCase()).join('');
}
function searchWords(q){ return searchNorm(q).split(/\s+/).filter(Boolean); }
function searchMatch(q,...fields){
  const text=searchNorm(fields.join(' '));
  return searchWords(q).every(w=>text.includes(w));
}
/* escaped text with each searched word highlighted */
function hlSearch(text,q){
  text=String(text??'');
  const norm=searchNorm(text), hit=new Array(text.length).fill(false);
  searchWords(q).forEach(w=>{
    for(let i=norm.indexOf(w);i>=0;i=norm.indexOf(w,i+1)) hit.fill(true,i,i+w.length);
  });
  let out='', i=0;
  while(i<text.length){
    let j=i; while(j<text.length&&hit[j]===hit[i]) j++;
    const part=esc(text.slice(i,j));
    out+=hit[i]?'<mark>'+part+'</mark>':part;
    i=j;
  }
  return out;
}

/* ── Live refresh: changes made in another tab/window (or before "Back") show without reload ── */
function refreshViews(){
  if(typeof renderList==='function') renderList();
  if(typeof renderDashboard==='function') renderDashboard();
}
let _refreshTimer;
function scheduleRefresh(){ clearTimeout(_refreshTimer); _refreshTimer=setTimeout(refreshViews,50); }
window.addEventListener('storage',e=>{ if(e.key===null||e.key.startsWith('pash_')) scheduleRefresh(); });
window.addEventListener('pageshow',e=>{ if(e.persisted) scheduleRefresh(); });

/* ── Suggestions from the keyboard: ↑/↓ to move, Enter to pick, Esc to close ── */
document.addEventListener('keydown',e=>{
  if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key)||e.ctrlKey||e.metaKey||e.isComposing) return;
  const dd=e.target.closest&&e.target.closest('.ac-wrap')?.querySelector('.ac-dd.open');
  if(!dd) return;
  const opts=[...dd.querySelectorAll('.ac-opt')];
  if(!opts.length) return;
  let i=opts.findIndex(o=>o.classList.contains('focused'));
  if(e.key==='Enter'){
    if(i<0) return;
    opts[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
    dd.classList.remove('open');
  } else if(e.key==='Escape'){
    dd.classList.remove('open');   /* close only the list, not the whole popup */
  } else {
    const step=e.key==='ArrowDown'?1:-1;
    i = i<0 ? (step>0?0:opts.length-1) : (i+step+opts.length)%opts.length;
    opts.forEach((o,n)=>o.classList.toggle('focused',n===i));
    opts[i].scrollIntoView({block:'nearest'});
  }
  e.preventDefault(); e.stopPropagation();
},true);
