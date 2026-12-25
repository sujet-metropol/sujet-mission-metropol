// The button and the illustration swing together around the brass loop.
// The independent CSS "rotate" keeps its idle rhythm between gestures.
;(()=>{
  const key=document.querySelector('.night-key .swing')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const limit=(v,max)=>Math.max(-max,Math.min(max,v))
  let grip=null,swing=null,dragged=false

  function stop(){
    swing?.cancel()
    swing=null
    key.style.removeProperty('transform')
  }

  function release(angle,velocity){
    stop()
    if(reduced.matches||!key.animate||(!angle&&!velocity))return
    // Damped pendulum about the resting swing. Match both position and
    // velocity at release, then return to the CSS motion without a snap.
    const decay=1.48,frequency=4.8
    const amplitude=(velocity+angle*decay)/frequency
    const frames=Array.from({length:121},(_,i)=>{
      const t=i*.03
      const a=Math.exp(-decay*t)*(angle*Math.cos(frequency*t)+amplitude*Math.sin(frequency*t))
      return {transform:'rotate('+(i===120?0:a)+'rad)'}
    })
    swing=key.animate(frames,{duration:3600})
    swing.onfinish=()=>{swing=null}
  }

  function bearing(e){
    return Math.atan2(grip.pivotX-e.clientX,Math.max(grip.minRadius,e.clientY-grip.pivotY))
  }

  key.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||grip)return
    dragged=false
    key.setPointerCapture(e.pointerId)
    key.classList.add('held')
    const box=key.parentElement.getBoundingClientRect()
    const style=getComputedStyle(key)
    const [x,y]=style.transformOrigin.split(' ').map(parseFloat)
    const matrix=style.transform==='none'?null:new DOMMatrixReadOnly(style.transform)
    const angle=matrix?Math.atan2(matrix.b,matrix.a):0
    stop()
    grip={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,angle,velocity:0,
          pivotX:box.left+x,pivotY:box.top+y,minRadius:box.height*.28}
    grip.offset=angle-bearing(e)
    key.style.transform='rotate('+angle+'rad)'
  })

  key.addEventListener('pointermove',e=>{
    if(e.pointerId!==grip?.id)return
    if(!dragged){
      const dx=Math.abs(e.clientX-grip.x),dy=Math.abs(e.clientY-grip.y)
      if(dx<5||dx<dy)return
      dragged=true
    }
    const angle=limit(grip.offset+bearing(e),.59)
    const dt=Math.max(8,e.timeStamp-grip.time)
    const speed=limit((angle-grip.angle)*1000/dt,2.4)
    grip.velocity=.36*grip.velocity+.64*speed
    grip.time=e.timeStamp
    grip.angle=angle
    key.style.transform='rotate('+angle+'rad)'
  })

  function letGo(e){
    if(e.pointerId!==grip?.id)return
    const {angle,velocity,time}=grip
    grip=null
    key.classList.remove('held')
    if(e.type!=='pointerup')dragged=true
    const fresh=e.type==='pointerup'&&e.timeStamp-time<80
    release(angle,fresh?velocity:0)
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])key.addEventListener(type,letGo)
  key.addEventListener('click',e=>{
    if(dragged&&e.detail!==0)return
    key.setAttribute('aria-pressed',String(key.getAttribute('aria-pressed')!=='true'))
  })
  function reset(){
    if(grip){
      dragged=true
      if(key.hasPointerCapture(grip.id))key.releasePointerCapture(grip.id)
      grip=null
      key.classList.remove('held')
    }
    stop()
  }
  reduced.addEventListener('change',reset)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()})
  addEventListener('blur',reset)
  addEventListener('resize',()=>{if(grip)reset()})
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)reset()}).observe(key.parentElement)
  }
  key.disabled=false
})()
