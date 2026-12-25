// One renderer for the moving camera, a paused frame and the two optional panoramas.
function createVenueView(frame, atlas) {
  const canvas = frame.querySelector('canvas'), photo = frame.querySelector('img')
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const videos = frame.querySelectorAll('video')
  let renderer, source, panorama, number = 0, request = 0
  let width, height, size, dirty = true
  const rest = {x:.5, y:.435, zoom:1, leanX:0, leanY:0}
  const camera = {...rest}, target = {...rest}
  const clamp = (n, low, high) => Math.max(low, Math.min(n, high))
  let right=false, crossing=null

  function init() {
    if (!atlas || location.protocol === 'file:' || !window.WebGL2RenderingContext) return
    const gl = canvas.getContext('webgl2', {alpha:false, antialias:false})
    if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < atlas.height) return
    const program = gl.createProgram()
    function compile(type, code) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, '#version 300 es\n' + code)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    compile(gl.VERTEX_SHADER, `
      uniform sampler2D disparity;
      uniform vec2 span, center, halfView, principal;
      uniform vec3 eye, path, shift;
      uniform mat3 basis;
      uniform float tick;
      uniform bool curved;
      out vec2 uv;

      // A 24 by 16 sheet of 108 by 192 inverse-depth maps, sampled at 20 Hz.
      float readMap(float tile) {
        vec2 cell = vec2(mod(tile,24.),floor(tile/24.));
        vec2 p = (uv * vec2(107.,191.) + .5) / vec2(108.,192.);
        float d = textureLod(disparity,(cell+p)/vec2(24.,16.),0.).r;
        return max(.022, d*d);
      }

      void main() {
        // 108 columns, one degenerate triangle at each end of the row.
        int i = clamp(gl_VertexID % 220 - 1, 0, 217);
        uv = vec2(float(i/2)/108.,float(gl_VertexID/220+i%2)/192.);
        vec3 p;
        if (curved) {
          vec2 offset = (uv-center)*span;
          float d = .10 + .35 * textureLod(disparity,uv,0.).r;
          p = vec3(sin(offset.x),offset.y,cos(offset.x))/d - shift;
        } else {
          float invZ = mix(readMap(floor(tick)), readMap(floor(tick)+1.), fract(tick));
          // Back-project the video into the measured room coordinate system.
          // The viewer follows a smoothed path, independent of the capture eye.
          vec3 ray = vec3((uv-principal)*span,1.);
          vec3 world = eye + transpose(basis) * ray / invZ;
          p = basis * (world-path) - shift;
          p.xy += (principal-center)*span*p.z;
        }
        // Pivot the viewer around the middle distance when looking sideways.
        p.xy += shift.xy*.24*p.z;
        gl_Position = vec4(p.xy * vec2(1.,-1.) / halfView, p.z-.32, p.z);
      }
    `)
    compile(gl.FRAGMENT_SHADER, `
      precision highp float;
      uniform sampler2D picture;
      in vec2 uv;
      out vec4 color;
      void main() { color = texture(picture, uv); }
    `)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.useProgram(program)
    gl.enable(gl.DEPTH_TEST)
    gl.clearColor(.027,.086,.07,1)
    const uniforms = Object.fromEntries(
      'picture disparity span center halfView principal eye path shift basis tick curved'.split(' ')
        .map(name => [name,gl.getUniformLocation(program,name)]))
    const tex = ['picture','disparity'].map((name,i) => {
      const t = gl.createTexture()
      gl.uniform1i(uniforms[name], i)
      gl.activeTexture(gl.TEXTURE0+i)
      gl.bindTexture(gl.TEXTURE_2D,t)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) {
        gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
      }
      return t
    })
    let lastMap
    function upload(i, image) {
      gl.activeTexture(gl.TEXTURE0+i)
      gl.bindTexture(gl.TEXTURE_2D,tex[i])
      const type = i ? gl.RED : gl.RGBA
      gl.texImage2D(gl.TEXTURE_2D,0,i ? gl.R8 : gl.RGBA,type,gl.UNSIGNED_BYTE,image)
    }
    return function render(rig, now) {
      const {sx,sy,hx,hy} = size
      const dpi = Math.min(devicePixelRatio,2,Math.sqrt(2350000/(width*height)))
      const w = Math.round(width*dpi), h = Math.round(height*dpi)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0,0,w,h)
      }
      const map = panorama ? panorama.depth : atlas
      if (lastMap !== map) {
        upload(1,map)
        if (gl.getError() !== gl.NO_ERROR) throw Error('Depth upload')
        lastMap = map
      }
      if (dirty) upload(0,source)
      dirty = false
      const u = uniforms
      const {x,y,zoom,leanX,leanY} = camera
      gl.uniform1i(u.curved, panorama ? 1 : 0)
      gl.uniform1f(u.tick,number/3)
      gl.uniform3fv(u.eye,rig.slice(0,3))
      gl.uniform3fv(u.path,rig.slice(3,6))
      gl.uniformMatrix3fv(u.basis,false,[rig[6],rig[9],rig[12],rig[7],rig[10],rig[13],rig[8],rig[11],rig[14]])
      gl.uniform2f(u.principal,rig[15],rig[16])
      gl.uniform2f(u.span,sx,sy)
      gl.uniform2f(u.halfView,hx,hy)
      const reach = panorama ? 1 : .35+.65*rig[18]
      gl.uniform3f(u.shift,reach*(clamp((x-.5)*.8,-.086,.086)+leanX*.035),
        reach*(clamp((y-.45)*.34,-.05,.05)+leanY*.022),reach*.57*(1-1/zoom))
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      // Dissolve between the two clean views with the same texture and
      // depth map. A normal drag never pays for a second pass.
      if (crossing) {
        const t=clamp((now-crossing.start)/180,0,1)
        if (t===1 || still.matches) crossing=null
        else {
          gl.uniform2f(u.center,limitX(crossing.x,size.mx,!right),y)
          gl.drawArrays(gl.TRIANGLE_STRIP,0,220*192)
          gl.clear(gl.DEPTH_BUFFER_BIT)
          gl.enable(gl.BLEND)
          gl.blendColor(0,0,0,t*t*(3-2*t))
          gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA)
          schedule()
        }
      }
      gl.uniform2f(u.center,x,y)
      gl.drawArrays(gl.TRIANGLE_STRIP,0,220*192)
      if (crossing) gl.disable(gl.BLEND)
    }
  }

  function limitX(x, margin, side) {
    const gap=panorama?.gap
    return !gap ? clamp(x,margin,1-margin) : side
      ? clamp(x,gap[1]+margin,1-margin)
      : clamp(x,margin,gap[0]-margin)
  }
  function bounds(state, focal) {
    const aspect = width/height
    const sx = panorama ? source.width/1420 : 1/focal
    const sy = panorama ? source.height/1420 : sx*16/9
    const curved = panorama && renderer
    const top=panorama?.top || .029
    // Both sides of the hall must fit at the same focal length. Keep
    // enough margin for parallax, even at the extremes of the drag.
    const span=panorama?.gap ? panorama.gap[0]/2-.046 : curved ? .35 : .445
    const maxX = curved ? Math.tan(sx*span) : sx*span
    const hx = Math.min(maxX,sy*(.484-top)*aspect)/state.zoom
    const hy = hx/aspect
    const mx = (curved ? Math.atan(hx) : hx)/sx+.036
    state.x = limitX(state.x,mx,right)
    state.y = clamp(state.y,hy/sy+top,1-hy/sy-.029)
    return {sx,sy,hx,hy,mx}
  }
  function flat() {
    const {sx,sy,hx,hy} = size
    const w=width*sx/(2*hx), h=height*sy/(2*hy)
    if (source instanceof Image) photo.src = source.src
    const visible = source instanceof Image ? photo : source
    for (const v of videos) v.classList.toggle('visible',v===visible)
    photo.hidden = visible !== photo
    visible.style.width = w+'px'
    visible.style.height = h+'px'
    visible.style.transform = 'translate('+(width/2-camera.x*w)+'px,'+(height/2-camera.y*h)+'px)'
  }
  let lastTime = 0
  function draw(now) {
    request = 0
    if (!source || !width || !height) return
    const key = Math.floor(number/6), mix = number/6-key
    const a=route.rig[key], b=route.rig[key+1] || a
    const rig = a.map((v,i) => v+(b[i]-v)*mix)
    bounds(target,rig[17])
    const gain = still.matches ? 1 : 1-Math.exp(-clamp(now-lastTime,4,36)/65)
    lastTime = now
    for (const k in camera) {
      const gap = target[k]-camera[k]
      if (Math.abs(gap)<.00015) camera[k]=target[k]
      else {
        camera[k]+=gap*gain
        schedule()
      }
    }
    size=bounds(camera,rig[17])
    if (renderer) {
      try { renderer(rig,now) }
      catch { renderer = null }
    }
    canvas.hidden = !renderer
    if (!renderer) flat()
  }
  function schedule() {
    if (!request) request=requestAnimationFrame(draw)
  }
  function resize() {
    width=frame.clientWidth
    height=frame.clientHeight
    // Keep the landscape view above the tabletops after rotating a phone.
    if (panorama?.gap && target.zoom===1) target.y=.34
    schedule()
  }
  function present(image, frameNumber, wide = null) {
    if (panorama !== wide) {
      panorama=wide
      crossing=null
      right=false
      // Use the walk's side fades in landscape for the narrower hall views.
      frame.classList.toggle('wide',!!wide && !wide.gap)
      resize()
      reset(true)
    }
    source=image
    number=frameNumber
    dirty=true
    schedule()
  }
  function reset(instant=false) {
    if (right) {
      if (!instant && renderer) crossing={x:camera.x,start:performance.now()}
      right=false
    }
    Object.assign(target,rest,panorama ? {x:panorama.x,y:panorama.gap ? .34 : .48} : {})
    if (instant) Object.assign(camera,target)
    schedule()
  }
  function pan(dx,dy) {
    if (!size) return
    target.x-=dx*2*size.hx/(width*size.sx)
    target.y-=dy*2*size.hy/(height*size.sy)
    if (panorama?.gap && dx) {
      const [leftEdge,rightEdge]=panorama.gap
      const leftLimit=leftEdge-size.mx, rightLimit=rightEdge+size.mx
      if (right ? target.x<rightLimit && dx>0 : target.x>leftLimit && dx<0) {
        if (renderer) crossing={x:camera.x,start:performance.now()}
        right=!right
        target.x+=right ? rightLimit-leftLimit : leftLimit-rightLimit
        camera.x=right ? rightLimit : leftLimit
      }
    }
    schedule()
  }
  function magnify(ratio) {
    target.zoom = clamp(target.zoom*ratio,1,2.4)
    schedule()
  }
  function lean(dx,dy) {
    if (still.matches || !renderer) return
    target.leanX=dx
    target.leanY=dy
    schedule()
  }
  function start() {
    renderer=init()
    dirty=true
    resize()
    if (renderer) {
      photo.hidden=true
      for (const v of videos) v.classList.remove('visible')
    }
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    renderer=null
    schedule()
  })
  canvas.addEventListener('webglcontextrestored',start)
  new ResizeObserver(resize).observe(frame)
  start()
  return {present,reset,pan,magnify,lean,get zoom(){return target.zoom}}
}
