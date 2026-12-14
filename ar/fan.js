// Scrub the Blender render up to the furthest point reached. The last part
// of the gesture expands the matching stills into a touchable carousel.
(() => {
  const section=$('#rug'), stage=$('.rug-fan__options'), pin=$('.rug-fan__sticky');
  if(reduced.matches||navigator.connection?.saveData)return;
  const film=document.createElement('video');
  film.className='rug-flight';
  film.muted=film.defaultMuted=film.playsInline=true;
  film.disablePictureInPicture=true;
  film.setAttribute('aria-hidden','true');
  film.preload='auto';
  stage.append(film);
  const clamp=v=>Math.min(1,Math.max(0,v));
  const ease=t=>t*t*(3-2*t);
  let furthest=0,desired=0,run=0,lead=0,frame=0,timeout,release;
  let done=false,loaded=false,decoded=false;
  const spread=f=>section.dispatchEvent(new CustomEvent('rug-spread',{detail:f}));
  const warm=new IntersectionObserver(([entry])=>{
    if(entry.isIntersecting)load();
  },{rootMargin:'90% 0px'});
  function load(){
    if(done||loaded)return;
    warm.disconnect();
    loaded=true;
    film.src='parts/flight.mp4';
  }
  function seek(){
    if(done||film.seeking||film.readyState<1)return;
    const time=desired*(film.duration-1/60);
    if(time>film.currentTime+.008)film.currentTime=time;
  }
  // Release the extra pinning distance while stationary, leaving the same
  // content at the same screen coordinates. No empty scrolling on return.
  function unpin(){
    const top=section.getBoundingClientRect().top;
    const offset=Math.min(run,Math.max(0,-top));
    window.removeEventListener('scroll',schedule);
    section.classList.remove('unfolding');
    section.style.removeProperty('height');
    section.style.removeProperty('--pin-height');
    if(offset)window.scrollTo({top:section.offsetTop-top-offset,behavior:'instant'});
  }
  function finish(){
    if(done)return;
    done=true;
    clearTimeout(timeout);
    warm.disconnect();
    measurePin.disconnect();
    section.classList.remove('arriving');
    film.remove();
    film.removeAttribute('src');
    film.load();
    spread(1);
    schedule();
  }
  function paint(){
    frame=0;
    if(done)return;
    const top=section.getBoundingClientRect().top;
    const next=clamp((lead-top)/(lead+run));
    if(next>=.999||top<=-run+1){finish();return}
    if(next<=furthest)return;
    furthest=next;
    const mobile=section.classList.contains('mobile');
    const cut=mobile ? .76 : 1;
    desired=clamp(next/cut);
    if(desired<1){
      load();
      // Open on a single rising edge, then widen to show all four corners.
      const zoom=mobile?1+.55*(1-ease(clamp((desired-.26)/.47))):1;
      film.style.scale=String(zoom);
      // readyState can dip on every seek. Only time out the initial load.
      if(!decoded&&!timeout)timeout=setTimeout(finish,3500);
      seek();
    }else{
      clearTimeout(timeout);
      film.hidden=true;
      section.classList.remove('arriving');
      spread(ease((next-cut)/(1-cut)));
    }
  }
  function schedule(){
    if(done){
      clearTimeout(release);
      release=setTimeout(unpin,200);
    }else if(!frame)frame=requestAnimationFrame(paint);
  }
  // Resizing the pin changes its ancestor's height. Wait for layout to settle
  // before writing it, especially while WebKit is loading the mobile styles.
  const measurePin=new ResizeObserver(()=>requestAnimationFrame(measure));
  function measure(){
    if(done)return;
    const h=pin.offsetHeight;
    run=Math.round(Math.min(940,h*.94));
    lead=Math.round(h*.38);
    section.style.setProperty('--pin-height',h+'px');
    section.style.height=h+run+'px';
    schedule();
  }
  film.addEventListener('loadedmetadata',seek);
  film.addEventListener('loadeddata',()=>{decoded=true;clearTimeout(timeout);seek()});
  film.addEventListener('seeked',seek);
  film.addEventListener('error',finish,{once:true});
  // Direct interaction and keyboard navigation can always skip the flight.
  for(const type of ['focusin','rug-interact','modechange','click'])section.addEventListener(type,finish,true);
  reduced.addEventListener('change',finish,{once:true});
  section.classList.add('unfolding','arriving');
  measure();
  measurePin.observe(pin);
  warm.observe(section);
  addEventListener('scroll',schedule,{passive:true});
})();
