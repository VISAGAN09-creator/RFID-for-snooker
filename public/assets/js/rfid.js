(() => {
  let last = '', lastAt = 0, buffer = '', tick = 0;
  const emit = uid => { uid = uid.trim().toUpperCase(); if (!/^[A-Z0-9:-]{4,64}$/.test(uid) || (uid === last && Date.now() - lastAt < 2000)) return; last = uid; lastAt = Date.now(); document.dispatchEvent(new CustomEvent('rfid:scan', {detail:{uid,source:'keyboard'}})); };
  window.addEventListener('keydown', e => { const now=Date.now(); if(e.key==='Enter'){if(buffer)emit(buffer);buffer='';clearTimeout(tick);return;} if(e.key.length===1 && !e.ctrlKey && !e.altKey){if(now-lastAt>1000)buffer='';buffer+=e.key;clearTimeout(tick);tick=setTimeout(()=>buffer='',250);} });
  window.RFID = { simulate(uid){ if(document.body.dataset.rfidSimulation!=='enabled') throw new Error('RFID simulation is disabled.'); document.dispatchEvent(new CustomEvent('rfid:scan',{detail:{uid:uid.trim().toUpperCase(),source:'simulation'}})); } };
})();
