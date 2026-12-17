(() => {
  const panel=$('#room-dialog'),ar=$('#ios-open'),download=$('#get-usdz');
  const banner=$('#try-room [data-preview-room]'),card=$('#kit-form [data-preview-room]');
  const root=$('#xr-hud');
  const kitNote=$('#kit-entry-note'),bannerNote=$('#banner-entry-note');
  const params=new URLSearchParams(location.search);
  const direct=params.get('ar')==='1';
  const canApple=!!ar.relList.supports?.('ar')&&(navigator.maxTouchPoints>0||/iPhone|iPod|iPad/.test(navigator.userAgent));
  const permissions=document.permissionsPolicy||document.featurePolicy;
  const permitted=feature=>window.isSecureContext&&permissions?.allowsFeature?.(feature)!==false;
  const canXR=!!navigator.xr?.requestSession&&location.protocol!=='file:'&&permitted('xr-spatial-tracking');

  let basicXR=false,away=false,attempt,busy,assetURL,stockTask,exporter,generation=0,bannerKey;
  // Probe without requesting the camera. Never await the probe in the tap handler.
  let supported=canXR;
  if(canXR&&!canApple&&navigator.xr.isSessionSupported){
    navigator.xr.isSessionSupported('immersive-ar').then(ok=>{supported=ok}).catch(()=>{});
  }
  // The old sample dialog is never presented. The viewer still reads its open
  // flag when synchronising a model outside the kit and pausing preview light.
  panel.hidden=true;
  download.type='button';
  card.after(download);
  // Modal dialogs make the rest of the page inert. Use the live region in
  // the current surface, without taking focus or scrolling to the message.
  let visibleNote, hideTimer, clearTimer;
  function dismissNote(){
    clearTimeout(hideTimer);
    clearTimeout(clearTimer);
    if(!visibleNote)return;
    const note=visibleNote;
    note.classList.remove('visible');
    clearTimer=setTimeout(()=>{
      note.textContent='';
      visibleNote=null;
    },200);
  }
  function message(text,kind='error'){
    const note=dialog.open?kitNote:bannerNote;
    clearTimeout(hideTimer);
    clearTimeout(clearTimer);
    if(visibleNote&&visibleNote!==note){
      visibleNote.classList.remove('visible');
      visibleNote.textContent='';
    }
    visibleNote=note;
    note.dataset.kind=kind;
    note.textContent=text;
    note.classList.add('visible');
    hideTimer=setTimeout(dismissNote,5000);
  }
  dialog.addEventListener('focusin',()=>{if(visibleNote===bannerNote)dismissNote()});
  function loading(button){
    if(busy){
      busy.removeAttribute('aria-busy');
      busy.querySelector('.entry-label').textContent='Примерить в комнате';
    }
    busy=button;
    if(!busy)return;
    busy.setAttribute('aria-busy','true');
    busy.querySelector('.entry-label').textContent='Открываем камеру…';
  }
  function refreshBanner(){
    const detail=kitViewer.current();
    const key=detail.color+detail.pile+detail.shape;
    if(bannerKey===key)return;
    bannerKey=key;
    $('.rug-in-room').replaceChildren(kitViewer.thumbnail({...detail,widthCm:120,lengthCm:160,modules:[]}));
  }
  const bannerObserver=new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting)return;
    bannerObserver.disconnect();
    refreshBanner();
  },{rootMargin:'500px 0px'});
  bannerObserver.observe(banner);
  document.addEventListener('koto-config',refreshBanner);

  function releaseFile(){
    if(assetURL)URL.revokeObjectURL(assetURL);
    assetURL=null;stockTask=null;ar.removeAttribute('href');
    download.disabled=false;download.textContent='Сохранить для iPhone';
  }
  let configuration=JSON.stringify(kitViewer.current());
  document.addEventListener('koto-config',()=>{
    const next=JSON.stringify(kitViewer.current());
    if(next===configuration)return;
    configuration=next;
    if(!attempt){
      generation++;
      releaseFile();loading(null);
    }
    dismissNote();
    download.hidden=true;
  });
  function loadExporter(){
    if(!exporter)exporter=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='kit-apple.js?v=41584bd76f';s.onload=resolve;s.onerror=()=>{exporter=null;reject(Error('USDZ'))};document.head.append(s);
    });
    return exporter;
  }
  async function prepare(id) {
    if(assetURL)return assetURL;
    const viewer=kitViewer.scene();
    if(!viewer)throw Error('3D');
    await loadExporter();
    if(id!==generation)return null;
    const model=await viewer.roomModel(true);
    try{
      if(id!==generation)return null;
      const blob=await window.kotoUSDZ(model);
      if(id!==generation)return null;
      assetURL=URL.createObjectURL(blob);
      return assetURL;
    }finally{model.userData.disposeAR?.()}
  }
  download.onclick=async()=>{
    const id=generation;
    download.disabled=true;download.textContent='Готовим модель…';
    try{
      await kitViewer.start3D();
      if(id!==generation)return;
      const url=await prepare(id);
      if(id!==generation||!url)return;
      const link=document.createElement('a'),s=kitViewer.current();
      const dimensions=s.shape==='round'?'round-'+s.widthCm:s.widthCm+'x'+s.lengthCm;
      link.href=url;link.download='Kototok-'+dimensions+'cm-'+s.pile+'mm.usdz';
      document.body.append(link);link.click();link.remove();
    }catch{if(id===generation)message('Не удалось подготовить 3D-файл. Повторите попытку.')}
    finally{if(id===generation){download.disabled=false;download.textContent='Сохранить для iPhone'}}
  };

  function backToKit(){
    if(!dialog.open)openKit(banner);
    dialog.scrollTop=0;
    card.focus({preventScroll:true});
  }
  function unavailable(){
    if(!dialog.open||banner.getClientRects().length){
      message('Здесь AR недоступна. Попробуйте Safari или Chrome.');
      return;
    }
    message('Откройте примерку на телефоне или сохраните модель для iPhone.','info');
    download.hidden=false;
  }
  function failure(error,request){
    if(!supported)return unavailable();
    if(request&&!basicXR&&['NotSupportedError','TypeError'].includes(error.name)){
      basicXR=true;
      message('Часть датчиков недоступна. Нажмите ещё раз для примерки без проверки границ пола.');
      return;
    }
    message(['NotAllowedError','SecurityError'].includes(error.name)?
      'Разрешите доступ к AR в настройках браузера.':
      'Не удалось открыть AR. Проверьте доступ к камере и поддержку ARCore.');
  }

  // Keep the last confirmed pair off the preview renderer until XR has ended.
  const validCm=n=>Number.isFinite(n)&&n>=50&&n<=400&&Number.isInteger(n*10);
  document.addEventListener('koto-ar-size',event=>{
    if(!attempt?.session||attempt.error||attempt.ready)return;
    const {widthCm,lengthCm}=event.detail||{};
    if(!validCm(widthCm)||!validCm(lengthCm))return;
    attempt.size={widthCm,lengthCm};
    // Save the confirmed pair before returning control to Chrome's AR runtime.
    // Even a discarded tab can restore this draft without adding to the cart.
    try{localStorage.setItem(storageKey,JSON.stringify({...attempt.initial,...attempt.size}))}catch{}
  });
  const currentRoom=run=>run.id===generation&&run.fromKit===dialog.open;
  function finish(run){
    if(away||run!==attempt)return;
    attempt=null;panel.open=false;loading(null);
    const current=currentRoom(run);
    if(run.size){
      const {widthCm,lengthCm}=run.size,now=kitViewer.current();
      // A slow end after dismissal must not overwrite edits made back in the card.
      if(now.shape===run.initial.shape&&now.widthCm===run.initial.widthCm&&now.lengthCm===run.initial.lengthCm&&
        (widthCm!==now.widthCm||lengthCm!==now.lengthCm)){
        kitViewer.setSize(widthCm,lengthCm);
      }
    }
    if(!current)return;
    if(run.error)failure(run.error,false);
    else backToKit();
  }
  function ended(run){
    if(run.ended)return;
    run.ended=true;
    // A native end event may reach us before the gesture and Three.js listeners.
    // Wait a task so their callbacks can finish before updating the card.
    setTimeout(()=>{run.ready=true;finish(run)},0);
  }
  async function endSession(session){
    try{await session.end()}catch{} // The runtime may already have ended it.
  }
  function stopXR(){
    const run=attempt;
    if(!run||run.stopping||run.ended)return;
    if(!run.session){
      // requestSession cannot be cancelled. Its result belongs only to this run.
      attempt=null;loading(null);
      return;
    }
    // The HUD disables Done while its own session.end() is pending. A pagehide
    // or dialog close in that interval must wait for the same end event.
    if($('#xr-exit').disabled)return;
    run.stopping=true;
    endSession(run.session).then(()=>ended(run));
  }
  async function startXR(){
    const run=attempt={id:generation,initial:kitViewer.current(),fromKit:dialog.open};
    // Keep the native overlay in the active focus scope, even with the card open.
    (dialog.open?dialog:document.body).append(root);
    const optionalFeatures=basicXR?['dom-overlay']:['dom-overlay','anchors','local-floor','plane-detection'];
    const options={requiredFeatures:['hit-test'],optionalFeatures,domOverlay:{root}};
    if(!basicXR&&params.get('depth')==='1'&&window.XRFrame&&'getDepthInformation' in XRFrame.prototype){
      optionalFeatures.push('depth-sensing');
      options.depthSensing={usagePreference:['cpu-optimized'],dataFormatPreference:['luminance-alpha','float32']};
    }
    try{
      // Request directly in the tap handler. Only another tap can retry.
      const request=navigator.xr.requestSession('immersive-ar',options);
      const ready=kitViewer.start3D();
      const session=await request;
      if(run!==attempt||!currentRoom(run)||away){
        if(run===attempt)stopXR();
        await endSession(session);return;
      }
      run.session=session;
      session.addEventListener('end',()=>ended(run),{once:true});
      await ready;
      if(run.stopping||run.ended||run!==attempt)return;
      if(!currentRoom(run)){stopXR();return}
      panel.open=true;
      syncKit();
      const viewer=kitViewer.scene(),model=await viewer.roomModel();
      if(run.stopping||run.ended||!currentRoom(run)){
        model.userData?.disposeAR?.();
        return;
      }
      // showXR resolves at startup. The end event releases the launch lock.
      await viewer.showXR(session,model,root);
      // Older cached 3D bundles also append the scale on each resize.
      const label=$('#xr-size'),suffix=' · 1:1';
      if(!run.ended&&label.textContent.endsWith(suffix)){
        const trim=()=>{
          const text=label.firstChild;
          if(text?.data?.endsWith(suffix))text.deleteData(text.length-suffix.length,suffix.length);
        };
        trim();
        const observer=new MutationObserver(trim);
        observer.observe(label,{childList:true});
        session.addEventListener('end',()=>observer.disconnect(),{once:true});
      }
    }catch(error){
      // showXR can end the session itself before rejecting its startup promise.
      if(run!==attempt||run.stopping)return;
      if(run.session)run.error=error;
      else if(currentRoom(run))failure(error,true);
      stopXR();
    }
  }
  async function prepareStock(id){
    const current=kitViewer.current();
    const preset=document.documentElement.dataset.baseRug;
    const key=current.widthCm+'x'+current.lengthCm;
    const stock={'57x86':preset,'120x160':'rug-120x160.usdz','160x230':'rug-160x230.usdz'};
    const readyFile=preset&&current.shape!=='round'&&current.color==='lavender'&&current.pile===8&&!current.modules.length&&stock[key];
    if(!readyFile)return;
    let src=readyFile+'?v=41584bd76f';
    // A static host may serve USDZ as application/octet-stream. Quick Look
    // needs model/vnd.usdz+zip. Use a typed blob and fall back to local export.
    if(document.documentElement.hasAttribute('data-static-rug')){
      try{
        const response=await fetch(src);
        if(!response.ok||response.headers.get('content-type')?.includes('text/html'))return;
        const file=await response.blob();
        if(id!==generation)return;
        if(file.type!=='model/vnd.usdz+zip'){
          src=assetURL=URL.createObjectURL(file.slice(0,file.size,'model/vnd.usdz+zip'));
        }
      }catch{return}
    }
    ar.href=src+'#allowsContentScaling=0';
  }
  // Warm only the matching packaged file as the button comes into view.
  // A ready Quick Look link can be activated synchronously in the first tap.
  if(canApple&&document.documentElement.dataset.baseRug&&!navigator.connection?.saveData){
    const near=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting))stockTask??=prepareStock(generation);
    },{rootMargin:'200px'});
    near.observe(banner);near.observe(card);
  }
  async function quickLook(id){
    if(!ar.hasAttribute('href')){
      await (stockTask??=prepareStock(id));
      if(id!==generation)return;
      if(!ar.hasAttribute('href')){
        await kitViewer.start3D();if(id!==generation)return;
        panel.open=true;
        try{syncKit()}finally{panel.open=false}
        const src=await prepare(id);
        if(id!==generation)return;
        ar.href=src+'#allowsContentScaling=0';
      }
      if(navigator.userActivation?.isActive===false){
        message('Ковёр готов. Нажмите «Примерить в комнате» ещё раз.','info');
        return;
      }
    }
    (dialog.open?dialog:document.body).append(ar);
    ar.click();
  }
  async function open(){
    if(away||busy||attempt||(dialog.open&&!kitViewer.validate(true)))return;
    dismissNote();
    if(!canApple&&!supported)return unavailable();
    loading(dialog.open?card:banner);
    if(!canApple)return startXR();
    const id=generation;
    try{await quickLook(id)}
    catch{if(id===generation)message('Не удалось подготовить ковёр. Попробуйте ещё раз в Safari.')}
    finally{if(id===generation)loading(null)}
  }
  function cancel(){
    generation++;
    stopXR();
    releaseFile();loading(null);
  }
  dialog.addEventListener('close',()=>{
    if(!dialog.open){
      cancel();dismissNote();download.hidden=true;
    }
  });
  window.addEventListener('pagehide',()=>{
    dismissNote();
    away=true;
    if(attempt)stopXR();
    else cancel();
  });
  window.addEventListener('pageshow',()=>{
    away=false;
    if(attempt?.ready)finish(attempt);
  });
  all('[data-preview-room]').forEach(button=>button.onclick=open);
  // A QR navigation has no user gesture. Land on the same one-tap entry.
  if(direct)document.addEventListener('DOMContentLoaded',()=>{
    (banner.getClientRects().length?$('#try-room'):$('#shades')).scrollIntoView();
  },{once:true});
})();
