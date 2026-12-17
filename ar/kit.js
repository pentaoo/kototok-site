// A small repeatable pile map. Fibres crossing an edge continue in the next tile.
window.kotoFibres=(()=>{
  const cache=new Map();
  return height=>{
    if(cache.has(height))return cache.get(height);
    const canvas=document.createElement('canvas');
    const w=256;canvas.width=canvas.height=w;
    const c=canvas.getContext('2d');
    let seed=105;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    c.lineCap='round';
    for(let i=0;i<(height===3?8700:3600);i++){
      const x=w*random(),y=w*random(),angle=Math.sin(x*Math.PI/64)*.34+random()*.97-.42;
      const len=(height===3?2.4:11)*(.55+random());
      c.lineWidth=.85+random()*.7;
      c.strokeStyle=random()<.51?'rgba(26,22,18,.27)':'rgba(255,255,255,.32)';
      const left=x<17?[0,w]:x>w-17?[0,-w]:[0],top=y<17?[0,w]:[0];
      c.beginPath();
      for(const dx of left)for(const dy of top){
        c.moveTo(x+dx,y+dy);
        c.lineTo(x+dx+Math.sin(angle)*len,y+dy-Math.cos(angle)*len);
      }
      c.stroke();
    }
    cache.set(height,canvas);return canvas;
  };
})();
const kitViewer = (() => {
  const media = $('.kit-media');
  const toy = $('#toy-dialog'), width = form.elements.widthCm, length = form.elements.lengthCm;
  const catalog = {
    chase:['Круговая дорожка','Мяч свободно катится по желобу. Кот подталкивает его лапой и ловит с другой стороны.','Цвет мяча',['Терракота','Синий','Зелёный'],['#e3673d','#557992','#758650']],
    scratch:['Когтеточка','Кот тянется через изогнутый мостик и цепляется когтями за ребристую поверхность.','Оплётка',['Песочная','Корица','Графит'],['#deb581','#9c613e','#70716e']],
    tease:['Подвесная игрушка','Шарик на гибкой дуге раскачивается от прикосновения. Его можно достать, не вставая с ковра.','Цвет шарика',['Мандарин','Сирень','Мята'],['#ed8139','#be85cc','#67a19e']]
  };
  const keys=Object.keys(catalog), partName=key=>catalog[key]?.[0]||'';
  const toneName=(key,index)=>catalog[key]?.[3][index]||'';
  const presets=[
    {key:'cat',name:'Для кота',widthCm:57,lengthCm:86},
    {key:'medium',name:'Средний',widthCm:120,lengthCm:160},
    {key:'large',name:'Большой',widthCm:160,lengthCm:230}
  ];
  const definedSize=v=>Number.isFinite(v)&&v>=50&&v<=400&&Number.isInteger(v*10);
  // Cart entries from before the size controls used the original cat rug.
  function from(item,fallback=presets[0]){
    const shape=item?.shape==='round'?'round':'rect';
    const widthCm=definedSize(item?.widthCm)?item.widthCm:fallback.widthCm;
    return {
      shape,widthCm,
      lengthCm:shape==='round'?widthCm:definedSize(item?.lengthCm)?item.lengthCm:fallback.lengthCm,
      pile:[3,8,16].includes(item?.pile)?item.pile:8,
      tones:Object.fromEntries(keys.map(k=>[k,[1,2].includes(item?.tones?.[k])?item.tones[k]:0]))
    };
  }
  const spec=from(saved,presets[1]);
  const isRound=()=>spec.shape==='round';
  const describe=s=>s.shape==='round'?'Круглый · Ø '+s.widthCm+' см':s.widthCm+' × '+s.lengthCm+' см';
  form.elements.rugShape.value=spec.shape;
  width.value=spec.widthCm;length.value=spec.lengthCm;form.elements.pile.value=spec.pile;
  const sizes=document.createElement('div');
  sizes.className='size-options';
  sizes.setAttribute('role','radiogroup');
  sizes.setAttribute('aria-label','Размер ковра в сантиметрах');
  for(const {key,name,widthCm,lengthCm} of [...presets,{key:'custom',name:'Свой размер'}]){
    const label=document.createElement('label');
    const caption=widthCm?widthCm+' × '+lengthCm+' см':'50–400 см';
    label.innerHTML='<input type="radio" name="rugSize" value="'+key+'"><span>'+name+'<small>'+caption+'</small></span>';
    sizes.append(label);
  }
  form.querySelector('.kit-normal .spec-row').before(sizes);
  const presetWidth=p=>isRound()?p.lengthCm:p.widthCm;
  const previous={};
  function configureShape(){
    const round=isRound(),name=round?'Диаметр':'Ширина';
    $('.measure-name').textContent=name;
    width.setAttribute('aria-label',name+' в сантиметрах');
    length.disabled=round;
    $('.spec-row').classList.toggle('is-round',round);
    length.setAttribute('aria-invalid','false');
    sizes.setAttribute('aria-label',(round?'Диаметр':'Размер')+' ковра в сантиметрах');
    sizes.querySelectorAll('small').forEach((el,i)=>{
      const p=presets[i];
      if(p)el.textContent=(round?'Ø '+p.lengthCm:p.widthCm+' × '+p.lengthCm)+' см';
    });
  }
  configureShape();
  $('.shape-options').addEventListener('change',event=>{
    event.stopPropagation();
    previous[spec.shape]=[spec.widthCm,spec.lengthCm];
    spec.shape=form.elements.rugShape.value;
    const fallback=isRound()?[spec.lengthCm,spec.lengthCm]:[presets[1].widthCm,presets[1].lengthCm];
    const [w,l]=previous[spec.shape]||fallback;
    configureShape();
    width.value=w;length.value=l;
    $('#size-warning').hidden=true;
    width.setAttribute('aria-invalid','false');
    applySize(w,l,true);
  });
  function selectSize(w,l){
    form.elements.rugSize.value=presets.find(p=>presetWidth(p)===w&&p.lengthCm===l)?.key||'custom';
  }
  selectSize(spec.widthCm,spec.lengthCm);
  sizes.addEventListener('change',event=>{
    // setSize already updates the scene. Skip the form-wide colour refresh.
    event.stopPropagation();
    const preset=presets.find(p=>p.key===event.target.value);
    if(preset)setSize(presetWidth(preset),preset.lengthCm);
  });
  sizes.addEventListener('click',event=>{
    // Arrow keys stay in the group. A tap opens the decimal keyboard directly.
    if(event.detail&&event.target.value==='custom')width.focus();
  });
  const specCopy=()=>from(spec);
  const enabled=()=>accessories.filter(a=>a.checked).map(a=>a.value);
  const partInput=k=>accessories.find(a=>a.value===k);
  const slot = {tease:[-1,1],scratch:[-1,-1],chase:[1,-1]};
  function position(key,size=spec){
    // Accessories retain physical size. For the smallest rug use a two-by-two arrangement.
    const [sx,sy]=slot[key],w=size.widthCm*10,h=size.lengthCm*10;
    if(size.shape==='round'){
      const a={tease:-Math.PI/2,scratch:5*Math.PI/6,chase:Math.PI/6}[key];
      const r=Math.min(w*.31,w*.5-122);
      return {x:r*Math.cos(a),y:r*Math.sin(a)};
    }
    return {x:sx*w*.245,y:sy*h*(h>=740?.30:.25)};
  }
  const src=(k,index,top=false)=>'parts/'+k+(index?'-'+index:'')+(top?'-top':'')+'.webp';
  const tileURL=new Map();
  function fabric(el,s) {
    el.dataset.shape=s.shape;
    if(s.pile!==8&&!tileURL.has(s.pile))tileURL.set(s.pile,window.kotoFibres(s.pile).toDataURL());
    el.style.setProperty('--fiber',s.pile===8?'none':'url('+tileURL.get(s.pile)+')');
    el.style.setProperty('--grain','33%');
    el.style.setProperty('--loft',s.pile===8?'0':'1');
    el.style.setProperty('--ratio',s.widthCm/s.lengthCm);
  }
  function decorate(el,s,modules) {
    // Resizing changes the toy footprints on screen, not their images.
    const images=el.querySelectorAll('.kit-flat');
    let count=0;
    fabric(el,s);
    for(const k of modules){
      if(!keys.includes(k))continue;
      const i=images[count++]||new Image(),{x,y}=position(k,s);
      const url=src(k,s.tones[k],true);
      if(i.getAttribute('src')!==url)i.src=url;
      i.style.setProperty('--x',(50+x/(s.widthCm*.109))+'%');
      i.style.setProperty('--y',(50-y/(s.lengthCm*.108))+'%');
      i.style.setProperty('--size',(278/(s.widthCm*.109))+'%');
      if(!i.parentNode){i.className='kit-flat';i.alt='';el.append(i)}
    }
    for(;count<images.length;count++)images[count].remove();
  }
  function thumbnail(item) {
    const wrap=document.createElement('div'), rug=portrait(item.color);
    wrap.className='mini-rug';rug.loading='eager';
    wrap.append(rug);decorate(wrap,from(item),item.modules);
    return wrap;
  }
  const current=()=>({...specCopy(),color:form.elements.color.value,modules:enabled()});
  const sameKit=(a,b)=>{
    const prior=from(a);
    return ['shape','widthCm','lengthCm','pile'].every(k=>prior[k]===b[k]) && b.modules.every(k=>prior.tones[k]===b.tones[k]);
  };
  let scene,loading=false;
  const cards={};
  const svg='<svg aria-hidden="true" class="icon"><use href="#cross"/></svg>';
  for(const key of keys){
    const cell=document.createElement('div');
    cell.className='toy-cell';
    cell.innerHTML='<button type="button" class="kit-card" aria-haspopup="dialog"><img alt="" loading="lazy"><span></span></button><button type="button" class="add-one">'+svg+'</button>';
    const [detail,toggle]=cell.querySelectorAll('button');
    detail.dataset.item=key;detail.querySelector('span').textContent=partName(key);
    detail.addEventListener('click',()=>edit(key));
    toggle.addEventListener('click',()=>{
      const input=partInput(key);input.checked=!input.checked;syncKit();
    });
    cards[key]={detail,toggle};
    $('.kit-cards').append(cell);
  }
  function sync(){
    const selected=enabled();
    for(const key of keys){
      const on=selected.includes(key),{detail,toggle}=cards[key];
      const img=detail.querySelector('img'),url=src(key,spec.tones[key]);
      if(img.getAttribute('src')!==url)img.src=url;
      toggle.setAttribute('aria-pressed',String(on));
      toggle.setAttribute('aria-label',(on?'Убрать':'Добавить')+' «'+partName(key)+'»');
      toggle.querySelector('use').setAttribute('href',on?'#tick':'#cross');
    }
    preview.style.setProperty('--ratio',spec.widthCm/spec.lengthCm);
    if(dialog.open)decorate(media,spec,selected);
    const color=preview.dataset.color;
    preview.setAttribute('aria-label',colorName(color)+', '+describe(spec)+', ворс '+spec.pile+' мм');
    document.dispatchEvent(new Event('koto-config'));
    if(scene && (dialog.open||$('#room-dialog').open))scene.update(color,selected,position,specCopy());
  }
  form.addEventListener('kit-sync',sync);
  sync();

  function applySize(w,l,force=false){
    if(isRound()){l=w;length.value=w}
    selectSize(w,l);
    if(!force&&w===spec.widthCm&&l===spec.lengthCm)return;
    spec.widthCm=w;spec.lengthCm=l;
    try { localStorage.setItem(storageKey,JSON.stringify(current())) }
    catch { /* The current tab still keeps the selection. */ }
    sync();
  }
  function setSize(widthCm,lengthCm){
    if(isRound())lengthCm=widthCm;
    if(!definedSize(widthCm)||!definedSize(lengthCm))return false;
    width.value=widthCm;length.value=lengthCm;
    return validate(false,true);
  }
  function validate(report=false,edited=false) {
    let bad=null;
    const values=[];
    for(const input of isRound()?[width]:[width,length]){
      input.style.setProperty('--digits',Math.min(5.2,Math.max(3.1,input.value.length+.05))+'ch');
      const raw=input.value.trim().replace(',','.');
      const value=Number(raw);
      const valid=/^\d{1,3}([.]\d)?$/.test(raw)&&definedSize(value);
      input.setAttribute('aria-invalid',String(!valid && (report || document.activeElement!==input)));
      if(!valid){bad??=input;continue}
      values.push(value);
    }
    const error=$('#size-warning');
    error.hidden=!bad||(!report&&bad===document.activeElement);
    if(bad)error.textContent='Укажите размер от 50 до 400 см. Можно с одной цифрой после запятой.';
    if(bad&&report)bad.focus();
    if(bad)selectSize();
    else if(edited||values[0]!==spec.widthCm||(!isRound()&&values[1]!==spec.lengthCm))applySize(...values);
    return !bad;
  }
  for(const input of [width,length]){
    input.addEventListener('input',()=>validate(false,true));
    input.addEventListener('focus',()=>input.select());
    input.addEventListener('blur',e=>{
      // A preset replaces both values. Reporting an error during this blur
      // would move the radio group out from under the pointer before click.
      if(sizes.contains(e.relatedTarget))return;
      if(validate())input.value=spec[input.name];
    });
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur();validate(true)}});
  }
  for(const option of form.elements.pile)option.addEventListener('change',()=>{
    spec.pile=Number(option.value);sync();
  });
  function flatFallback(){
    preview.classList.remove('can-orbit','is-3d');
    preview.removeAttribute('tabindex');
    preview.removeAttribute('aria-description');
    scene=null;
  }
  function start3D(){
    if(loading || preview.dataset.color==='sunset')return loading;
    preparePortraits();
    loading=new Promise(resolve=>{
      const script=document.createElement('script');
      script.src='kit-3d.js?v=41584bd76f';
      script.onerror=()=>{flatFallback();resolve(null)};
      script.onload=()=>{
        try{
          scene=window.createKitScene(preview,portraits,null,flatFallback);
          if(scene){
            preview.classList.add('can-orbit');preview.tabIndex=0;
            preview.setAttribute('aria-description','Поверните пальцем или клавишами со стрелками. Home возвращает вид сверху.');
            sync();
          }
        }catch(e){flatFallback();console.warn('Оставлен вид сверху.',e)}
        resolve(scene);
      };
      document.head.append(script);
    });
    return loading;
  }
  // Calibrate against the way this person holds the phone. Ignore compass
  // heading, and never apply the preview pose to the meter-scale AR model.
  const orientation=window.DeviceOrientationEvent;
  const motionSurface=matchMedia('(any-pointer:coarse)');
  const room=$('#room-dialog'),basket=$('#cart-dialog');
  let neutral,permission=orientation?.requestPermission?'prompt':'granted';
  let listening=false;
  function sense({beta,gamma}){
    if(!scene||!Number.isFinite(beta)||!Number.isFinite(gamma))return;
    const a=screen.orientation?.angle??window.orientation??0;
    if(!neutral||neutral.a!==a)neutral={a,beta,gamma};
    // Fold the Euler angle discontinuity when the phone crosses vertical.
    const delta=n=>((n+540)%360)-180;
    const x=delta(gamma-neutral.gamma),y=delta(beta-neutral.beta);
    if(Math.abs(x)>100||Math.abs(y)>100){neutral=null;return}
    const r=a*Math.PI/180;
    const limit=v=>Math.sign(v)*Math.min(1,Math.max(0,Math.abs(v)-.65)/25);
    scene.tilt(limit(x*Math.cos(r)+y*Math.sin(r)),limit(y*Math.cos(r)-x*Math.sin(r)));
  }
  function trackMotion(){
    const enabled=!!(orientation&&dialog.open&&!closing&&!room.open&&!toy.open&&!basket.open&&
      !document.hidden&&motionSurface.matches&&!reduced.matches&&permission==='granted');
    if(enabled===listening)return;
    neutral=null;
    listening=enabled;
    if(enabled)window.addEventListener('deviceorientation',sense);
    else{
      window.removeEventListener('deviceorientation',sense);
      scene?.tilt(null);
    }
  }
  const surfaces=new MutationObserver(trackMotion);
  for(const item of [dialog,room,toy,basket])surfaces.observe(item,{attributeFilter:['open']});
  for(const mode of [reduced,motionSurface])mode.addEventListener('change',trackMotion);
  document.addEventListener('visibilitychange',trackMotion);
  function front(instant=true){scene?.angle(0,0,instant);neutral=null}
  function open(gesture){
    front();validate();sync();start3D();
    if(gesture&&permission==='prompt'&&motionSurface.matches&&!reduced.matches){
      permission='pending';
      try{
        orientation.requestPermission().then(result=>{
          permission=result;trackMotion();
        }).catch(()=>{permission='denied'});
      }catch{permission='denied'}
    }
    trackMotion();
  }
  preview.addEventListener('keydown',e=>{
    if(!scene || e.target!==preview)return;
    const d={ArrowLeft:[-.27,0],ArrowRight:[.27,0],ArrowUp:[0,.22],ArrowDown:[0,-.22]};
    if (e.key==='Home')front(false);
    else if(d[e.key])scene.nudge(...d[e.key]);
    else return;
    e.preventDefault();
  });
  let active,choice;
  function showToy(){
    $('.toy-object img').src=src(active,choice);
    all('.toy-tones button').forEach((v,i)=>v.setAttribute('aria-pressed',String(i===choice)));
  }
  function edit(key){
    active=key;choice=spec.tones[key];
    const [title,copy,option,names,shades]=catalog[key];
    $('#toy-title').textContent=title;
    $('#toy-dialog p').textContent=copy;
    $('.toy-tones span').textContent=option;
    const palette=$('.toy-tones div');
    palette.setAttribute('aria-label',option);
    palette.replaceChildren();
    names.forEach((name,i)=>{
      const b=document.createElement('button');
      b.type='button';b.setAttribute('aria-label',name);b.title=name;
      b.style.setProperty('--tone',shades[i]);b.addEventListener('click',()=>{choice=i;showToy()});palette.append(b);
    });
    $('#save-toy').textContent=partInput(key).checked?'Готово':'Добавить';
    $('#drop-toy').hidden=!partInput(key).checked;
    showToy();toy.showModal();toy.scrollTop=0;
  }
  $('#toy-dialog .dismiss').onclick=()=>toy.close();
  $('#save-toy').onclick=()=>{spec.tones[active]=choice;partInput(active).checked=true;syncKit();toy.close()};
  $('#drop-toy').onclick=()=>{partInput(active).checked=false;syncKit();toy.close()};
  return {open,front,sameKit,from,describe,partName,toneName,thumbnail,current,start3D,setSize,validate,scene:()=>scene};
})();
