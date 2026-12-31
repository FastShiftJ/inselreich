/* Inselreich – kleine WebGL2-Engine: Shader, Netze, Schatten, Wasser, Himmel, Partikel */
(function () {
'use strict';
const IR = globalThis.IR;
/* ---------- Matrizen (spaltenweise) ---------- */
const m4 = {
  persp(f, a, n, r) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]); },
  ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); },
  look(e, c, u) { let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l; let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l; const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx; return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]); },
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  inv(m) { const o = new Float32Array(16), a = m; const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14]; const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d; o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d; o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d; o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o; },
};

const H = `#version 300 es
precision highp float; precision highp int;
`;
const U = `
uniform mat4 uVP; uniform vec3 uCam; uniform float uTime;
uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uFogC; uniform vec4 uFog; // Dichte, Start, Nacht, Wolken
uniform vec4 uWx; // Wind, Regen/Nässe, Blitz, Schattenstärke
`;
const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`;
const LIGHT = NOISE + `
uniform highp sampler2DShadow uShT; uniform mat4 uShM; uniform float uShSoft;
float shadow(vec3 wp, vec3 n){
  vec4 s=uShM*vec4(wp+n*.05,1.); vec3 p=s.xyz*.5+.5; if(p.x<.002||p.y<.002||p.x>.998||p.y>.998||p.z>1.) return 1.;
  p.z-=.0012; float r;
  if(uShSoft>.5){ float e=1./2048.; r=(texture(uShT,p+vec3(e,e*.4,0))+texture(uShT,p+vec3(-e*.4,e,0))+texture(uShT,p+vec3(-e,-e*.4,0))+texture(uShT,p+vec3(e*.4,-e,0)))*.25; }
  else r=texture(uShT,p);
  vec2 q=abs(p.xy-.5)*2.; float f=smoothstep(.85,.99,max(q.x,q.y)); return mix(r,1.,f);
}
float clouds(vec2 p){ float c=vn(p*.022+uTime*vec2(.018,.011)*(.6+uWx.x))*.65+vn(p*.055+uTime*vec2(.03,.02))*.35; return smoothstep(.72-uFog.w*.42,.98-uFog.w*.3,c); }
vec3 lit(vec3 a, vec3 n, vec3 wp, float sh, float spec){
  float nl=max(dot(n,uSun),0.); float cl=1.-clouds(wp.xz+wp.y)*.42; float s=mix(1.,sh,uWx.w)*cl;
  vec3 am=mix(uGnd,uSky,n.y*.5+.5); vec3 v=normalize(uCam-wp);
  vec3 c=a*(am+uSunC*nl*s); float rim=pow(1.-max(dot(n,v),0.),3.)*.10; c+=uSky*rim*a*1.6;
  if(spec>0.){ vec3 hv=normalize(v+uSun); c+=uSunC*pow(max(dot(n,hv),0.),40.)*spec*s; }
  return c+a*uWx.z*.9;
}
vec3 fogit(vec3 c, vec3 wp){ float d=distance(uCam,wp); float f=1.-exp(-max(d-uFog.y,0.)*uFog.x); return mix(c,uFogC,clamp(f,0.,1.)); }
vec3 outc(vec3 c){ c=max(c,0.)*.55; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,.92); c=max(c,0.); c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(c,vec3(1./2.2)); }
`;

/* Netze: Materialnummer steckt im Alphakanal der Farbe
   0 normal, 1 Fenster, 2 Laub, 3 Tönung, 4 Tuch, 5 Drehteil, 6 Gliedmaßen, 7 Glut, 8 Glanz, 9 Flügel */
const MESH_V = `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC;
vec3 xf(out vec3 n, out float mat){
  mat=floor(aC.a*255.+.5); vec3 p=aP; n=aN.xyz; float t=uTime;
  if(mat==5.){ float a=iB.z; float c=cos(a),s=sin(a); p.xy=mat2(c,s,-s,c)*p.xy; n.xy=mat2(c,s,-s,c)*n.xy; }
  if(mat==6.){ float sw=sin(iB.z+(p.x>0.?0.:3.14159))*iB.w; p.z+=sw*(.2-p.y)*.9; p.y+=abs(sw)*.02; }
  if(mat==9.){ float f=sin(iB.z); p.y+=abs(p.x)*f*.7; }
  p*=iB.x; p.y=min(p.y,iB.y);
  if(mat==2.){ float w=(.35+uWx.x)*.035; float k=max(p.y-.15,0.); p.x+=sin(t*1.7+iA.x*1.3+iA.z*.7+p.y*2.)*w*k; p.z+=cos(t*1.3+iA.z*1.1+p.x)*w*k*.7; }
  if(mat==4.){ float w=.03+.04*uWx.x; p.z+=sin(t*4.+p.x*6.+p.y*4.+iA.x)*w; }
  float c=cos(iA.w),s=sin(iA.w); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); n.xz=vec2(n.x*c+n.z*s,-n.x*s+n.z*c);
  return p+iA.xyz;
}
`;
const SH = {
  mesh: [H + U + MESH_V + `
out vec3 vN,vW; out vec3 vC; out vec2 vM; out vec4 vT;
void main(){ vec3 n; float m; vec3 w=xf(n,m); vN=n; vW=w; vec3 c=pow(aC.rgb,vec3(2.2)); if(m==3.||m==4.) c*=pow(iC.rgb,vec3(2.2)); vC=c; vM=vec2(m,h1(iA.xz)); vT=vec4(iC.a,iB.w,0.,0.); gl_Position=uVP*vec4(w,1.); }`.replace('void main', 'float h1(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}\nvoid main'),
  H + U + LIGHT + `
in vec3 vN,vW; in vec3 vC; in vec2 vM; in vec4 vT; out vec4 o; uniform vec4 uGhost;
void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float m=floor(vM.x+.5); vec3 a=vC; float sp=m==8.?.7:m==1.?.5:0.; sp+=uWx.y*.12*max(n.y,0.);
  float sh=shadow(vW,n); if(m==2.) { n=normalize(n+vec3(0,.6,0)); }
  a*=1.-uWx.y*.14; vec3 c=lit(a,n,vW,sh,sp); float N=uFog.z;
  if(m==1.){ float on=step(.28,fract(vM.y*7.3+floor(vW.y*1.7)*.37)); c=mix(c,vec3(1.9,1.05,.38)*(.85+.15*sin(uTime*3.+vM.y*40.)),N*on*.95*step(.5,1.-vT.x*0.)); }
  if(m==7.){ c=mix(a*1.5,a*3.2,N)+a*.3*sin(uTime*9.+vM.y*20.); }
  c+=vec3(1.,.75,.35)*vT.x*(.35+.2*sin(uTime*5.));
  c=fogit(c,vW); if(uGhost.a>0.){ c=mix(c,uGhost.rgb,.55); o=vec4(outc(c),uGhost.a); } else o=vec4(outc(c),1.); }`],
  depth: [H + U + MESH_V + `void main(){ vec3 n; float m; vec3 w=xf(n,m); gl_Position=uVP*vec4(w,1.); }`, H + `void main(){}`],
  terrain: [H + U + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; out vec3 vN,vW; out vec4 vC;
void main(){ vN=aN.xyz; vW=aP; vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a); gl_Position=uVP*vec4(aP,1.); }`,
  H + U + LIGHT + `
in vec3 vN,vW; in vec4 vC; out vec4 o; uniform sampler2D uRoad; uniform vec4 uCirc; uniform vec4 uCirc2; uniform vec4 uGrid; uniform vec4 uHi;
float rd(ivec2 c){ return texelFetch(uRoad,clamp(c,ivec2(0),ivec2(299)),0).r*255.; }
float seg(vec2 p, vec2 b){ float h=clamp(dot(p,b)/dot(b,b),0.,1.); return length(p-b*h); }
void main(){
  vec3 n=normalize(vN); vec2 p=vW.xz; vec3 a=vC.rgb; float hgt=vW.y;
  float g=vn(p*3.1)*.5+vn(p*9.)*.3+vn(p*23.)*.2; float steep=1.-n.y;
  if(vC.a>.6){ vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(fn.y<0.)fn=-fn; n=normalize(mix(n,fn,.75)); a*=.78+.45*vn(vec2(p.x+p.y,hgt*3.)*1.7); }
  else { a*=.80+.40*g; a=mix(a,a*vec3(1.08,1.02,.78),smoothstep(.5,.85,vn(p*.31))*.6*step(.35,hgt)); }
  a=mix(a,a*vec3(.62,.60,.62),smoothstep(.16,.02,hgt)*step(-.5,hgt));
  // Wege und Höfe aus der Karte
  ivec2 c=ivec2(floor(p)); vec2 f=fract(p)-.5; float r0=rd(c); float wob=(vn(p*5.)-.5)*.10; float d=9.; float pav=0.;
  if(r0>.5&&r0<4.5){ pav=step(1.5,r0)*step(r0,2.5); d=length(f)-.30; for(int i=0;i<4;i++){ ivec2 e=i==0?ivec2(1,0):i==1?ivec2(-1,0):i==2?ivec2(0,1):ivec2(0,-1); float q=rd(c+e); if(q>.5&&q<4.5) d=min(d,seg(f,vec2(e))-.33); else if(q>4.5&&q<6.5) d=min(d,seg(f,vec2(e)*.55)-.16); } d+=wob;
    float k=smoothstep(.03,-.04,d); vec2 cp=p*(5.2)+vec2(0.,0.); cp.x+=step(1.,mod(cp.y,2.))*.5; vec2 cc=floor(cp),cf=fract(cp)-.5; float st=h21(cc); float gap=smoothstep(.5,.36,max(abs(cf.x),abs(cf.y)));
    vec3 dirt=vec3(.50,.36,.20)*(.75+.5*g); vec3 stone=mix(vec3(.42,.39,.35),vec3(.60,.55,.48),st)*(.45+.55*gap); vec3 rc=mix(dirt*mix(.82,1.12,st*gap),stone,pav); rc*=mix(1.,.72,smoothstep(-.12,.02,d)); a=mix(a,rc,k); }
  else if(r0>4.5&&r0<5.5){ float e=0.; a=mix(a,vec3(.40,.31,.19)*(.8+.4*g),.55); }
  else if(r0>5.5&&r0<6.5){ vec2 cp=p*4.; cp.x+=step(1.,mod(cp.y,2.))*.5; vec2 cf=fract(cp)-.5; float gap=smoothstep(.5,.38,max(abs(cf.x),abs(cf.y))); a=mix(vec3(.46,.41,.35),vec3(.62,.56,.47),h21(floor(cp)))*(.5+.5*gap); }
  float sh=shadow(vW,n); a*=1.-uWx.y*.22; vec3 col=lit(a,n,vW,sh,uWx.y*.25);
  // nasser Saum und Lichtspiel unter Wasser
  if(hgt<0.){ float ca=pow(vn(p*1.6+uTime*.35)*vn(p*2.1-uTime*.3)*2.2,2.); col+=uSunC*ca*.10*smoothstep(-1.6,-.05,hgt); col*=mix(vec3(1.),vec3(.35,.75,.85),smoothstep(0.,-1.6,hgt)); }
  // Bauraster und Umkreise
  if(uGrid.w>0.&&hgt>.02){ vec2 q=abs(fract(p)-.5); float l=smoothstep(.465,.495,max(q.x,q.y)); float fd=smoothstep(uGrid.z,uGrid.z*.35,distance(p,uGrid.xy)); col=mix(col,vec3(1.,.96,.82),l*fd*.42*uGrid.w); }
  if(uHi.w>0.&&r0>9.5&&int(r0+.5)-10==int(uHi.x+.5)) col=mix(col,vec3(1.,.72,.2),.38+.2*sin(uTime*4.));
  if(uCirc.z>0.){ float d2=distance(p,uCirc.xy)-uCirc.z; col=mix(col,vec3(1.,.93,.62),smoothstep(.16,.05,abs(d2))*.9); if(d2<0.) col+=vec3(.10,.085,.03)*uCirc.w; }
  if(uCirc2.z>0.){ vec2 q=abs(p-uCirc2.xy); float d2=max(q.x,q.y)-uCirc2.z; col=mix(col,vec3(1.,.95,.7),smoothstep(.09,.03,abs(d2))*(.75+.25*sin(uTime*4.))); }
  o=vec4(outc(fogit(col,vW)),1.); }`],
  tdepth: [H + U + `layout(location=0) in vec3 aP; void main(){ gl_Position=uVP*vec4(aP,1.); }`, H + `void main(){}`],
  water: [H + U + `layout(location=0) in vec2 aP; out vec3 vW; void main(){ vW=vec3(aP.x+uCam.x,0.,aP.y+uCam.z); gl_Position=uVP*vec4(vW,1.); }`,
  H + U + LIGHT + `
in vec3 vW; out vec4 o; uniform sampler2D uH; uniform float uQ;
float wv(vec2 p){ float t=uTime; float s=.8+uWx.x*1.1; return (sin(p.x*.55+p.y*.32+t*.9)*.5+sin(p.x*-.38+p.y*.71+t*1.15)*.42+sin(p.x*1.3+p.y*.9-t*1.6)*.18)*s*.16+(vn(p*.9+t*vec2(.3,.22))+vn(p*1.9-t*vec2(.26,.33))*.55)*.30*s; }
void main(){
  vec2 p=vW.xz; float dist=distance(uCam,vW); vec2 uv=p/301.+.5/301.; float inb=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  float h=mix(-4.,texture(uH,uv).r*5.-4.,inb); float dep=max(-h,0.);
  float e=.18+dist*.004; float w0=wv(p); vec3 n=normalize(vec3(w0-wv(p+vec2(e,0)),e*2.4,w0-wv(p+vec2(0,e)))); float far=smoothstep(60.,260.,dist); n=normalize(mix(n,vec3(0,1,0),far*.75));
  vec3 v=normalize(uCam-vW); float fr=pow(1.-max(dot(n,v),0.),4.)*.75+.05;
  vec3 shal=vec3(.10,.50,.47),mid=vec3(.025,.235,.31),deepc=vec3(.012,.095,.18); vec3 b=mix(shal,mid,smoothstep(.1,1.5,dep)); b=mix(b,deepc,smoothstep(1.4,3.8,dep)); b*=.86+.3*vn(p*.05+uTime*.02);
  float sh=mix(1.,shadow(vec3(vW.x,.02,vW.z),vec3(0,1,0)),uWx.w); float cl=1.-clouds(p)*.4; vec3 day=uSky*.95+uSunC*max(uSun.y,.05)*sh*cl*.85; vec3 col=b*day;
  col+=b*vec3(.5,.9,.8)*max(w0,0.)*.5*day; // Licht durch Wellenkämme
  vec3 refl=mix(uFogC,uSky*1.1,.45); col=mix(col,refl,fr);
  vec3 hv=normalize(v+uSun); float sp=pow(max(dot(n,hv),0.),uQ>.5?260.:140.); col+=uSunC*sp*1.7*sh*cl; col+=uSunC*pow(max(dot(n,hv),0.),24.)*.05*cl;
  // Brandung
  float nz=vn(p*1.7+uTime*.12); float line=sin(dep*13.-uTime*1.25+nz*3.2+sin(p.x*.35+p.y*.27)*1.8); float fo=smoothstep(.62,.95,line)*smoothstep(.62,.12,dep)*smoothstep(.25,.6,vn(p*4.+uTime*.2)); fo=max(fo,smoothstep(.10,.015,dep+(nz-.5)*.10)*.9); float cap=.55*smoothstep(.74,1.02,vn(p*.55+uTime*vec2(.25,.12))*.72+vn(p*2.7)*.28+uWx.x*.13)*smoothstep(1.5,3.,dep)*(1.-far)*.34; fo=max(fo,cap)*inb+cap*(1.-inb);
  col=mix(col,(uSky*.8+uSunC*.55*cl)*.95,clamp(fo,0.,1.)*.85);
  if(uWx.y>.05){ vec2 q=floor(p*3.); float rr=h21(q+floor(uTime*5.+h21(q)*9.)); vec2 qf=fract(p*3.)-.5; col+=uSky*.35*uWx.y*step(.86,rr)*smoothstep(.1,.0,abs(length(qf)-.22))*(1.-smoothstep(20.,60.,dist)); }
  float al=mix(smoothstep(-.02,.34,dep)*.80+.10,1.,smoothstep(.5,2.,dep)); al=max(al,fo*.9); al=mix(al,1.,fr*.6); if(h>.12) al=0.;
  o=vec4(outc(fogit(col+b*uWx.z*.6,vW)),al); }`],
  sky: [H + `out vec2 vP; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); vP=p; gl_Position=vec4(p,.99999,1.); }`,
  H + U + LIGHT + `
in vec2 vP; out vec4 o; uniform mat4 uIVP; uniform vec3 uSunV; uniform vec3 uTop;
void main(){ vec4 a=uIVP*vec4(vP,1.,1.); vec3 d=normalize(a.xyz/a.w-uCam); float y=max(d.y,0.); vec3 c=mix(uFogC,uTop,pow(clamp(y*1.7,0.,1.),.55)); float s=max(dot(d,uSunV),0.); c+=uSunC*(pow(s,900.)*6.+pow(s,12.)*.16)*(1.-uFog.z);
  float N=uFog.z; vec2 q=d.xz/(d.y+.35)*9.; vec2 i=floor(q*4.); float st=h21(i); c+=vec3(.9,.95,1.)*N*step(.985,st)*smoothstep(.35,.0,length(fract(q*4.)-.5))*(.5+.5*sin(uTime*2.+st*90.))*step(.02,d.y)*(1.-uFog.w);
  float m=max(dot(d,-uSunV*vec3(1.,-1.,1.)),0.); 
  float cl=vn(q*.45+uTime*.03)*.6+vn(q*1.1+uTime*.05)*.4; c=mix(c,(uSky*1.1+uSunC*.35),smoothstep(.62-uFog.w*.4,.95-uFog.w*.25,cl)*.6*smoothstep(.0,.2,d.y)); c+=uWx.z*.5; o=vec4(outc(c),1.); }`],
  sprite: [H + U + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec4 iT; // Pos+Größe, Farbe, Zelle/Drehung/flach/Streckung
uniform vec3 uR; uniform vec3 uUp; out vec2 vU; out vec4 vC; out vec3 vW;
void main(){ float a=iT.y; float c=cos(a),s=sin(a); vec2 q=mat2(c,s,-s,c)*(aQ*vec2(1.,iT.w)); vec3 p=iT.z>.5?vec3(q.x,0.,q.y):uR*q.x+uUp*q.y; vec3 w=iP.xyz+p*iP.w; vec2 cell=vec2(mod(iT.x,8.),floor(iT.x/8.)); vU=(cell+vec2(aQ.x*.5+.5,.5-aQ.y*.5)*.98+.01)/8.; vC=iC; vW=w; gl_Position=uVP*vec4(w,1.); }`,
  H + U + LIGHT + `
in vec2 vU; in vec4 vC; in vec3 vW; out vec4 o; uniform sampler2D uAt; uniform float uAdd;
void main(){ vec4 t=texture(uAt,vU); vec4 c=t*vC; if(c.a<.004) discard; if(uAdd>1.5){ o=vec4(t.rgb*vC.rgb,c.a); } else if(uAdd>.5){ o=vec4(c.rgb*c.a,0.); } else { vec3 k=pow(c.rgb,vec3(2.2))*(uSky*1.1+uSunC*.55+uWx.z); o=vec4(outc(fogit(k,vW)),c.a); } }`],
  rain: [H + U + `uniform vec3 uBox; out float vA; float h1(float n){ return fract(sin(n*91.7)*43758.5); }
void main(){ float id=float(gl_InstanceID); vec3 r=vec3(h1(id),h1(id+.31),h1(id+.67)); float sp=1.4+r.y*.5; vec3 p=vec3((r.x-.5),fract(r.y-uTime*sp),(r.z-.5)); p.xz=fract(p.xz-uCam.xz/uBox.xz)-.5; vec3 w=vec3(p.x,p.y,p.z)*uBox+vec3(uCam.x,uCam.y-uBox.y*.62,uCam.z); float e=float(gl_VertexID); w+=vec3(uWx.x*.35,1.,uWx.x*.2)*e*uBox.y*.035; vA=e; gl_Position=uVP*vec4(w,1.); }`,
  H + `in float vA; out vec4 o; uniform float uK; void main(){ o=vec4(.78,.86,.95,uK*(.2+.42*(1.-vA))); }`],
};

class Engine {
  constructor(cv) {
    const gl = this.gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }); if (!gl) throw new Error('WebGL2 fehlt');
    this.cv = cv; this.p = {}; for (const k in SH) this.p[k] = this.prog(k, SH[k][0], SH[k][1]);
    this.meshes = {}; this.inst = {}; this.cap = 4096; this.data = new Float32Array(this.cap * 12); this.ibuf = gl.createBuffer(); this.order = [];
    this.shSize = 2048; this.makeShadow(); const wp = gl.createVertexArray(); gl.bindVertexArray(wp); const wb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, wb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-900, -900, 900, -900, -900, 900, 900, 900]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.waterVAO = wp; this.emptyVAO = gl.createVertexArray();
    // Partikel/Symbole
    this.spMax = 3000; this.sp = [new Float32Array(this.spMax * 12), new Float32Array(this.spMax * 12), new Float32Array(600 * 12)]; this.spN = [0, 0, 0]; this.spVAO = gl.createVertexArray(); gl.bindVertexArray(this.spVAO); const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); this.spBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.spBuf); gl.bufferData(gl.ARRAY_BUFFER, this.spMax * 48, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(1 + i, 1); } gl.bindVertexArray(null);
    this.frame = { ghost: [0, 0, 0, 0] }; this.draws = 0; this.tris = 0;
  }
  prog(name, v, f) {
    const gl = this.gl, mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram(), a = mk(gl.VERTEX_SHADER, v), b = mk(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Shader ' + name + ': ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i); u[q.name] = gl.getUniformLocation(p, q.name); } return { p, u };
  }
  makeShadow() { const gl = this.gl, t = this.shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shSize, this.shSize); const P = (a, b) => gl.texParameteri(gl.TEXTURE_2D, a, b); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); P(gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); this.shFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  addMesh(id, buf, count) { // buf: 20 Byte je Ecke
    const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); this.attr20(); for (let i = 3; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); this.meshes[id] = { vao, n: count }; this.inst[id] = { a: new Float32Array(16 * 12), n: 0, sh: 1 };
  }
  attr20() { const gl = this.gl; gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16); }
  addTerrain(buf, idx) { const gl = this.gl, vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW); this.attr20(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: idx.length, vb, ib }; }
  freeTerrain(t) { const gl = this.gl; gl.deleteVertexArray(t.vao); gl.deleteBuffer(t.vb); gl.deleteBuffer(t.ib); }
  texR8(w, h, data, linear) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data); const f = linear ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
  subR8(t, w, h, data) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, data); }
  texCanvas(cv) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; }
  /* ---------- Instanzen sammeln ---------- */
  begin() { for (const k in this.inst) this.inst[k].n = 0; this.spN[0] = this.spN[1] = this.spN[2] = 0; }
  add(id, x, y, z, r, s, clip, ph, fl, cr, cg, cb, e) { const q = this.inst[id]; if (!q) return; let i = q.n * 12; if (i + 12 > q.a.length) { const b = new Float32Array(q.a.length * 2); b.set(q.a); q.a = b; } const a = q.a; a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = r; a[i++] = s; a[i++] = clip === undefined ? 99 : clip; a[i++] = ph || 0; a[i++] = fl || 0; a[i++] = cr === undefined ? 1 : cr; a[i++] = cg === undefined ? 1 : cg; a[i++] = cb === undefined ? 1 : cb; a[i] = e || 0; q.n++; }
  sprite(l, x, y, z, s, r, g, b, a, cell, rot, flat, str) { const n = this.spN[l], A = this.sp[l]; if (n * 12 + 12 > A.length) return; let i = n * 12; A[i++] = x; A[i++] = y; A[i++] = z; A[i++] = s; A[i++] = r; A[i++] = g; A[i++] = b; A[i++] = a; A[i++] = cell; A[i++] = rot || 0; A[i++] = flat || 0; A[i] = str || 1; this.spN[l]++; }
  upload() { const gl = this.gl; let n = 0; for (const k in this.inst) n += this.inst[k].n; if (n > this.cap) { while (this.cap < n) this.cap *= 2; this.data = new Float32Array(this.cap * 12); } let o = 0; this.order.length = 0; for (const k in this.inst) { const q = this.inst[k]; if (!q.n) continue; this.data.set(q.a.subarray(0, q.n * 12), o * 12); q.o = o; o += q.n; this.order.push(k); } gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf); gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, Math.max(12, o * 12)), gl.DYNAMIC_DRAW); this.total = o; }
  drawInst(k, count) { const gl = this.gl, m = this.meshes[k], q = this.inst[k]; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.ibuf); const b = q.o * 48; gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 48, b); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 48, b + 16); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 48, b + 32); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, q.n); if (count) { this.draws++; this.tris += m.n / 3 * q.n; } }
  use(k, F, VP) { const gl = this.gl, P = this.p[k], u = P.u; gl.useProgram(P.p); gl.uniformMatrix4fv(u.uVP, false, VP || F.VP); if (u.uCam) gl.uniform3fv(u.uCam, F.cam); if (u.uTime) gl.uniform1f(u.uTime, F.time); if (u.uSun) gl.uniform3fv(u.uSun, F.sun); if (u.uSunC) gl.uniform3fv(u.uSunC, F.sunC); if (u.uSky) gl.uniform3fv(u.uSky, F.sky); if (u.uGnd) gl.uniform3fv(u.uGnd, F.gnd); if (u.uFogC) gl.uniform3fv(u.uFogC, F.fogC); if (u.uFog) gl.uniform4fv(u.uFog, F.fog); if (u.uWx) gl.uniform4fv(u.uWx, F.wx); if (u.uShT) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shTex); gl.uniform1i(u.uShT, 0); gl.uniformMatrix4fv(u.uShM, false, F.shM); gl.uniform1f(u.uShSoft, F.soft); } return u; }
  tex(u, unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, unit); }
  shadowPass(F, terr) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFB); gl.viewport(0, 0, this.shSize, this.shSize); gl.clear(gl.DEPTH_BUFFER_BIT); if (F.wx[3] <= .01) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); return; } gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); this.use('depth', F, F.shM); for (const k of this.order) if (this.inst[k].sh) this.drawInst(k); this.use('tdepth', F, F.shM); for (const t of terr) { gl.bindVertexArray(t.vao); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0); } gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  mainPass(F, terr, T) {
    const gl = this.gl; this.draws = 0; this.tris = 0; gl.viewport(0, 0, this.cv.width, this.cv.height); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    let u = this.use('terrain', F); this.tex(u.uRoad, 1, T.road); gl.uniform4fv(u.uCirc, F.circ); gl.uniform4fv(u.uCirc2, F.circ2); gl.uniform4fv(u.uGrid, F.grid); gl.uniform4fv(u.uHi, F.hi); for (const t of terr) { gl.bindVertexArray(t.vao); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0); this.draws++; this.tris += t.n / 3; }
    gl.disable(gl.CULL_FACE); u = this.use('mesh', F); gl.uniform4f(u.uGhost, 0, 0, 0, 0); for (const k of this.order) if (k !== 'ghost') this.drawInst(k, 1);
    // Himmel hinter allem
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false); u = this.use('sky', F, F.VP); gl.uniformMatrix4fv(u.uIVP, false, F.iVP); gl.uniform3fv(u.uSunV, F.sunV); gl.uniform3fv(u.uTop, F.top); gl.bindVertexArray(this.emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); u = this.use('water', F); this.tex(u.uH, 1, T.height); gl.uniform1f(u.uQ, F.soft); gl.bindVertexArray(this.waterVAO); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  ghosts(F, list) { if (!list.length) return; const gl = this.gl; gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); const u = this.use('mesh', F); for (const g of list) { const m = this.meshes[g.m]; if (!m) continue; gl.uniform4f(u.uGhost, g.c[0], g.c[1], g.c[2], g.a); gl.bindVertexArray(m.vao); if (!this.gb) { this.gb = gl.createBuffer(); } gl.bindBuffer(gl.ARRAY_BUFFER, this.gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([g.x, g.y, g.z, g.r, g.s || 1, 99, 0, 0, 1, 1, 1, 0]), gl.DYNAMIC_DRAW); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 48, 0); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 48, 16); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 48, 32); gl.depthMask(true); gl.colorMask(false, false, false, false); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, 1); gl.colorMask(true, true, true, true); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.drawArraysInstanced(gl.TRIANGLES, 0, m.n, 1); gl.depthFunc(gl.LESS); } }
  sprites(F, at) { const gl = this.gl; gl.depthMask(false); gl.enable(gl.BLEND); const u = this.use('sprite', F); gl.uniform3fv(u.uR, F.right); gl.uniform3fv(u.uUp, F.up); this.tex(u.uAt, 1, at); gl.bindVertexArray(this.spVAO); for (let l = 0; l < 3; l++) { const n = this.spN[l]; if (!n) continue; if (l === 2) gl.disable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, this.spBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sp[l].subarray(0, n * 12)); gl.uniform1f(u.uAdd, l === 1 ? 1 : l === 2 ? 2 : 0); if (l === 1) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); this.draws++; } gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
  rain(F, n, k) { const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); const u = this.use('rain', F); const b = Math.max(16, F.dist * 1.1); gl.uniform3f(u.uBox, b, b * .8, b); gl.uniform1f(u.uK, k); gl.bindVertexArray(this.emptyVAO); gl.drawArraysInstanced(gl.LINES, 0, 2, n); gl.depthMask(true); }
  /* ---------- Vorschaubild eines Netzes ---------- */
  thumb(id, size, span, extra) {
    const gl = this.gl; if (!this.tfb || this.tsize !== size) { this.tsize = size; this.tfb = gl.createFramebuffer(); this.trb = gl.createRenderbuffer(); this.trd = gl.createRenderbuffer(); this.tfb2 = gl.createFramebuffer(); this.trc = gl.createRenderbuffer(); const s = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)); gl.bindRenderbuffer(gl.RENDERBUFFER, this.trb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA8, size, size); gl.bindRenderbuffer(gl.RENDERBUFFER, this.trd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT16, size, size); gl.bindFramebuffer(gl.FRAMEBUFFER, this.tfb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.trb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.trd); gl.bindRenderbuffer(gl.RENDERBUFFER, this.trc); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, size, size); gl.bindFramebuffer(gl.FRAMEBUFFER, this.tfb2); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.trc); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.tfb); gl.viewport(0, 0, size, size); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const d = span * 2.25, e = [d * .62, d * .62 + .3, d * .82], c = [0, span * .22, 0], VP = m4.mul(m4.persp(.42, 1, .5, 100), m4.look(e, c, [0, 1, 0])); const F = { VP, cam: e, time: 1, sun: [.35, .72, .6], sunC: [2.5, 2.25, 1.85], sky: [.62, .72, .85], gnd: [.42, .36, .3], fogC: [0, 0, 0], fog: [0, 0, 0, 0], wx: [0, 0, 0, 0], shM: VP, soft: 0 }; const u = this.use('mesh', F); gl.uniform4f(u.uGhost, 0, 0, 0, 0);
    this.begin(); this.add(id, 0, 0, 0, 0, 1); if (extra) extra(this); this.upload(); for (const k of this.order) this.drawInst(k); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.tfb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.tfb2); gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.tfb2); const px = new Uint8Array(size * size * 4); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'), im = x.createImageData(size, size); for (let j = 0; j < size; j++) im.data.set(px.subarray((size - 1 - j) * size * 4, (size - j) * size * 4), j * size * 4); x.putImageData(im, 0, 0); this.begin(); return cv.toDataURL();
  }
}
IR.Engine = Engine; IR.m4 = m4;
})();
