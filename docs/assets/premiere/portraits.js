// One drawing surface for the entire deck. The worker passes completed frames
// to the same visible canvases used by the 2D renderer.
function createPortraitGPU(){
  const frame=new OffscreenCanvas(2,3)
  const gl=frame.getContext('webgl2',{
    alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,
    preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true
  })
  if(!gl)return null

  // All effects use the same 720 × 1080 card coordinates as the choreography.
  const program=gl.createProgram()
  function shader(type,source){
    const s=gl.createShader(type)
    gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source)
    gl.compileShader(s)
    gl.attachShader(program,s)
    gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER,`
    uniform vec2 origin;
    uniform vec4 axes;
    out vec2 uv;
    out vec2 point;
    void main(){
      uv=vec2(gl_VertexID%2,gl_VertexID/2);
      point=origin+mat2(axes.xy,axes.zw)*uv;
      gl_Position=vec4((point/vec2(360.,540.)-1.)*vec2(1.,-1.),0.,1.);
    }`)
  shader(gl.FRAGMENT_SHADER,`
    uniform sampler2D printLayer;
    uniform vec4 ink;
    uniform vec4 crop;
    uniform int effect;
    in vec2 uv;
    in vec2 point;
    out vec4 pixel;
    void main(){
      float a=ink.a;
      if(crop.z>0.){
        // A sloping contact sheet for Liona, a travelling slit for Lilia.
        float x=point.x-crop.x;
        float y=point.y-crop.y-x*crop.w;
        float edge=min(x,min(y,crop.z-y));
        a*=clamp(.5+edge/fwidth(point.y),0.,1.);
      }
      if(effect==0){pixel=texture(printLayer,uv)*a;return;}
      if(effect==1){
        float r=length(uv*2.-1.);
        a*=clamp((1.-r)/.97,0.,1.);
      }
      if(effect==2){
        // Two quadratic arcs form each arm of the lens flare.
        float x=uv.x*2.-1.,y=uv.y*6.-3.;
        float taper=1.-x*x;
        a*=clamp(.5+min(y+taper,1.5*taper-y)/fwidth(y),0.,1.);
      }
      pixel=vec4(ink.rgb*a,a);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniform=name=>gl.getUniformLocation(program,name)
  const origin=uniform('origin'),axes=uniform('axes'),ink=uniform('ink')
  const cropRegion=uniform('crop'),effect=uniform('effect')
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)

  // A turn shows at most two acts. Evict old textures as the deck advances.
  const cache=new Map()
  let textures
  function begin(id){
    if(gl.isContextLost())throw Error('Portrait graphics context lost')
    textures=cache.get(id)||new Map()
    cache.delete(id)
    cache.set(id,textures)
    if(cache.size>2){
      const oldest=cache.keys().next().value
      for(const tex of cache.get(oldest).values())gl.deleteTexture(tex)
      cache.delete(oldest)
    }
    gl.viewport(0,0,frame.width,frame.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  function bind(source){
    let texture=textures.get(source)
    if(texture){gl.bindTexture(gl.TEXTURE_2D,texture);return}
    texture=gl.createTexture()
    textures.set(source,texture)
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
  }
  // Place a scaled rectangle around a pivot, then rotate it as one piece.
  function quad(kind,x,y,w,h,dx,dy,angle,alpha,rgb=0){
    const c=cos(angle),s=sin(angle)
    gl.uniform2f(origin,x-dx*c+dy*s,y-dx*s-dy*c)
    gl.uniform4f(axes,w*c,w*s,-h*s,h*c)
    gl.uniform4f(ink,(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255,clamp(alpha))
    gl.uniform1i(effect,kind)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
  }
  function draw(source,x,y,w,h,dx,dy,angle,alpha){
    bind(source)
    quad(0,x,y,w,h,dx,dy,angle,alpha)
  }
  function lamp(x,y,w,h,color,amount,angle){
    gl.blendFunc(gl.ONE,gl.ONE)
    quad(1,x,y,w*2,h*2,w,h,angle,amount,parseInt(color.slice(1),16))
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  }
  function flash(x,y,r,level,angle){
    for(let i=0;i<2;i++){
      const n=r*(i?.7:1.55)
      quad(2,x,y,n*2,6,n,3,angle+i*pi/2,level,0xfffee6)
    }
  }
  function crop(x=0,y=0,height=0,slope=0){
    gl.uniform4f(cropRegion,x,y,height,slope)
    if(slope)quad(3,410,y-53,316,262,0,0,0,1,0x071824)
  }
  return {frame,begin,draw,lamp,flash,crop}
}
