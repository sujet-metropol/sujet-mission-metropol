// The scroll chooses when to cue the film. Once started, the source clock
// owns playback, so the needle and the ball keep moving at rest.
;(()=>{
  const run=document.querySelector('#now'),stage=run.querySelector('.film-stage')
  const film=run.querySelector('#metropol'),screen=run.querySelector('.screening')
  const sound=screen.querySelector('.film-sound'),play=screen.querySelector('.film-play')
  const eye=document.querySelector('#eye-sound')
  const key=document.querySelector('#clef')
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  const poster='assets/premiere/needle.webp'
  const invitation='assets/premiere/invitation.webp'
  const compact='assets/premiere/metropol-720.mp4'
  const connection=navigator.connection
  const local=['localhost','127.0.0.1',''].includes(location.hostname)
  const light=connection?.saveData||(!local&&connection?.downlink>0&&connection.downlink<7)
  let prepared=false,show=false,near=true,visible=false,paused=false
  let frame=0,lastScroll=0
  // Only the guest can change this preference. Autoplay may temporarily
  // require a silent picture, even when sound is wanted.
  let wantsSound=true

  function chooseSound(on){
    wantsSound=on
    film.muted=!on
    eye.setAttribute('aria-pressed',String(on))
  }

  function selectSource(){
    if(light&&film.getAttribute('src')!==compact)film.src=compact
  }
  eye.addEventListener('click',()=>{
    chooseSound(eye.getAttribute('aria-pressed')!=='true')
    if(!wantsSound)return
    // Safari associates a media gesture with the specific player. Cue
    // that same element during the tap, then pause in the same task so
    // no sound or picture runs ahead of the scroll.
    if(!prepared){
      if(document.documentElement.classList.contains('prints-ready'))prepare()
      else{selectSource();film.preload='metadata'}
    }
    const cue=film.play()
    film.pause()
    cue.catch(error=>{
      // Aborting the pending play is expected. The normal autoplay
      // fallback still applies if the browser declined the gesture.
      if(error.name!=='AbortError')eye.setAttribute('aria-pressed','false')
    })
  })
  eye.hidden=false

  function prepare(){
    if(prepared)return
    prepared=true
    selectSource()
    film.poster=still.matches?invitation:poster
    film.preload=still.matches||connection?.saveData?'none':'auto'
  }
  // Start the reveal on the player's clock. The final word stays in view
  // while a cold connection buffers, and the glint lands on the needle.
  function reveal(){
    if(show&&visible)run.classList.add('picture-ready')
  }
  function controls(){
    const offerSound=wantsSound&&film.muted&&!film.paused
    sound.classList.toggle('has-sound',!film.muted)
    sound.classList.toggle('sound-hint',offerSound)
    sound.setAttribute('aria-label',film.muted?'Включить звук':'Выключить звук')
    screen.classList.toggle('is-playing',!film.paused)
    play.setAttribute('aria-label',film.paused?'Смотреть фильм':offerSound?'Включить звук фильма':'Пауза')
  }
  async function start(){
    if(!visible||document.hidden)return
    prepare()
    play.hidden=false
    sound.hidden=false
    film.muted=!wantsSound
    try{
      await film.play()
      if(!film.muted)eye.setAttribute('aria-pressed','true')
    }catch(error){
      if(error.name==='AbortError'||!visible)return
      if(error.name==='NotAllowedError'&&!film.muted){
        // Never hold the transition on a still just for audio permission.
        eye.setAttribute('aria-pressed','false')
        film.muted=true
        try{
          await film.play()
          return
        }catch(retry){
          if(retry.name==='AbortError'||!visible)return
        }
      }
      // Some power-saving modes prohibit even muted playback.
      film.muted=!wantsSound
      paused=true
      controls()
      reveal()
    }
  }
  function sync(){
    frame=0
    const motion=!still.matches
    const rect=run.getBoundingClientRect()
    const height=stage.offsetHeight
    const previous=show
    // Cue as soon as the headline lands, with a little room to scroll
    // back without restarting the film on every small bounce.
    show=motion&&height>0&&rect.top<=(show?height*.07:1)
    const wasVisible=visible
    visible=!document.hidden&&height>0&&rect.bottom>innerHeight*.38&&
      (motion?show:screen.getBoundingClientRect().top<innerHeight*.9)
    if(!prepared&&near&&rect.bottom>0&&rect.top<innerHeight*3)prepare()
    if(show!==previous){
      run.classList.toggle('show-film',show)
      if(!show){
        run.classList.remove('picture-ready')
        paused=false
        if(motion&&prepared&&!film.error)film.poster=poster
        if(film.currentTime)film.currentTime=0
      }
    }
    if(screen.inert!==(motion&&!show))screen.inert=motion&&!show
    if(!visible){
      if(!film.paused)film.pause()
      return
    }
    if(!wasVisible){
      prepare()
      screen.classList.remove('finished')
      if(!motion||paused||film.ended){
        play.hidden=sound.hidden=false
        controls()
        reveal()
      }else start()
    }
  }
  function schedule(){
    lastScroll=performance.now()
    if((near||visible)&&!frame)frame=requestAnimationFrame(sync)
  }
  function adapt(){
    film.pause()
    paused=visible=false
    if(prepared)film.poster=still.matches?invitation:poster
    sync()
  }
  function enableSound(){
    chooseSound(true)
    paused=false
    start()
  }
  function awaitingSound(){
    return visible&&wantsSound&&film.muted&&!film.paused
  }
  play.addEventListener('click',()=>{
    if(awaitingSound())return enableSound()
    paused=!film.paused
    if(paused)film.pause()
    else start()
  })
  sound.addEventListener('click',()=>{
    if(film.muted)return enableSound()
    chooseSound(false)
  })
  screen.addEventListener('click',event=>{
    if(!event.target.closest('button')&&awaitingSound())enableSound()
  })
  // Use a scroll gesture for sound only if the browser recognises it as
  // activation. A wheel event alone doesn't provide that permission.
  let touchY=0
  run.addEventListener('touchstart',event=>{touchY=event.touches[0].clientY},{passive:true})
  run.addEventListener('touchend',event=>{
    if(awaitingSound()&&navigator.userActivation?.isActive&&
       Math.abs(event.changedTouches[0].clientY-touchY)>15)enableSound()
  },{passive:true})
  addEventListener('keydown',event=>{
    if(awaitingSound()&&event.isTrusted&&!event.repeat&&
       ['ArrowDown','ArrowUp','PageDown','PageUp'].includes(event.key))enableSound()
  })
  for(const name of ['play','pause','volumechange'])film.addEventListener(name,controls)
  film.addEventListener('playing',reveal)
  film.addEventListener('ended',()=>{
    // Hand off only if the visitor stayed on the film. A scroll past it
    // must never pull them back up from the key or the artist deck.
    const advance=visible&&show&&!document.hidden&&performance.now()-lastScroll>500
    // The pinned film is identical throughout its hold. Skip any remaining
    // hold before the smooth exit so the key starts moving into view at once.
    if(advance){
      const hold=run.getBoundingClientRect().bottom-stage.offsetHeight
      if(hold>0)scrollBy({top:hold,behavior:'instant'})
    }
    screen.classList.toggle('finished',advance)
    film.preload='none'
    film.poster=invitation
    film.load()
    paused=true
    controls()
    if(advance)key.scrollIntoView({block:'center',behavior:'smooth'})
  })
  film.addEventListener('error',()=>{
    if(!prepared)return
    if(film.getAttribute('src')!==compact){
      film.src=compact
      if(visible&&!paused&&!still.matches)start()
      return
    }
    film.poster=invitation
    play.hidden=sound.hidden=true
    reveal()
  })

  film.controls=false
  document.documentElement.classList.add('cinema')
  if('IntersectionObserver' in window){
    // Give the native player the whole story to buffer. Reuse the same
    // element, source and connection as the eye tap and eventual playback.
    const story=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return
      story.disconnect()
      prepare()
    })
    for(const id of ['sujet','stories','music','dream'])story.observe(document.getElementById(id))
    new IntersectionObserver(([entry])=>{
      near=entry.isIntersecting
      sync()
    },{rootMargin:'1800px 0px'}).observe(run)
  }
  still.addEventListener('change',adapt)
  document.addEventListener('visibilitychange',sync)
  addEventListener('scroll',schedule,{passive:true})
  addEventListener('resize',schedule)
  addEventListener('pageshow',sync)
  if('ResizeObserver' in window)new ResizeObserver(sync).observe(run)
  sync()
})()
