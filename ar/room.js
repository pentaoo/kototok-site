(() => {
  const panel=$('#room-dialog'), info=$('.room-info'), stage=$('#room-stage');

  const overlay=$('#room-rug'),ar=$('#ios-open'),xr=$('#webxr-open');
  const download=$('#get-usdz'),loading=$('#ready-ar'),copy=$('#copy-room');
  const params=new URLSearchParams(location.search);
  const direct=params.get('ar')==='1';
  const phone=direct||(window.top===window&&location.protocol!=='file:'&&navigator.maxTouchPoints>0&&matchMedia('(pointer:coarse) and (max-width:1024px)').matches);
  const canApple=!!ar.relList.supports?.('ar')&&(navigator.maxTouchPoints>0||/iPhone|iPod|iPad/.test(navigator.userAgent));
  const permissions=document.permissionsPolicy||document.featurePolicy;
  const permitted=feature=>window.isSecureContext&&permissions?.allowsFeature?.(feature)!==false;
  const canXR=!!navigator.xr&&location.protocol!=='file:'&&permitted('xr-spatial-tracking');

  let basicXR=false,away=false,attempt;
  let x=.55,y=.24,angle=90,assetURL,exporter,generation=0,bannerKey;
  const message=text=>info.textContent=text;
  const clip=(n,a,b)=>Math.max(a,Math.min(n,b));
  function refreshBanner(){
    const detail=kitViewer.current();
    const key=detail.color+detail.pile;
    if(bannerKey===key)return;
    bannerKey=key;
    $('.rug-in-room').replaceChildren(kitViewer.thumbnail({...detail,widthCm:120,lengthCm:160,modules:[]}));
  }
  refreshBanner();
  document.addEventListener('koto-config',refreshBanner);

  // The furnished sample is separate from the metric tracking session.
  function paint(){
    overlay.style.width=kitViewer.current().widthCm*1.088/336*100+'%';
    overlay.style.left=x*100+'%';overlay.style.top=y*100+'%';
    overlay.style.transform='rotate('+angle+'deg)';
  }
  function refreshRoom(){
    const current=kitViewer.current();
    overlay.replaceChildren(kitViewer.thumbnail(current));
    $('.room-measure span').textContent=current.widthCm+' × '+current.lengthCm+' см · Ворс '+current.pile+' мм';
    // At 90° the width runs vertically in the 336 × 285.6 cm sample room.
    x=.55;y=clip(current.widthCm*1.088/285.6/2+.03,.24,.5);angle=90;paint();
    return current;
  }
  let drag;
  overlay.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag)return;
    drag={id:e.pointerId,x,y,clientX:e.clientX,clientY:e.clientY,rect:stage.getBoundingClientRect()};
    overlay.setPointerCapture(e.pointerId);
  });
  overlay.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    x=clip(drag.x+(e.clientX-drag.clientX)/drag.rect.width,.03,.97);
    y=clip(drag.y+(e.clientY-drag.clientY)/drag.rect.height,.03,.97);
    paint();
  });
  overlay.addEventListener('lostpointercapture',()=>{drag=null});
  overlay.addEventListener('keydown',e=>{
    const d={ArrowLeft:[-.03,0],ArrowRight:[.03,0],ArrowUp:[0,-.03],ArrowDown:[0,.03]}[e.key];
    if(!d)return;e.preventDefault();x=clip(x+d[0],.03,.97);y=clip(y+d[1],.03,.97);paint();
  });
  $('#rotate-room').onclick=()=>{angle=(angle+45)%360;paint()};
  function loadExporter(){
    if(!exporter)exporter=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='kit-apple.js?v=ar3';s.onload=resolve;s.onerror=()=>{exporter=null;reject(Error('USDZ'))};document.head.append(s);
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
      const url=await prepare(id);
      if(id!==generation||!url)return;
      const link=document.createElement('a'),s=kitViewer.current();
      link.href=url;link.download='Kototok-'+s.widthCm+'x'+s.lengthCm+'cm-'+s.pile+'mm.usdz';
      document.body.append(link);link.click();link.remove();
    }catch{if(id===generation)message('Не удалось подготовить 3D-файл. Повторите попытку.')}
    finally{if(id===generation){download.disabled=false;download.textContent='Сохранить для iPhone'}}
  };

  function state(kind,hint){
    panel.classList.toggle('has-ar',kind==='ios'||kind==='xr');
    panel.classList.toggle('is-phone',phone);
    ar.hidden=kind!=='ios';xr.hidden=kind!=='xr';loading.hidden=kind!=='loading';
    download.hidden=phone||canApple||!kitViewer.scene();
    copy.hidden=kind!=='unsupported'||!phone||location.protocol!=='https:';
    copy.textContent='Скопировать ссылку';
    $('#room-heading').textContent=phone?'Примерить дома':'Примерка';
    message(hint);
  }
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);copy.textContent='Ссылка скопирована'}
    catch{window.prompt('Скопируйте ссылку',location.href)}
  };
  function backToKit(){
    if(!panel.open)return;
    panel.close();
    if(!dialog.open)openKit($('#try-room [data-preview-room]'));
    dialog.scrollTop=0;
  }
  function failure(error,request){
    if(request&&!basicXR&&['NotSupportedError','TypeError'].includes(error.name)){
      basicXR=true;
      message('Часть датчиков недоступна. Нажмите ещё раз для примерки 1:1 без проверки границ пола.');
      return;
    }
    message(['NotAllowedError','SecurityError'].includes(error.name)?
      'Разрешите сайту доступ к дополненной реальности в настройках браузера и попробуйте ещё раз.':
      'Не удалось открыть AR. Проверьте поддержку ARCore и разрешения камеры в Chrome.');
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
  const currentRoom=run=>run.id===generation&&panel.open;
  function finish(run){
    if(away||run!==attempt)return;
    attempt=null;xr.disabled=false;
    if(run.size){
      const {widthCm,lengthCm}=run.size,now=kitViewer.current();
      // A slow end after dismissal must not overwrite edits made back in the card.
      if(now.widthCm===run.initial.widthCm&&now.lengthCm===run.initial.lengthCm&&
        (widthCm!==now.widthCm||lengthCm!==now.lengthCm)){
        kitViewer.setSize(widthCm,lengthCm);
        if(panel.open)refreshRoom();
      }
    }
    if(!currentRoom(run))return;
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
      attempt=null;xr.disabled=false;
      return;
    }
    // The HUD disables Done while its own session.end() is pending. A pagehide
    // or dialog close in that interval must wait for the same end event.
    if($('#xr-exit').disabled)return;
    run.stopping=true;
    endSession(run.session).then(()=>ended(run));
  }
  xr.onclick=async()=>{
    if(away||attempt||xr.disabled||xr.hidden||!panel.open)return;
    const run=attempt={id:generation,initial:kitViewer.current()};
    xr.disabled=true;
    const root=$('#xr-hud');
    const optionalFeatures=basicXR?['dom-overlay']:['dom-overlay','anchors','local-floor','plane-detection'];
    const options={requiredFeatures:['hit-test'],optionalFeatures,domOverlay:{root}};
    if(!basicXR&&params.get('depth')==='1'&&window.XRFrame&&'getDepthInformation' in XRFrame.prototype){
      optionalFeatures.push('depth-sensing');
      options.depthSensing={usagePreference:['cpu-optimized'],dataFormatPreference:['luminance-alpha','float32']};
    }
    try{
      // Request directly in the tap handler. Only another tap can retry.
      const session=await navigator.xr.requestSession('immersive-ar',options);
      if(run!==attempt||!currentRoom(run)||away){await endSession(session);return}
      run.session=session;
      session.addEventListener('end',()=>ended(run),{once:true});
      const viewer=kitViewer.scene(),model=await viewer.roomModel();
      if(run.stopping||run.ended||!currentRoom(run)){
        model.userData?.disposeAR?.();
        return;
      }
      // showXR resolves at startup. The end event releases the launch lock.
      await viewer.showXR(session,model,root);
    }catch(error){
      // showXR can end the session itself before rejecting its startup promise.
      if(run!==attempt||run.stopping)return;
      if(run.session)run.error=error;
      else if(currentRoom(run))failure(error,true);
      stopXR();
    }
  };
  async function open(){
    if(away||panel.open||(dialog.open&&!kitViewer.validate(true)))return;
    // close is queued and may still belong to a previous opening of this dialog.
    resetRoom();
    const id=generation;
    panel.showModal();panel.scrollTop=0;syncKit();
    const current=refreshRoom();
    xr.disabled=!!attempt;
    state('loading','Готовим ковёр в масштабе 1:1…');
    const preset=document.documentElement.dataset.baseRug;
    const key=current.widthCm+'x'+current.lengthCm;
    const stock={'57x86':preset,'120x160':'rug-120x160.usdz','160x230':'rug-160x230.usdz'};
    const readyFile=preset&&current.color==='lavender'&&current.pile===8&&!current.modules.length&&stock[key];
    try{
      if(canApple){
        let src=readyFile?readyFile+'?v=3':null;
        // A static host may serve USDZ as application/octet-stream. Quick Look
        // needs model/vnd.usdz+zip. Use a typed blob and fall back to local export.
        if(src&&document.documentElement.hasAttribute('data-static-rug')){
          try{
            const response=await fetch(src);
            if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('USDZ unavailable');
            const file=await response.blob();
            if(id!==generation)return;
            if(file.type!=='model/vnd.usdz+zip'){
              src=assetURL=URL.createObjectURL(new Blob([file],{type:'model/vnd.usdz+zip'}));
            }
          }catch{src=null}
          if(id!==generation)return;
        }
        if(!src){
          await kitViewer.start3D();if(id!==generation)return;
          src=await prepare(id);
        }
        if(id!==generation)return;
        ar.href=src+'#allowsContentScaling=0';
        state('ios','Наведите камеру на пол и медленно подвигайте телефон. Ковёр появится в масштабе 1:1.');
        return;
      }
      const supported=canXR&&await navigator.xr.isSessionSupported('immersive-ar');
      if(id!==generation)return;
      if(supported||!phone)await kitViewer.start3D();
      if(id!==generation)return;
      if(supported&&kitViewer.scene()){
        state('xr','Наведите камеру на пол и задержите телефон на секунду. Ковёр ляжет на пол в масштабе 1:1.');
        return;
      }
      state('unsupported',phone?'Здесь AR недоступна. Откройте ссылку в Safari на iPhone или в Chrome на Android с ARCore.':
        'Для примерки в масштабе 1:1 откройте сайт на телефоне. На iPhone можно открыть файл ковра в AR.');
    }catch{
      if(id===generation)state('unsupported','Не удалось подготовить AR. Откройте сайт в Safari на iPhone или Chrome на Android и попробуйте ещё раз.');
    }
  }
  function resetRoom(){
    generation++;drag=null;
    stopXR();
    download.disabled=false;download.textContent='Сохранить для iPhone';
    if(assetURL)URL.revokeObjectURL(assetURL);
    assetURL=null;ar.removeAttribute('href');
  }
  $('#back-to-kit').onclick=backToKit;
  $('#room-dialog .dismiss').onclick=()=>panel.close();
  panel.addEventListener('close',()=>{if(!panel.open)resetRoom()});
  window.addEventListener('pagehide',()=>{away=true;stopXR()});
  window.addEventListener('pageshow',()=>{
    away=false;
    if(attempt?.ready)finish(attempt);
  });
  $('#turn-kit').onclick=open;
  all('[data-preview-room]').forEach(button=>button.onclick=open);
  if(direct)open();
})();
