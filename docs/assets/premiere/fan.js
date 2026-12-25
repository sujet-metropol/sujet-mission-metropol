// The intro's hardware path. All positions are in the same CSS pixels as
// paint.js, measured from the centre of the printed eye.
function createFanRenderer(canvas){
  const gl=canvas.getContext('webgl2',{
    alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,
    preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true
  })
  if(!gl)return null

  const header=`#version 300 es
precision highp float;
uniform vec3 view; // CSS width, height and pixel ratio
uniform float zoom;
`
  const vertex=header+`
vec4 position(vec2 p){
  vec2 resolution=floor(view.xy*view.z+.5);
  vec2 n=(2.*zoom*p+view.xy)*view.z/resolution-1.;
  return vec4(n.x,-n.y,0.,1.);
}
`
  function program(vs,fs){
    const p=gl.createProgram()
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex+vs],[gl.FRAGMENT_SHADER,header+fs]]){
      const shader=gl.createShader(kind)
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      gl.attachShader(p,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)+gl.getAttachedShaders(p).map(s=>gl.getShaderInfoLog(s)).join(' '))
    const loc={}
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const {name}=gl.getActiveUniform(p,i)
      loc[name]=gl.getUniformLocation(p,name)
    }
    return {p,loc}
  }

  // One strip per sprite. Two basis vectors describe a feather's roll,
  // length and handedness without changing or resampling its source image.
  const sprites=program(`
    layout(location=0) in vec2 origin;
    layout(location=1) in vec4 basis;
    layout(location=2) in vec4 params;
    layout(location=3) in vec4 tint;
    out vec2 uv;
    flat out vec4 meta;
    flat out vec4 color;
    void main(){
      uv=vec2(gl_VertexID&1,gl_VertexID>>1);
      gl_Position=position(origin+basis.xy*uv.x+basis.zw*uv.y);
      meta=params;
      color=tint;
    }`,`
    in vec2 uv;
    flat in vec4 meta;
    flat in vec4 color;
    uniform sampler2D feather, star, crest, eye;
    out vec4 pixel;
    vec4 ink(float r,float g,float b,float a){
      return vec4(r,g,b,a)/255.;
    }
    void main(){
      int kind=int(meta.x);
      float strength=meta.y;
      if(kind==0){pixel=texture(feather,uv);return;}
      if(kind==1){
        // A premultiplied colour with zero alpha adds light to the print.
        pixel=vec4(texture(star,uv).rgb*strength,0.);
        return;
      }
      if(kind==2){pixel=texture(crest,uv);return;}
      if(kind==3){pixel=texture(eye,uv);return;}
      if(kind==4){pixel=vec4(color.rgb,1.)*strength;return;}
      float t=length(uv*2.-1.);
      if(kind==5){
        float px=(t*meta.z-meta.w)*view.z*zoom;
        float coverage=clamp(.5-px,0.,1.);
        pixel=vec4(color.rgb,1.)*(coverage*strength);
        return;
      }
      if(kind==6){
        float px=abs(t*meta.z-meta.w)*view.z*zoom;
        float halfLine=color.a*view.z*zoom*.5;
        float coverage=clamp(.5+halfLine-px,0.,1.)-clamp(.5-halfLine-px,0.,1.);
        pixel=vec4(color.rgb,1.)*(coverage*strength);
        return;
      }
      if(kind==7){
        vec3 a=vec3(255,221,228)/255.,b=vec3(250,133,139)/255.,c=vec3(41,3,16)/255.;
        vec3 rgb=t<.53?mix(a,b,t/.53):mix(b,c,clamp((t-.53)/.47,0.,1.));
        pixel=vec4(mix(vec3(1),rgb,strength),1.);
        return;
      }
      vec4 gradient;
      if(kind==8){
        gradient=mix(ink(64.,21.,15.,154.),ink(21.,2.,3.,0.),min(1.,t));
      }else{
        vec4 a=ink(20.,0.,7.,248.), b=ink(28.,0.,5.,234.);
        vec4 c=ink(55.,3.,7.,141.), e=ink(28.,0.,7.,0.);
        gradient=t<.56?mix(a,b,t/.56):t<.79?mix(b,c,(t-.56)/.23):mix(c,e,min(1.,(t-.79)/.21));
      }
      pixel=vec4(gradient.rgb,1.)*(gradient.a*strength);
    }`)

  // Triangle strips follow the original curved liner and blink. The ink
  // inside the liner samples the same registration as the full eye.
  const shapes=program(`
    layout(location=0) in vec2 point;
    uniform float printSize;
    out vec2 uv;
    void main(){
      gl_Position=position(point);
      uv=point/printSize+vec2(615.,635.)/1254.;
    }`,`
    in vec2 uv;
    uniform sampler2D eye;
    uniform float stain;
    out vec4 pixel;
    void main(){
      pixel=stain<0.?vec4(8.,5.,7.,255.)/255.:
        mix(texture(eye,uv),vec4(55.,0.,8.,255.)/255.,stain);
    }`)

  // Each shaft is a curved strip. Its 104 fibres are independent cubic
  // strokes with a one-pixel coverage edge even when a quill is edge-on.
  const strokes=program(`
    uniform vec4 axes;
    uniform vec4 quill;
    uniform vec4 motion;
    uniform float randoms[84];
    out vec4 inkColor;
    out float across;
    out float halfLine;
    vec3 dye(int i){
      if(i==0)return vec3(19,7,9);
      if(i==1)return vec3(68,7,11);
      if(i==2)return vec3(119,6,11);
      if(i==3)return vec3(174,12,16);
      if(i==4)return vec3(227,36,24);
      return vec3(255,118,64);
    }
    void main(){
      float len=quill.x,bend=quill.y,life=quill.z,bloom=quill.w;
      float phase=motion.x,scale=motion.y;
      float side=float(gl_VertexID%2)*2.-1.;
      float t=float(gl_VertexID/2)/10.,s=1.-t;
      int instance=gl_InstanceID;
      vec2 p;
      float alpha=1.;
      int color;
      if(instance==0){
        float root=mix(6.6,2.4,bloom)*scale;
        float width=root*s*(s+.8*t);
        p=vec2(2.*bend*s*t,-len*t*(1.08-.08*t));
        halfLine=width*view.z*zoom;
        p.x+=side*(width+.5/(view.z*zoom));
        color=int(life*1.98);
      }else{
        int lane=(instance-1)/26;
        int k=((instance-1)%26)/2*4+lane;
        float fk=float(k),q=.14+.84*fk/52.;
        float amount=smoothstep(.34-.33*q,.76-.34*q,life);
        float margin=pow(sin(3.14159265*pow(q,1.48)),.61);
        float v=len*.098*margin*amount*(.95+.12*sin(phase*5.+fk*.19));
        v*=float(1-instance%2*2)*randoms[k+int(motion.w)];
        float lift=len*(.217+.04*cos(fk*8.))*amount*(1.-.63*q);
        vec2 a=vec2(v*.57,-lift*.7),b=vec2(v*.77,-lift*.96),c=vec2(v,-lift);
        p=vec2(2.*bend*(1.-q)*q,-len*q*(1.08-.08*q));
        p+=3.*s*t*(s*a+t*b)+t*t*t*c;
        vec2 tangent=s*s*a+2.*s*t*(b-a)+t*t*(c-b);
        vec2 normal=vec2(-tangent.y,tangent.x)/max(.0001,length(tangent));
        halfLine=scale*(lane<2?.69:.38)*view.z*zoom;
        p+=normal*side*(halfLine+.5)/(view.z*zoom);
        alpha=amount<.002?0.:motion.z;
        color=lane+int(round(life*2.));
      }
      across=side*(halfLine+.5);
      inkColor=vec4((dye(color))/255.,1.)*alpha;
      gl_Position=position(axes.xy+mat2(axes.z,axes.w,-axes.w,axes.z)*p);
    }`,`
    in vec4 inkColor;
    in float across;
    in float halfLine;
    out vec4 pixel;
    void main(){
      float t=abs(across);
      pixel=inkColor*(clamp(.5+halfLine-t,0.,1.)-clamp(.5-halfLine-t,0.,1.));
    }`)

  // Empty the pupil as the underlying print takes over.
  const poster=program(`
    out vec2 point;
    void main(){
      gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.,0.,1.);
      point=(gl_Position.xy*vec2(1.,-1.)+1.)*.5*floor(view.xy*view.z+.5)/view.z;
    }`,`
    in vec2 point;
    uniform sampler2D shot;
    uniform vec4 rect;
    uniform vec2 cut;
    out vec4 pixel;
    void main(){
      if(distance(point,view.xy*.5)>cut.x)discard;
      vec2 uv=(point-rect.xy)/rect.zw;
      if(min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.){pixel=vec4(0.);return;}
      // The expanding pupil can pass the print's lower and left edges.
      float edge=smoothstep(0.,.39,uv.x)*(1.-smoothstep(.59,.98,uv.y));
      pixel=texture(shot,uv)*(edge*cut.y);
    }`)

  const data=new Float32Array(512*14)
  const points=new Float32Array(2048)
  const quadBuffer=gl.createBuffer(),pathBuffer=gl.createBuffer()
  const quads=gl.createVertexArray(),paths=gl.createVertexArray()
  gl.bindVertexArray(quads)
  gl.bindBuffer(gl.ARRAY_BUFFER,quadBuffer)
  gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW)
  let offset=0
  for(const [index,n] of [2,4,4,4].entries()){
    gl.enableVertexAttribArray(index)
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,56,offset)
    gl.vertexAttribDivisor(index,1)
    offset+=n*4
  }
  gl.bindVertexArray(paths)
  gl.bindBuffer(gl.ARRAY_BUFFER,pathBuffer)
  gl.bufferData(gl.ARRAY_BUFFER,points.byteLength,gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)
  gl.bindVertexArray(null)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
  const textures=[]
  function upload(i,source){
    if(!source||textures[i])return
    const tex=gl.createTexture()
    textures[i]=tex
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
  }
  for(const {p,loc} of [sprites,shapes,poster]){
    gl.useProgram(p)
    for(const [i,name] of ['feather','star','crest','eye','shot'].entries()){
      if(loc[name])gl.uniform1i(loc[name],i)
    }
  }

  let w,h,d,zoom=1,count=0
  function use(shader){
    gl.useProgram(shader.p)
    gl.uniform3f(shader.loc.view,w,h,d)
    if(shader.loc.zoom)gl.uniform1f(shader.loc.zoom,zoom)
    return shader.loc
  }
  function begin(width,height,ratio,feather,star,images,opaque){
    if(gl.isContextLost())throw Error('Intro graphics context lost')
    w=width;h=height;d=ratio;zoom=1
    gl.viewport(0,0,canvas.width,canvas.height)
    upload(0,feather)
    upload(1,star)
    upload(2,images.logo)
    upload(3,images.eye)
    upload(4,images.shot)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    // The closed fan's first layer is a solid, screen-sized sheet.
    // Clear to its exact colour instead of blending another full quad.
    if(opaque)gl.clearColor(22/255,6/255,8/255,1)
    else gl.clearColor(0,0,0,0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  function batch(){
    if(!count)return
    use(sprites)
    gl.bindVertexArray(quads)
    gl.bindBuffer(gl.ARRAY_BUFFER,quadBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count*14)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count)
    count=0
  }
  function rect(kind,x,y,width,height,a=1,angle=0,r=0,b=0,rgb=0,line){
    if(count===512)batch()
    let k=count++*14
    const c=cos(angle),s=sin(angle)
    data[k++]=x;data[k++]=y
    data[k++]=width*c;data[k++]=width*s
    data[k++]=-height*s;data[k++]=height*c
    data[k++]=kind;data[k++]=a;data[k++]=r;data[k++]=b
    data[k++]=(rgb>>16)/255
    data[k++]=((rgb>>8)&255)/255
    data[k++]=(rgb&255)/255
    data[k++]=line||0
  }
  function transform(z){
    batch()
    zoom=z
  }
  function circle(x,y,r,ink,line=0,alpha=1){
    const R=r+line/2+1/d
    const rgb=parseInt(ink.slice(1),16)
    rect(line?6:5,x-R,y-R,2*R,2*R,alpha,0,R,r,rgb,line||undefined)
  }
  function spark(x,y,r,a,angle){
    const c=cos(angle),s=sin(angle)
    rect(1,x-r*(c-s),y-r*(c+s),2*r,2*r,a,angle)
  }
  function shade(kind,r,strength){
    if(kind===7){
      batch()
      gl.blendFunc(gl.ZERO,gl.SRC_COLOR)
    }
    rect(kind,-r,-r,r*2,r*2,strength)
    if(kind===7){
      batch()
      gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
    }
  }
  function feather(x,y,angle,width,length){
    const c=cos(angle),s=sin(angle)
    rect(0,x-.45*width*c+length*s,y-.45*width*s-length*c,width,length,1,angle)
  }
  function shaft(x,y,angle,length,width,alpha){
    const c=cos(angle),s=sin(angle)
    rect(4,x+.85*length*s-width*.5*c,y-.85*length*c-width*.5*s,width,.8*length,alpha,angle,0,0,0xffae52)
  }
  const scatter=new Float32Array(52+32)
  for(let i=0;i<scatter.length;i++)scatter[i]=.81+.24*seed(i)
  // All 32 lashes use overlapping windows of the same 52 fibre offsets.
  gl.useProgram(strokes.p)
  gl.uniform1fv(strokes.loc['randoms[0]'],scatter)
  function quill(x,y,angle,len,bend,life,bloom,phase,id,scale){
    // Reject only whole strokes beyond the crop. Pad the shaft for its
    // bend, the longest fibre and a pixel of antialiasing at this zoom.
    const c=cos(angle),s=sin(angle)
    const pad=.5*Math.abs(bend)+Math.max(6.6*scale,.112*len+.69*scale)+1/(d*zoom)
    const rx=w/(2*zoom)+pad,ry=h/(2*zoom)+pad
    const tipX=x+1.1*len*s,tipY=y-1.1*len*c
    if((x>rx&&tipX>rx)||(x<-rx&&tipX<-rx)||(y>ry&&tipY>ry)||(y<-ry&&tipY<-ry))return
    batch()
    const loc=use(strokes)
    gl.bindVertexArray(null)
    gl.uniform4f(loc.axes,x,y,c,s)
    gl.uniform4f(loc.quill,len,bend,life,bloom)
    gl.uniform4f(loc.motion,phase,scale,.81*sin(life*1.57)*(1-ramp(.62,1,bloom)),id)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,22,life<=.02?1:105)
  }
  function path(n,size,stain,mode){
    batch()
    const loc=use(shapes)
    gl.bindVertexArray(paths)
    gl.bindBuffer(gl.ARRAY_BUFFER,pathBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,points,0,n)
    gl.uniform1f(loc.printSize,size)
    gl.uniform1f(loc.stain,stain)
    gl.drawArrays(mode,0,n/2)
  }
  function liner(shape,size,stain){
    let n=0
    for(let i=0;i<shape.length;i++){
      const [x,y]=shape[i], [u,v]=shape[(i+1)%shape.length]
      const [l,b]=shape[(i+shape.length-1)%shape.length]
      for(let j=0;j<6;j++){
        const t=j/6,s=1-t
        points[n++]=.5*s*s*(x+l)+2*s*t*x+.5*t*t*(x+u)
        points[n++]=.5*s*s*(y+b)+2*s*t*y+.5*t*t*(y+v)
      }
    }
    path(n,size,stain,gl.TRIANGLE_FAN)
  }
  function eyelids(openness){
    for(const sign of [-1,1]){
      const top=sign<0
      let n=0
      for(let i=0;i<=96;i++){
        const t=i/96,s=1-t
        const x=.85*w*(-s*s*s+3*s*t*((top?-.52:-.56)*s+.36*t)+t*t*t)
        const y=sign*.85*h*openness*3*s*t*((top?1.52:1.46)*s+(top?1.21:1.33)*t)
        points[n++]=x;points[n++]=y
        points[n++]=x;points[n++]=sign*h
      }
      path(n,1,-1,gl.TRIANGLE_STRIP)
    }
  }
  function picture(radius,x,y,width,height,ink){
    batch()
    const loc=use(poster)
    gl.bindVertexArray(null)
    gl.uniform4f(loc.rect,x,y,width,height)
    gl.uniform2f(loc.cut,radius,ink)
    gl.disable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    gl.enable(gl.BLEND)
  }
  function finish(){
    batch()
    gl.flush()
  }
  function release(){
    for(const texture of textures)if(texture)gl.deleteTexture(texture)
    textures.length=0
    canvas.width=canvas.height=0
  }
  return {begin,transform,circle,rect,spark,shade,feather,shaft,quill,liner,eyelids,picture,finish,release}
}
