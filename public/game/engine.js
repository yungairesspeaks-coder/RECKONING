// RECKONING web engine: WebGL2 HDR renderer with an internal render target,
// bloom, and a contrast-adaptive sharpening upscale pass to the output resolution.

export const INSTANCE_FLOATS = 12;
export const MAX_LIGHTS = 24;

export const PRESETS = {
  native1080: { label: "1080p native (2.1 MP)", out: [1920, 1080], internal: [1920, 1080] },
  native4k: { label: "4K native (8.3 MP)", out: [3840, 2160], internal: [3840, 2160] },
  up8k: { label: "8K output, 4K → 8K upscale (33.2 MP)", out: [7680, 4320], internal: [3840, 2160] },
  native8k: { label: "8K native (33.2 MP, very heavy)", out: [7680, 4320], internal: [7680, 4320] },
  stream: { label: "Cloud stream 16:9 (fit screen, 2× upscale)", out: null, internal: null, fit: "16:9", scale: 0.5 },
  window: { label: "Fit window (device pixels)", out: null, internal: null }
};

const COMMON = `
precision highp float;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uTime;
uniform vec4 uLightPos[${MAX_LIGHTS}];
uniform vec4 uLightColor[${MAX_LIGHTS}];
uniform int uLightCount;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec3 shade(vec3 albedo, vec3 n, vec3 wp, float rough){
  vec3 v=normalize(uCamPos-wp);
  vec3 col=albedo*mix(uGroundColor,uSkyColor,n.y*.5+.5);
  col+=albedo*uSunColor*max(dot(n,uSunDir),0.);
  float sp=mix(96.,8.,rough);
  for(int i=0;i<${MAX_LIGHTS};i++){
    if(i>=uLightCount) break;
    vec3 L=uLightPos[i].xyz-wp; float d=length(L); float r=uLightPos[i].w;
    if(d>r) continue;
    L/=d; float att=1.-d/r; att*=att;
    float diff=max(dot(n,L),0.);
    vec3 h=normalize(L+v);
    float spec=pow(max(dot(n,h),0.),sp)*(1.-rough)*2.;
    col+=(albedo*diff+spec)*uLightColor[i].rgb*uLightColor[i].a*att;
  }
  return col;
}
vec3 applyFog(vec3 col, vec3 wp){ float d=length(uCamPos-wp); return mix(col,uFogColor,clamp(1.-exp(-d*uFogDensity),0.,1.)); }
`;

const BOX_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 iPosYaw; layout(location=3) in vec4 iScale; layout(location=4) in vec4 iColor;
uniform mat4 uViewProj;
out vec3 vWorld; out vec3 vNrm; out vec4 vColor; out vec3 vLocal; out float vPat;
void main(){
  float c=cos(iPosYaw.w), s=sin(iPosYaw.w);
  vec3 p=aPos*iScale.xyz;
  vec3 r=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  vNrm=vec3(c*aNrm.x+s*aNrm.z,aNrm.y,-s*aNrm.x+c*aNrm.z);
  vWorld=r+iPosYaw.xyz; vColor=iColor; vLocal=p; vPat=iScale.w;
  gl_Position=uViewProj*vec4(vWorld,1.);
}`;

const BOX_FS = `#version 300 es
${COMMON}
in vec3 vWorld; in vec3 vNrm; in vec4 vColor; in vec3 vLocal; in float vPat;
out vec4 o;
void main(){
  vec3 n=normalize(vNrm);
  float emis=vColor.a;
  vec3 alb=vColor.rgb*(1.-min(emis,1.));
  vec3 e=vColor.rgb*emis;
  float pat=floor(vPat+.001); float seed=fract(vPat);
  float rough=.6;
  if(pat==1.){
    if(abs(n.y)<.5){
      vec2 uv=vec2(abs(n.x)>.5?vLocal.z:vLocal.x,vLocal.y);
      vec2 g=uv/vec2(2.4,3.2); vec2 cell=floor(g); vec2 f=fract(g);
      float win=step(.18,f.x)*step(f.x,.82)*step(.28,f.y)*step(f.y,.78)*step(1.5,vLocal.y);
      float h=hash12(cell+seed*97.+n.xz*13.);
      vec3 wc=h<.3?vec3(.25,.85,1.):h<.5?vec3(1.,.3,.75):vec3(1.,.72,.38);
      float lit=step(.58,hash12(cell*1.7+seed*31.+n.xz*7.));
      float flick=.85+.15*sin(uTime*3.+h*40.);
      e+=win*lit*wc*1.8*flick;
      alb=mix(alb,vec3(.02,.025,.03),win);
      rough=mix(rough,.1,win);
    }
  } else if(pat==2.){
    float st=step(.5,fract((vLocal.x+vLocal.z+vLocal.y)*.35));
    alb=mix(vec3(.02),alb,st); e*=st;
  } else if(pat==3.){
    e*=.6+.4*sin(uTime*6.+vWorld.y*.4);
  }
  vec3 col=shade(alb,n,vWorld,rough)+e;
  o=vec4(applyFog(col,vWorld),1.);
}`;

const GROUND_VS = `#version 300 es
layout(location=0) in vec2 aPos;
uniform mat4 uViewProj;
out vec3 vWorld;
void main(){ vWorld=vec3(aPos.x,0.,aPos.y); gl_Position=uViewProj*vec4(vWorld,1.); }`;

const GROUND_FS = `#version 300 es
${COMMON}
uniform vec4 uCity;
in vec3 vWorld; out vec4 o;
void main(){
  vec2 p=vWorld.xz; float cell=uCity.x, road=uCity.y, W=uCity.z;
  vec2 c=mod(p,cell);
  bool inside=p.x>=0.&&p.y>=0.&&p.x<=W&&p.y<=W;
  bool rx=c.x<road, rz=c.y<road;
  float n=hash12(floor(p*3.));
  vec3 alb; float rough; vec3 e=vec3(0.);
  if(rx||rz){
    alb=vec3(.03,.032,.04)*(.75+.5*n); rough=.18+.25*hash12(floor(p*.5));
    float hc=road*.5;
    if(rx&&!rz){
      if(abs(c.x-hc)<.18&&fract(p.y/7.)<.5){alb=vec3(.8,.6,.15);rough=.6;}
      if(abs(c.x-.7)<.1||abs(c.x-(road-.7))<.1){alb=vec3(.5);rough=.6;}
    }
    if(rz&&!rx){
      if(abs(c.y-hc)<.18&&fract(p.x/7.)<.5){alb=vec3(.8,.6,.15);rough=.6;}
      if(abs(c.y-.7)<.1||abs(c.y-(road-.7))<.1){alb=vec3(.5);rough=.6;}
    }
    if(rx&&rz){
      vec2 q=c; float cw=step(.5,fract((q.x+q.y)*.0))*0.;
      if((q.y<2.2||q.y>road-2.2)&&fract(q.x*.5)<.5&&q.x>1.&&q.x<road-1.){alb=vec3(.55);rough=.6;}
    }
  } else {
    alb=vec3(.085,.085,.1)*(.85+.3*n); rough=.75;
    vec2 t=fract(p/2.5); if(min(t.x,t.y)<.04) alb*=.55;
    vec2 b=c-road; float edge=min(min(b.x,b.y),min(cell-road-b.x,cell-road-b.y));
    if(edge<.35){alb=vec3(.15,.15,.17);}
    if(edge>.35&&edge<.6){e=vec3(1.,.15,.35)*.5;}
  }
  if(!inside){alb=vec3(.015,.012,.02);rough=.9;e=vec3(0.);}
  vec3 col=shade(alb,vec3(0.,1.,0.),vWorld,rough)+e;
  o=vec4(applyFog(col,vWorld),1.);
}`;

const FS_VS = `#version 300 es
out vec2 vUv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

const BRIGHT_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThreshold;
in vec2 vUv; out vec4 o;
void main(){
  vec3 c=texture(uTex,vUv+uTexel*vec2(-1.,-1.)).rgb+texture(uTex,vUv+uTexel*vec2(1.,-1.)).rgb
        +texture(uTex,vUv+uTexel*vec2(-1.,1.)).rgb+texture(uTex,vUv+uTexel*vec2(1.,1.)).rgb;
  c*=.25;
  float l=max(c.r,max(c.g,c.b));
  c*=max(l-uThreshold,0.)/max(l,1e-4);
  o=vec4(min(c,vec3(32.)),1.);
}`;

const BLUR_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uDir;
in vec2 vUv; out vec4 o;
void main(){
  vec3 c=texture(uTex,vUv).rgb*.2270270270;
  c+=texture(uTex,vUv+uDir*1.3846153846).rgb*.3162162162;
  c+=texture(uTex,vUv-uDir*1.3846153846).rgb*.3162162162;
  c+=texture(uTex,vUv+uDir*3.2307692308).rgb*.0702702703;
  c+=texture(uTex,vUv-uDir*3.2307692308).rgb*.0702702703;
  o=vec4(c,1.);
}`;

const FINAL_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene; uniform sampler2D uBloom;
uniform vec2 uInTexel; uniform vec2 uOutRes; uniform float uSharp; uniform float uBloomStr;
uniform float uExposure; uniform float uTime; uniform vec4 uFlash;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 tap(vec2 uv, vec3 bloom){ return aces((texture(uScene,uv).rgb+bloom)*uExposure); }
void main(){
  vec2 uv=gl_FragCoord.xy/uOutRes;
  vec3 bl=texture(uBloom,uv).rgb*uBloomStr;
  vec3 e=tap(uv,bl);
  vec3 a=tap(uv+vec2(0.,uInTexel.y),bl), b=tap(uv-vec2(uInTexel.x,0.),bl);
  vec3 c=tap(uv+vec2(uInTexel.x,0.),bl), d=tap(uv-vec2(0.,uInTexel.y),bl);
  vec3 mn=min(e,min(min(a,b),min(c,d))), mx=max(e,max(max(a,b),max(c,d)));
  vec3 amp=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-4),0.,1.));
  vec3 w=-amp/mix(8.,5.,uSharp);
  vec3 col=uSharp>0.?clamp(((a+b+c+d)*w+e)/(1.+4.*w),0.,1.):e;
  vec2 q=uv-.5; col*=1.-dot(q,q)*.55;
  col=mix(col,uFlash.rgb,uFlash.a*smoothstep(.15,.75,length(q)));
  col=pow(col,vec3(1./2.2));
  col+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
  o=vec4(col,1.);
}`;

function compile(gl, vsSrc, fsSrc) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || "shader compile failed");
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "program link failed");
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, "");
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

export function lookAt(e, t, up = [0, 1, 0]) {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
  let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}

export function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

function cubeGeometry() {
  const faces = [
    [[1, 0, 0], [[.5, 0, -.5], [.5, 1, -.5], [.5, 1, .5], [.5, 0, .5]]],
    [[-1, 0, 0], [[-.5, 0, .5], [-.5, 1, .5], [-.5, 1, -.5], [-.5, 0, -.5]]],
    [[0, 1, 0], [[-.5, 1, -.5], [-.5, 1, .5], [.5, 1, .5], [.5, 1, -.5]]],
    [[0, -1, 0], [[-.5, 0, .5], [-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5]]],
    [[0, 0, 1], [[.5, 0, .5], [.5, 1, .5], [-.5, 1, .5], [-.5, 0, .5]]],
    [[0, 0, -1], [[-.5, 0, -.5], [-.5, 1, -.5], [.5, 1, -.5], [.5, 0, -.5]]]
  ];
  const v = [], idx = [];
  faces.forEach(([n, quad], f) => {
    quad.forEach(p => v.push(...p, ...n));
    const b = f * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  return { v: new Float32Array(v), i: new Uint16Array(idx) };
}

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 is not available in this browser or GPU driver.");
    this.gl = gl;
    this.hdr = !!gl.getExtension("EXT_color_buffer_float");
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    this.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    this.limits = { maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), maxRb: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), maxViewport: [vp[0], vp[1]] };
    this.settings = { preset: "up8k", dynamicRes: false, sharpness: 0.6, bloom: true };
    this.renderScale = 1;
    this.out = [0, 0];
    this.internal = [0, 0];
    this.requestedOut = [0, 0];

    this.progBox = compile(gl, BOX_VS, BOX_FS);
    this.progGround = compile(gl, GROUND_VS, GROUND_FS);
    this.progBright = compile(gl, FS_VS, BRIGHT_FS);
    this.progBlur = compile(gl, FS_VS, BLUR_FS);
    this.progFinal = compile(gl, FS_VS, FINAL_FS);

    const cube = cubeGeometry();
    this.cubeVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVbo);
    gl.bufferData(gl.ARRAY_BUFFER, cube.v, gl.STATIC_DRAW);
    this.cubeIbo = gl.createBuffer();
    this.staticBuf = gl.createBuffer();
    this.dynBuf = gl.createBuffer();
    this.staticVao = this.makeBoxVao(this.staticBuf, cube.i);
    this.dynVao = this.makeBoxVao(this.dynBuf, null);
    this.staticCount = 0;
    this.dynCapacity = 0;
    this.emptyVao = gl.createVertexArray();
    this.lightPos = new Float32Array(MAX_LIGHTS * 4);
    this.lightCol = new Float32Array(MAX_LIGHTS * 4);
  }

  makeBoxVao(instBuf, indices) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeVbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.cubeIbo);
    if (indices) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    for (let k = 0; k < 3; k++) {
      gl.enableVertexAttribArray(2 + k);
      gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, INSTANCE_FLOATS * 4, k * 16);
      gl.vertexAttribDivisor(2 + k, 1);
    }
    gl.bindVertexArray(null);
    return vao;
  }

  setCity(cell, road, size) {
    const gl = this.gl;
    this.city = [cell, road, size, 0];
    const m = 400, a = -m, b = size + m;
    this.groundVao = gl.createVertexArray();
    gl.bindVertexArray(this.groundVao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([a, a, b, a, b, b, a, a, b, b, a, b]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  setStatic(data, count) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.staticBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * INSTANCE_FLOATS), gl.STATIC_DRAW);
    this.staticCount = count;
  }

  makeTarget(w, h, depth) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) {
      gl.deleteTexture(tex); gl.deleteFramebuffer(fb); if (rb) gl.deleteRenderbuffer(rb);
      if (this.hdr) { this.hdr = false; return this.makeTarget(w, h, depth); }
      throw new Error(`Could not allocate a ${w}×${h} render target.`);
    }
    return { tex, fb, rb, w, h };
  }

  freeTarget(t) {
    if (!t) return;
    const gl = this.gl;
    gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); if (t.rb) gl.deleteRenderbuffer(t.rb);
  }

  configure() {
    const gl = this.gl, p = PRESETS[this.settings.preset] || PRESETS.up8k;
    let ow, oh, iw, ih;
    if (p.out) { [ow, oh] = p.out; [iw, ih] = p.internal; }
    else {
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      ow = Math.max(320, Math.round(window.innerWidth * dpr)); oh = Math.max(180, Math.round(window.innerHeight * dpr));
      if (p.fit === "16:9") { const u = Math.min(ow / 16, oh / 9); ow = Math.round(u * 16); oh = Math.round(u * 9); }
      iw = Math.round(ow * (p.scale || 1)); ih = Math.round(oh * (p.scale || 1));
    }
    this.requestedOut = [ow, oh];
    const maxDim = Math.min(this.limits.maxViewport[0], this.limits.maxViewport[1], this.limits.maxRb, this.limits.maxTex);
    const fit = (w, h) => { const s = Math.min(1, maxDim / w, maxDim / h); return [Math.floor(w * s), Math.floor(h * s)]; };
    [ow, oh] = fit(ow, oh);
    if (this.canvas.width !== ow || this.canvas.height !== oh) { this.canvas.width = ow; this.canvas.height = oh; }
    this.out = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const ds = Math.min(1, this.out[0] / ow, this.out[1] / oh);
    iw = Math.max(320, Math.round(iw * this.renderScale * ds));
    ih = Math.max(180, Math.round(ih * this.renderScale * ds));
    [iw, ih] = fit(iw, ih);
    if (iw !== this.internal[0] || ih !== this.internal[1] || !this.scene) {
      this.freeTarget(this.scene); this.freeTarget(this.bloomA); this.freeTarget(this.bloomB);
      this.scene = this.bloomA = this.bloomB = null; this.internal = [0, 0];
      this.scene = this.makeTarget(iw, ih, true);
      const bw = Math.max(1, iw >> 2), bh = Math.max(1, ih >> 2);
      this.bloomA = this.makeTarget(bw, bh, false);
      this.bloomB = this.makeTarget(bw, bh, false);
      this.internal = [iw, ih];
    }
  }

  stats() {
    const [ow, oh] = this.out, [iw, ih] = this.internal;
    const bpp = this.hdr ? 8 : 4;
    const bytes = iw * ih * (bpp + 4) + 2 * (iw >> 2) * (ih >> 2) * bpp + ow * oh * 4 * 2;
    return {
      out: [ow, oh], internal: [iw, ih], requestedOut: this.requestedOut,
      outMP: ow * oh / 1e6, internalMP: iw * ih / 1e6,
      upscale: Math.sqrt((ow * oh) / (iw * ih)),
      clamped: ow < this.requestedOut[0] || oh < this.requestedOut[1],
      gpuMB: bytes / (1024 * 1024), hdr: this.hdr, gpu: this.gpu, limits: this.limits, renderScale: this.renderScale
    };
  }

  setCommonUniforms(prog, f, vp) {
    const gl = this.gl, u = prog.u;
    gl.uniformMatrix4fv(u.uViewProj, false, vp);
    gl.uniform3fv(u.uCamPos, f.eye);
    gl.uniform3f(u.uSunDir, -0.35, 0.8, -0.45);
    gl.uniform3f(u.uSunColor, 0.09, 0.08, 0.16);
    gl.uniform3f(u.uSkyColor, 0.07, 0.07, 0.14);
    gl.uniform3f(u.uGroundColor, 0.03, 0.02, 0.04);
    gl.uniform3fv(u.uFogColor, f.fogColor);
    gl.uniform1f(u.uFogDensity, f.fogDensity);
    gl.uniform1f(u.uTime, f.time);
    gl.uniform4fv(u.uLightPos, this.lightPos);
    gl.uniform4fv(u.uLightColor, this.lightCol);
    gl.uniform1i(u.uLightCount, f.lightCount);
  }

  render(f) {
    if (!this.scene) return;
    const gl = this.gl;
    const [iw, ih] = this.internal, [ow, oh] = this.out;
    this.lightPos.fill(0); this.lightCol.fill(0);
    this.lightPos.set(f.lightPos.subarray(0, f.lightCount * 4));
    this.lightCol.set(f.lightCol.subarray(0, f.lightCount * 4));
    const proj = perspective(f.fov, ow / oh, 0.5, 900);
    const vp = mul(proj, lookAt(f.eye, f.target));

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fb);
    gl.viewport(0, 0, iw, ih);
    gl.clearColor(f.fogColor[0], f.fogColor[1], f.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    gl.useProgram(this.progGround.p);
    this.setCommonUniforms(this.progGround, f, vp);
    gl.uniform4fv(this.progGround.u.uCity, this.city);
    gl.bindVertexArray(this.groundVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.useProgram(this.progBox.p);
    this.setCommonUniforms(this.progBox, f, vp);
    if (this.staticCount) {
      gl.bindVertexArray(this.staticVao);
      gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, this.staticCount);
    }
    if (f.dynCount) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf);
      const bytes = f.dynCount * INSTANCE_FLOATS * 4;
      if (bytes > this.dynCapacity) { this.dynCapacity = Math.max(bytes, f.dyn.byteLength); gl.bufferData(gl.ARRAY_BUFFER, this.dynCapacity, gl.DYNAMIC_DRAW); }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.dyn, 0, f.dynCount * INSTANCE_FLOATS);
      gl.bindVertexArray(this.dynVao);
      gl.drawElementsInstanced(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, f.dynCount);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVao);

    if (this.settings.bloom) {
      const { w: bw, h: bh } = this.bloomA;
      gl.viewport(0, 0, bw, bh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
      gl.useProgram(this.progBright.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.scene.tex);
      gl.uniform1i(this.progBright.u.uTex, 0);
      gl.uniform2f(this.progBright.u.uTexel, 1 / iw, 1 / ih);
      gl.uniform1f(this.progBright.u.uThreshold, 0.9);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(this.progBlur.p);
      gl.uniform1i(this.progBlur.u.uTex, 0);
      for (let k = 0; k < 2; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fb);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
        gl.uniform2f(this.progBlur.u.uDir, (1 + k) / bw, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomB.tex);
        gl.uniform2f(this.progBlur.u.uDir, 0, (1 + k) / bh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, ow, oh);
    const u = this.progFinal.u;
    gl.useProgram(this.progFinal.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.scene.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
    gl.uniform1i(u.uScene, 0); gl.uniform1i(u.uBloom, 1);
    gl.uniform2f(u.uInTexel, 1 / iw, 1 / ih);
    gl.uniform2f(u.uOutRes, ow, oh);
    gl.uniform1f(u.uSharp, ow > iw * 1.01 ? this.settings.sharpness : this.settings.sharpness * 0.4);
    gl.uniform1f(u.uBloomStr, this.settings.bloom ? 0.9 : 0);
    gl.uniform1f(u.uExposure, 1.15);
    gl.uniform1f(u.uTime, f.time % 100);
    gl.uniform4fv(u.uFlash, f.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
}
