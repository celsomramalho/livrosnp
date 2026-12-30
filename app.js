'use strict';

const ACC={a:'aáàâãä',e:'eéèêë',i:'iíìîï',o:'oóòôõö',u:'uúùûü',c:'cç',n:'nñ',y:'yýÿ'};
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const get=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u+' '+r.status);return r.json();});

const S={pont:null,ind:null,inv:null,rev:null,obras:[],ordem:[],nome:{},
         tema:null,obra:'Cam',num:1,cacheInv:{},evInstalar:null};

function rxTermo(t){
  let o='';
  for(const ch of t){
    if(ACC[ch])o+='['+ACC[ch]+']';
    else if(/[a-z0-9]/.test(ch))o+=ch;
    else o+='\\'+ch;
  }
  return o;
}
function destaque(txt,termos){
  if(!termos.length)return esc(txt);
  let rx;
  try{rx=new RegExp(termos.map(rxTermo).join('|'),'gi');}catch(e){return esc(txt);}
  let out='',ult=0,m;
  while((m=rx.exec(txt))){
    if(m[0].length===0){rx.lastIndex++;continue;}
    out+=esc(txt.slice(ult,m.index))+'<mark>'+esc(m[0])+'</mark>';
    ult=m.index+m[0].length;
  }
  return out+esc(txt.slice(ult));
}
function grupo(titulo,n){
  return '<div class="grupo"><span class="grupo-t">'+esc(titulo)+'</span>'+
         '<span class="contador">'+n+'</span></div>';
}
function addRev(sg,n,t,s,sub){
  const k=sg+':'+n;
  (S.rev[k]||(S.rev[k]=[])).push({t:t,s:s,sub:sub});
}
function contarRefs(r){
  let t=0; for(const k in r)t+=r[k].length; return t;
}

async function iniciar(){
  try{
    const [p,i]=await Promise.all([get('data/textos.json'),get('data/indice.json')]);
    S.pont=p; S.ind=i; S.obras=p.obras; S.ordem=p.obras.map(o=>o.sigla);
    p.obras.forEach(o=>{S.nome[o.sigla]=o.nome;});
    S.escr={};
    get('data/escritura.json').then(d=>{S.escr=d;if(location.hash.startsWith('#p/'))rota();}).catch(()=>{});
    /* primeira letra maiúscula nos temas e subtemas */
    const frase=s=>s.charAt(0).toUpperCase()+s.slice(1);
    i.temas.forEach(t=>{t.n=frase(t.n);t.sub.forEach(s=>{s.n=frase(s.n);});});
    /* oculta temas e subtemas sem nenhuma referência */
    const tem=r=>Object.values(r||{}).some(l=>l.length);
    i.temas.forEach(t=>{t.sub=t.sub.filter(s=>tem(s.r));});
    i.temas=i.temas.filter(t=>tem(t.r)||t.sub.length);
    const visiveis=new Set(i.temas.map(t=>t.s));
    i.temas.forEach(t=>t.sub.forEach(s=>{if(s.as)s.as=s.as.filter(k=>visiveis.has(k));}));

    S.rev={};
    i.temas.forEach(t=>{
      for(const sg in t.r)t.r[sg].forEach(n=>addRev(sg,n,t.n,t.s,null));
      t.sub.forEach(st=>{
        for(const sg in st.r)st.r[sg].forEach(n=>addRev(sg,n,t.n,t.s,st.n));
      });
    });

    home(); indice(); palavras(); pontos(); tema(); menu(); instalar();
    window.addEventListener('hashchange',rota);
    rota();
    $('#aviso').hidden=true;
    document.body.classList.remove('carregando');
  }catch(e){
    $('#aviso').textContent='Erro ao carregar: '+e.message+' — abra por http://localhost (ou https), não por file://.';
  }
}

function ir(h){ if(location.hash===h)rota(); else location.hash=h; }

/* ---------- menu lateral ---------- */
function menu(){
  const itens=[
    ['#home','⌂','Início',''],
    ['#i','≡','Índice temático',S.ind.temas.length],
    ['#w','⌕','Buscar palavras',''],
    ['#n','№','Pontos',''],
    ['#manual','?','Manual','']
  ];
  let h=itens.map(x=>'<a class="nav-item" data-rota="'+x[0]+'" href="'+x[0]+'">'+
    '<span class="nav-ico">'+x[1]+'</span><span class="nav-txt">'+esc(x[2])+'</span>'+
    (x[3]?'<span class="nav-count">'+x[3]+'</span>':'')+'</a>').join('');
  h+='<p class="drawer-sec">Obras</p>';
  S.obras.forEach(o=>{
    h+='<a class="nav-item" data-rota="#l/'+o.sigla+'" href="#l/'+o.sigla+'">'+
       '<span class="nav-ico">'+o.sigla+'</span><span class="nav-txt">'+esc(o.nome)+'</span>'+
       '<span class="nav-count">'+o.total+'</span></a>';
  });
  [['Arquivo',[['abrir','Abrir'],['salvar','Salvar']]],['Edição',[['copiar','Copiar'],['colar','Colar']]]].forEach(g=>{
    h+='<p class="drawer-sec">'+g[0]+'</p>'+g[1].map(x=>'<a class="nav-item" href="#" data-acao="'+x[0]+'"><span class="nav-txt">'+x[1]+'</span></a>').join('');
  });
  $('#drawer-nav').innerHTML=h;
  $('#bt-menu').addEventListener('pointerdown',()=>{S.sel=String(getSelection());});
  $('#drawer-nav').addEventListener('click',e=>{
    const a=e.target.closest('[data-acao]');
    if(a){e.preventDefault();({abrir:()=>$('#arq').click(),salvar:salvar,copiar:copiar,colar:colar})[a.dataset.acao]();}
  });
  $('#arq').onchange=abrirArquivo;
  $('#bt-menu').onclick=abrirMenu;
  $('#bt-fechar').onclick=fecharMenu;
  $('#drawer-fundo').onclick=fecharMenu;
  document.addEventListener('keydown',e=>{ if(e.key==='Escape')fecharMenu(); });
  $('#drawer-nav').addEventListener('click',e=>{
    if(e.target.closest('a')) fecharMenu();
  });
}
function abrirMenu(){
  $('#drawer').classList.add('on');
  $('#drawer').setAttribute('aria-hidden','false');
  $('#drawer-fundo').classList.add('on');
}
function fecharMenu(){
  $('#drawer').classList.remove('on');
  $('#drawer').setAttribute('aria-hidden','true');
  $('#drawer-fundo').classList.remove('on');
}

/* ---------- home ---------- */
function home(){
  const cards=[
    {ic:'≡',t:'Índice temático',d:S.ind.temas.length+' temas',h:'#i'},
    {ic:'⌕',t:'Buscar palavras',d:'nos seis livros',h:'#w'},
    {ic:'№',t:'Pontos',d:'consulta por número',h:'#n'},
    {ic:'?',t:'Manual',d:'como usar',h:'#manual'}
  ];
  $('#grade-home').innerHTML=cards.map(c=>
    '<button class="card-home" data-h="'+c.h+'"><span class="ci">'+c.ic+'</span>'+
    '<b>'+c.t+'</b><span>'+c.d+'</span></button>').join('')+
    '<button class="card-home" id="card-instalar"><span class="ci">⤓</span>'+
    '<b>Instalar app</b><span>usar offline</span></button>';

  $(('#grade-home')).addEventListener('click',e=>{
    const b=e.target.closest('[data-h]');
    if(b){ir(b.dataset.h);return;}
    if(e.target.closest('#card-instalar')) pedirInstalacao();
  });

  $('#grade-obras').innerHTML=S.obras.map(o=>
    '<button class="obra-card" data-h="#l/'+o.sigla+'">'+
    '<span class="sigla">'+o.sigla+'</span><span><b>'+esc(o.nome)+'</b>'+
    '<span>'+o.total+' pontos</span></span></button>').join('');
  $('#grade-obras').addEventListener('click',e=>{
    const b=e.target.closest('[data-h]');
    if(b)ir(b.dataset.h);
  });
}

/* ---------- roteador ---------- */
function rota(){
  /* cada tela recebe um número no histórico, para saber se houve um "voltar" */
  history.scrollRestoration='manual';
  const ant=S.d, y=window.scrollY;
  let st=history.state;
  const volta=!!st&&st.d<ant;
  if(ant!==undefined&&(!st||st.d!==ant))(S.pos||(S.pos={}))[ant]=y;
  if(!st){st={d:ant===undefined?0:ant+1,t:S.destacar||[]};history.replaceState(st,'');}
  S.d=st.d; S.destacar=null; S.volta=volta;
  abrirRota();
  if(volta)window.scrollTo(0,(S.pos&&S.pos[st.d])||0);
}
function voltar(padrao){ if(history.state&&history.state.d>0)history.back(); else ir(padrao); }
function trocarPonto(h){ history.replaceState({d:S.d,t:[]},'',h); rota(); }
function abrirRota(){
  const h=location.hash.slice(1);
  let m;
  if(m=h.match(/^p\/([A-Za-z]+)\/(\d+)$/)){
    if(!S.pont.textos[m[1]]){mostrar('home');return;}
    S.obra=m[1]; S.num=parseInt(m[2],10);
    mostrar('leitura'); leitura(); marcarMenu(); return;
  }
  if(m=h.match(/^t\/(.+)$/)){
    const t=S.ind.temas.find(x=>x.s===decodeURIComponent(m[1]));
    if(t){S.tema=t; mostrar('indice'); renderTema(); marcarMenu(); return;}
  }
  if(m=h.match(/^l\/([A-Za-z]+)$/)){
    if(S.pont.textos[m[1]]){S.obra=m[1]; mostrar('livro'); if(!(S.volta&&S.livroFeito===S.obra))livro(); S.livroFeito=S.obra; marcarMenu(); return;}
  }
  if(m=h.match(/^r\/([A-Za-z]+)\/(\d+)-(\d+)$/)){
    if(S.pont.textos[m[1]]){S.obra=m[1]; mostrar('leitura'); intervalo(+m[2],+m[3]); marcarMenu(); return;}
  }
  if(m=h.match(/^s\/(.+)\/(d|\d+)\/([A-Za-z]+)$/)){
    const t=S.ind.temas.find(x=>x.s===decodeURIComponent(m[1]));
    const st=t&&(m[2]==='d'?t:t.sub[+m[2]]);
    if(st&&st.r[m[3]]){mostrar('leitura'); listaTema(t,st,m[3]); marcarMenu(); return;}
  }
  if(h==='manual'){mostrar('manual'); marcarMenu(); return;}
  if(h==='arquivo'){mostrar('arquivo'); marcarMenu(); return;}
  if(h==='i'){S.tema=null; mostrar('indice'); renderTema(); marcarMenu(); return;}
  if(h==='w'){mostrar('palavras'); marcarMenu(); return;}
  if(h==='n'){mostrar('pontos'); marcarMenu(); return;}
  mostrar('home'); marcarMenu();
}
function mostrar(v){
  $$('.view').forEach(s=>s.classList.add('hidden'));
  const alvo=$('#v-'+v);
  if(alvo)alvo.classList.remove('hidden');
}
function marcarMenu(){
  $$('#drawer-nav .nav-item').forEach(a=>a.classList.remove('on'));
  const h=location.hash||'#home';
  const item=$$('#drawer-nav .nav-item').find(a=>a.dataset.rota===h);
  if(item)item.classList.add('on');
}

/* ---------- índice ---------- */
function indice(){
  const lista=$('#lista-temas');
  function render(f){
    const nf=norm(f||'');
    lista.innerHTML=''; let c=0;
    S.ind.temas.forEach(t=>{
      if(nf && norm(t.n).indexOf(nf)<0)return;
      c++;
      const b=document.createElement('button');
      b.className='item-tema'+(S.tema===t?' on':'');
      const tot=contarRefs(t.r)+t.sub.reduce((s,x)=>s+contarRefs(x.r),0);
      b.innerHTML='<span>'+esc(t.n)+'</span><em class="mut">'+tot+'</em>';
      b.onclick=()=>{S.tema=t;window.scrollTo(0,0);ir('#t/'+t.s);};
      lista.appendChild(b);
    });
    if(!c)lista.innerHTML='<p class="mut" style="padding:.7rem">Nenhum tema.</p>';
  }
  render('');
  $('#filtro-temas').addEventListener('input',e=>render(e.target.value));
  renderTema();
}

function refsHTML(r,base){
  const partes=[];
  S.ordem.forEach(sg=>{
    if(!r[sg]||!r[sg].length)return;
    partes.push('<div class="livro-ref">'+grupo(S.nome[sg],r[sg].length)+'<div class="card">'+
      r[sg].map(n=>'<button class="chip" data-o="'+sg+'" data-n="'+n+'">'+n+'</button>').join(' ')+
      (base?'<a class="ver-lista" href="#s/'+base+'/'+sg+'">Ver uma lista com estes pontos…</a>':'')+
      '</div></div>');
  });
  return partes.length?partes.join(''):'<p class="mut mini">Sem referências.</p>';
}

function renderTema(){
  const box=$('#detalhe-tema'), t=S.tema, duas=$('#duas-indice');
  if(!t){
    box.innerHTML='<p class="mut">Escolha um tema na lista.</p>';
    if(duas)duas.classList.remove('detalhe-aberto');
    return;
  }
  if(duas)duas.classList.add('detalhe-aberto');
  const nd=contarRefs(t.r);
  let h='<div class="det-topo"><button class="ico" id="bt-voltar-tema" aria-label="Voltar aos temas">←</button>'+
        '<h2>'+esc(t.n)+'</h2></div>';
  if(nd)h+='<section class="bloco">'+grupo('Referências diretas',nd)+refsHTML(t.r,t.s+'/d')+'</section>';
  t.sub.forEach((st,k)=>{
    const n=contarRefs(st.r);
    h+='<section class="bloco">'+grupo(st.n,n)+refsHTML(st.r,t.s+'/'+k);
    if(st.as&&st.as.length){
      const igual=[], outros=[];
      st.as.forEach(s=>{
        const tt=S.ind.temas.find(x=>x.s===s);
        const link='<a href="#t/'+s+'">'+esc(tt?tt.n:s)+'</a>';
        (tt&&tt.sub.some(x=>x.n===st.n)?igual:outros).push(link);
      });
      if(igual.length)h+='<p class="assoc">Veja também “'+esc(st.n)+'” em: '+igual.join(', ')+'</p>';
      if(outros.length)h+='<p class="assoc">Veja também: '+outros.join(', ')+'</p>';
    }
    h+='</section>';
  });
  box.innerHTML=h;
  box.querySelectorAll('button.chip').forEach(b=>{
    b.onclick=()=>{S.obra=b.dataset.o;S.num=parseInt(b.dataset.n,10);ir('#p/'+S.obra+'/'+S.num);};
  });
  const bt=$('#bt-voltar-tema');
  if(bt)bt.onclick=()=>voltar('#i');
}

/* ---------- palavras ---------- */
function palavras(){
  $('#obras-check').innerHTML=S.ordem.map(sg=>
    '<label class="ck"><input type="checkbox" data-obra="'+sg+'" checked> '+
    esc(S.nome[sg])+'</label>').join('');
  $('#bt-buscar').onclick=buscar;
  $('#q').addEventListener('keydown',e=>{if(e.key==='Enter')buscar();});
}
function listaDe(t){
  if(S.cacheInv[t])return S.cacheInv[t];
  const raw=S.inv[t];
  let a=[];
  if(Array.isArray(raw))a=raw;
  else if(typeof raw==='string'&&raw)a=raw.split(' ').map(Number);
  S.cacheInv[t]=a;
  return a;
}
async function buscar(){
  const q=$('#q').value.trim(), res=$('#res');
  if(!q){res.innerHTML='<p class="mut">Digite algo para buscar.</p>';return;}
  const modo=document.querySelector('input[name="modo"]:checked').value;
  const obras=$$('#obras-check input:checked').map(x=>x.dataset.obra);
  if(!obras.length){res.innerHTML='<p class="mut">Marque pelo menos um livro.</p>';return;}
  res.innerHTML='<p class="mut">Buscando…</p>';
  const qn=norm(q);
  const termos=modo==='exato'?[qn]:qn.split(/[^a-z0-9]+/).filter(t=>t.length>1);
  let codes=[];

  if(modo==='exato'){
    S.ordem.forEach((sg,oi)=>{
      if(obras.indexOf(sg)<0)return;
      S.pont.textos[sg].forEach((tx,idx)=>{
        if(tx&&norm(tx).indexOf(qn)>=0)codes.push(oi*100000+idx+1);
      });
    });
  }else{
    if(!termos.length){res.innerHTML='<p class="mut">Digite uma palavra.</p>';return;}
    if(!S.inv)S.inv=(await get('data/invertido.json')).idx;
    const listas=termos.map(t=>listaDe(t)).sort((a,b)=>a.length-b.length);
    if(!listas[0].length){res.innerHTML='<p class="mut">Nada encontrado.</p>';return;}
    let inter=new Set(listas[0]);
    for(let k=1;k<listas.length&&inter.size;k++){
      const s=new Set(listas[k]);
      inter=new Set(Array.from(inter).filter(x=>s.has(x)));
    }
    codes=Array.from(inter).filter(c=>obras.indexOf(S.ordem[Math.floor(c/100000)])>=0);
  }
  codes.sort((a,b)=>a-b);
  renderRes(codes,termos);
}

function ligar(escopo){
  escopo.querySelectorAll('button.ref').forEach(b=>{
    if(b._ok)return; b._ok=true;
    b.onclick=()=>{S.obra=b.dataset.o;S.num=parseInt(b.dataset.n,10);
      S.destacar=b.closest('#res')?S.termos:null;
      ir('#p/'+S.obra+'/'+S.num);};
  });
}

function renderRes(codes,termos){
  S.termos=termos;
  const res=$('#res');
  if(!codes.length){res.innerHTML='<p class="mut">Nenhum resultado.</p>';return;}
  res.innerHTML='<p class="mut mini">'+codes.length+' resultado(s)</p><div id="grupos"></div>';
  const box=$('#grupos');
  let i=0;
  const LOTE=60;
  function add(){
    const fim=Math.min(codes.length,i+LOTE);
    const porObra=new Map();
    for(;i<fim;i++){
      const c=codes[i];
      const sg=S.ordem[Math.floor(c/100000)], num=c%100000;
      if(!porObra.has(sg))porObra.set(sg,[]);
      porObra.get(sg).push(num);
    }
    let h='';
    porObra.forEach((nums,sg)=>{
      h+='<section class="bloco">'+grupo(S.nome[sg],nums.length)+'<div class="pilha">';
      nums.forEach(num=>{
        const tx=S.pont.textos[sg][num-1]||'';
        h+='<article class="card"><button class="ref" data-o="'+sg+'" data-n="'+num+'">'+
           num+'</button><p class="snip">'+destaque(tx,termos)+'</p></article>';
      });
      h+='</div></section>';
    });
    box.insertAdjacentHTML('beforeend',h);
    ligar(box);
    if(i<codes.length){
      const b=document.createElement('button');
      b.className='mais'; b.textContent='Mostrar mais';
      b.onclick=()=>{b.remove();add();};
      box.appendChild(b);
    }
  }
  add();
}

/* ---------- pontos ---------- */
function pontos(){
  const sel=$('#sel-obra');
  sel.innerHTML=S.obras.map(o=>'<option value="'+o.sigla+'">'+esc(o.nome)+' ('+o.total+')</option>').join('');
  sel.value=S.obra;
  $('#bt-ir').onclick=()=>{
    const m=$('#num').value.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if(!m||+m[1]<1){alert('Digite um número (40) ou um intervalo (40-43).');return;}
    ir(m[2]?'#r/'+sel.value+'/'+m[1]+'-'+m[2]:'#p/'+sel.value+'/'+m[1]);
  };
  $('#num').addEventListener('keydown',e=>{if(e.key==='Enter')$('#bt-ir').click();});
}

/* ---------- lista de um livro ---------- */
function livro(){
  const sg=S.obra, arr=S.pont.textos[sg]||[];
  $('#livro-topo').innerHTML='<button class="ico" id="bt-voltar" aria-label="Voltar">←</button>'+
    '<span class="obra">'+esc(S.nome[sg])+'</span>'+
    '<span class="pos">'+arr.length+' pontos</span>';
  $('#livro-topo #bt-voltar').onclick=()=>voltar('#home');
  const box=$('#livro-lista');
  let i=0;
  box.innerHTML=grupo('Pontos de '+S.nome[sg],arr.length);
  const pilha=document.createElement('div');
  pilha.className='pilha';
  box.appendChild(pilha);
  function add(){
    const fim=Math.min(arr.length,i+50);
    let h='';
    for(;i<fim;i++){
      const tx=arr[i]||'';
      h+='<article class="card"><button class="ref" data-o="'+sg+'" data-n="'+(i+1)+'">'+
         (i+1)+'</button><p class="snip">'+esc(tx)+'</p></article>';
    }
    pilha.insertAdjacentHTML('beforeend',h);
    ligar(pilha);
    if(i<arr.length){
      const b=document.createElement('button');
      b.className='mais'; b.textContent='Mostrar mais 50';
      b.onclick=()=>{b.remove();add();};
      box.appendChild(b);
    }
  }
  add();
}

/* ---------- leitura ---------- */
const ICO_COPIAR='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
function leitura(){
  const sg=S.obra, n=S.num, arr=S.pont.textos[sg]||[], total=arr.length;
  const box=$('#v-leitura');
  if(!total||n<1||n>total){box.innerHTML='<p class="mut">Ponto não encontrado.</p>';return;}
  const tx=arr[n-1]||'';
  let h='<div class="cabeca"><button class="ico" id="bt-voltar" aria-label="Voltar">←</button>'+
    '<span class="obra">'+esc(S.nome[sg])+'</span>'+
    '<span class="pos">ponto '+n+' de '+total+'</span>'+
    '<span class="nav"><button class="ico" id="copia-ponto" title="Copiar o ponto" aria-label="Copiar o ponto">'+ICO_COPIAR+'</button><button class="ico" id="ant"'+(n<=1?' disabled':'')+'>‹</button>'+
    '<button class="ico" id="prox"'+(n>=total?' disabled':'')+'>›</button></span></div>';
  h+='<div class="texto">'+tx.split(/\n\n+/).map(p=>'<p>'+destaque(p,(history.state&&history.state.t)||[])+'</p>').join('')+'</div>';

  const biblia=(S.escr||{})[sg+':'+n];
  if(biblia)h+='<h3 class="mais3">Sagrada Escritura</h3><p>'+biblia.map(esc).join(' · ')+'</p>';
  const refs=S.rev[sg+':'+n]||[];
  if(refs.length){
    const vistos=new Set(), tags=[];
    refs.forEach(r=>{
      const k=r.s+'|'+(r.sub||'');
      if(vistos.has(k))return;
      vistos.add(k);
      tags.push('<a class="tag" href="#t/'+r.s+'">'+esc(r.t)+(r.sub?' › '+esc(r.sub):'')+'</a>');
    });
    h+='<h3 class="mais3">Temas relacionados</h3><div class="temas">'+tags.join('')+'</div>';
  }else{
    h+='<p class="mut mini" style="margin-top:1.2rem">Este ponto não aparece em nenhum tema do índice.</p>';
  }
  box.innerHTML=h;
  $('#v-leitura #bt-voltar').onclick=()=>voltar('#l/'+sg);
  const cp=$('#copia-ponto');
  cp.onclick=()=>{
    const t=tx+'\n('+S.nome[sg]+', '+n+')';
    const ok=()=>{cp.textContent='✓';setTimeout(()=>{cp.innerHTML=ICO_COPIAR;},1500);};
    const reserva=()=>{
      const c=document.createElement('textarea');
      c.value=t; document.body.appendChild(c); c.select();
      const deu=document.execCommand('copy'); c.remove();
      if(deu)ok(); else alert('Não foi possível copiar.');
    };
    if(navigator.clipboard)navigator.clipboard.writeText(t).then(ok,reserva); else reserva();
  };
  const ant=$('#ant'), prox=$('#prox');
  if(ant&&!ant.disabled)ant.onclick=()=>trocarPonto('#p/'+sg+'/'+(n-1));
  if(prox&&!prox.disabled)prox.onclick=()=>trocarPonto('#p/'+sg+'/'+(n+1));
  window.scrollTo(0,0);
}

/* ---------- tema e instalação ---------- */
function tema(){
  let salvo=null;
  try{salvo=localStorage.getItem('tema');}catch(e){}
  if(!salvo)salvo=window.matchMedia('(prefers-color-scheme: dark)').matches?'escuro':'claro';
  document.documentElement.dataset.tema=salvo;
  $('#bt-tema').onclick=()=>{
    const novo=document.documentElement.dataset.tema==='escuro'?'claro':'escuro';
    document.documentElement.dataset.tema=novo;
    try{localStorage.setItem('tema',novo);}catch(e){}
  };
}

function pedirInstalacao(){
  if(!S.evInstalar)return;
  S.evInstalar.prompt();
  S.evInstalar=null;
  $$('.bt-instalar').forEach(b=>b.hidden=true);
}

function instalar(){
  window.addEventListener('beforeinstallprompt',e=>{
    e.preventDefault();
    S.evInstalar=e;
    $$('.bt-instalar').forEach(b=>b.hidden=false);
    const card=$('#card-instalar');
    if(card)card.style.opacity='1';
  });
  const b2=$('#bt-instalar2');
  if(b2)b2.onclick=pedirInstalacao;
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
}

/* ---------- intervalo ---------- */
function intervalo(x,y){
  const sg=S.obra, arr=S.pont.textos[sg], ini=Math.max(1,Math.min(x,y)), fim=Math.min(arr.length,Math.max(x,y));
  const box=$('#v-leitura');
  if(ini>fim){box.innerHTML='<p class="mut">Pontos não encontrados.</p>';return;}
  let h=grupo(S.nome[sg]+' '+ini+'-'+fim,fim-ini+1)+'<div class="pilha">';
  for(let n=ini;n<=fim;n++)h+='<article class="card"><button class="ref" data-o="'+sg+'" data-n="'+n+'">'+sg+' '+n+'</button>'+
    '<p style="white-space:pre-line">'+esc(arr[n-1]||'')+'</p></article>';
  box.innerHTML=h+'</div>';
  ligar(box);
  window.scrollTo(0,0);
}

/* ---------- lista de pontos de um tema ---------- */
function listaTema(t,st,sg){
  const nums=st.r[sg], box=$('#v-leitura');
  const nome=t.n+(st===t?'':' › '+st.n);
  box.innerHTML='<div class="cabeca"><button class="ico" id="bt-voltar" aria-label="Voltar">←</button>'+
    '<span class="obra">Lista de pontos</span></div>'+
    '<p class="mut">Há '+nums.length+' ponto(s) em “'+esc(S.nome[sg])+'” sobre <b>'+esc(nome)+'</b>.</p>'+
    grupo(S.nome[sg],nums.length)+'<div class="pilha">'+nums.map(n=>
    '<article class="card"><button class="ref" data-o="'+sg+'" data-n="'+n+'">'+n+'</button>'+
    '<p class="snip">'+esc(S.pont.textos[sg][n-1]||'')+'</p></article>').join('')+'</div>';
  $('#v-leitura #bt-voltar').onclick=()=>voltar('#t/'+t.s);
  ligar(box);
  window.scrollTo(0,0);
}

/* ---------- limpar busca ---------- */
document.addEventListener('click',e=>{
  const x=e.target.closest('.limpar');
  if(!x)return;
  const i=x.previousElementSibling;
  i.value='';
  i.dispatchEvent(new Event('input'));
  if(i.id==='q')$('#res').innerHTML='';
  i.focus();
});

/* ---------- arquivo e edição ---------- */
function textoAtual(){
  if(S.sel&&S.sel.trim())return S.sel;
  const v=$('.view:not(.hidden)');
  if(v.id==='v-arquivo')return $('#arq-texto').textContent;
  const cards=Array.from(v.querySelectorAll('article.card'));
  if(cards.length)return cards.map(c=>{
    const b=c.querySelector('.ref');
    return S.nome[b.dataset.o]+', '+b.dataset.n+'\n'+c.querySelector('p').textContent;
  }).join('\n\n');
  if(v.id==='v-leitura'&&v.querySelector('.texto'))
    return S.nome[S.obra]+', '+S.num+'\n'+Array.from(v.querySelectorAll('.texto p')).map(p=>p.textContent).join('\n\n');
  return '';
}
const RTF='{\\rtf1\\ansi\\uc1 ';
function salvar(){
  const t=textoAtual();
  if(!t){alert('Abra um ponto ou faça uma busca antes de salvar.');return;}
  const nome=prompt('Nome do arquivo:','textos');
  if(!nome)return;
  const corpo=t.replace(/[\\{}]/g,'\\$&').replace(/\r?\n/g,'\\par\n')
    .replace(/[^\x00-\x7f]/g,c=>'\\u'+(c.charCodeAt(0)<<16>>16)+'?');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([RTF+corpo+'}'],{type:'application/rtf'}));
  a.download=nome.replace(/\.rtf$/i,'')+'.rtf';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function abrirArquivo(e){
  const f=e.target.files[0];
  if(!f)return;
  let t=await f.text();
  e.target.value='';
  if(t.startsWith('{\\rtf')){
    if(!t.startsWith(RTF)){alert('Este RTF não foi salvo por este programa. Abra-o no Word.');return;}
    t=t.slice(RTF.length,t.lastIndexOf('}')).replace(/\\par\n|\\u(-?\d+)\?|\\([\\{}])/g,
      (m,u,c)=>u?String.fromCharCode(u&65535):c||'\n');
  }
  $('#arq-nome').textContent=f.name;
  $('#arq-texto').textContent=t;
  $('#arq-texto').style.whiteSpace='pre-wrap';
  S.sel='';
  ir('#arquivo');
}
function copiar(){
  const t=textoAtual();
  if(!t){alert('Não há texto para copiar nesta tela.');return;}
  navigator.clipboard.writeText(t).then(()=>alert('Texto copiado.'),()=>alert('Não foi possível copiar. Selecione o texto e use Ctrl+C.'));
}
function colar(){
  navigator.clipboard.readText().then(t=>{ir('#w');$('#q').value=t.trim();},
    ()=>alert('Não foi possível colar. Toque na caixa de busca e use Ctrl+V.'));
}

/* texto resumido abre o ponto completo */
document.addEventListener('click',e=>{
  const p=e.target.closest('.snip');
  if(p&&!String(getSelection()))p.parentElement.querySelector('.ref').click();
});

iniciar();
