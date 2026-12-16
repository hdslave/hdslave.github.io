/* hdslave.github.io visuals, no libraries.
   1. A fixed background shader: domain-warped noise drawn as thin iridescent contour lines,
      rendered at a fraction of screen size and capped at 30 frames a second.
   2. The hero: one flow-line engine shared by every page, with a different physical system
      and its own look on each (see SYSTEMS and LOOKS below): long-exposure streaks on hdslave,
      16 water pads on DriftOS, an LED dot-matrix on hdslaveOS. Physics runs on the CPU, drawing on the GPU.
   Both stop when the tab is hidden, the hero stops when it is off screen, and with reduced
   motion each draws one still frame. Add ?fxbench to a page to time its frames. */
(function () {
  "use strict";
  var bench = /[?&]fxbench\b/.test(location.search);
  if (bench) {
    /* time every animation frame, GPU included (finish waits for it), and show the result.
       ?fxbench=old runs the hero from before the flow-line engine, for comparison. */
    /* a timing run always animates, even where the system asks for reduced motion */
    var mm0 = window.matchMedia && window.matchMedia.bind(window);
    if (mm0) window.matchMedia = function (q) { var r = mm0(q); return /reduced-motion/.test(q) ? { matches: false, media: q, addListener: function () {}, removeListener: function () {}, addEventListener: function () {}, removeEventListener: function () {} } : r; };
    var gls = [], ms = [], og = HTMLCanvasElement.prototype.getContext, raf0 = window.requestAnimationFrame.bind(window), cur = -1, acc = 0, t0b = performance.now();
    HTMLCanvasElement.prototype.getContext = function (t, o) { var c = og.call(this, t, o); if (c && /webgl/.test(t) && gls.indexOf(c) < 0) gls.push(c); return c; };
    window.requestAnimationFrame = function (cb) {
      return raf0(function (ts) {
        var a = performance.now(); cb(ts); for (var g = 0; g < gls.length; g++) gls[g].finish();
        var d = performance.now() - a, el = a - t0b;
        if (ts !== cur) { if (cur >= 0 && el > 2500 && el < 8500) ms.push(acc); cur = ts; acc = 0; }
        acc += d;
      });
    };
    setTimeout(function () {
      var m = ms.slice().sort(function (a, b) { return a - b; }), sum = 0;
      for (var i = 0; i < m.length; i++) sum += m[i];
      var r = m.length ? "frames " + m.length + " · avg " + (sum / m.length).toFixed(2) + " ms · p95 " + m[Math.floor(m.length * 0.95)].toFixed(2) + " ms" : "no frames";
      var d = document.createElement("output"); d.id = "fxbench"; var fs = window.fxStatus || {};
      d.textContent = "fxbench " + (/fxbench=old/.test(location.search) ? "old" : "new") + " · " + r + " · hero " + (fs.orbit || "?") + " · bg " + (fs.bg || "?") + (document.hidden ? " · hidden" : "") + (mm0 && mm0("(prefers-reduced-motion: reduce)").matches ? " · system asks reduced motion" : "");
      d.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99;background:#000;color:#c5ee22;font:12px monospace;padding:6px 8px";
      document.body.appendChild(d);
    }, 9000);
    if (/fxbench=old/.test(location.search)) {
      var sc = document.createElement("script");
      sc.src = "https://cdn.jsdelivr.net/gh/hdslave/hdslave.github.io@9d75e82/assets/fx.js";
      document.head.appendChild(sc);
      return;
    }
  }
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var st = window.fxStatus = { bg: "pending", orbit: "pending" };
  var small = (window.matchMedia && matchMedia("(max-width: 640px)").matches) || (navigator.hardwareConcurrency || 8) <= 4;

  function ctx(canvas) {
    var o = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "low-power" };
    try { return canvas.getContext("webgl", o) || canvas.getContext("experimental-webgl", o); } catch (e) { return null; }
  }
  function program(gl, vs, fs, attr) {
    function sh(type, src) {
      var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { throw new Error(gl.getShaderInfoLog(s)); }
      return s;
    }
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, attr || "a");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { throw new Error(gl.getProgramInfoLog(p)); }
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p: p, u: u };
  }
  var PREC = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n";
  var QUAD_VS = "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}";
  /* lime, cyan, violet, magenta: the site's acid palette, used by both shaders */
  var PAL = "vec3 pal(float x){x=fract(x)*4.;vec3 A=vec3(.77,.93,.13),B=vec3(.25,.94,1.),C=vec3(.61,.42,1.),D=vec3(1.,.31,.85);" +
    "float f=fract(x);f=f*f*(3.-2.*f);return x<1.?mix(A,B,f):x<2.?mix(B,C,f):x<3.?mix(C,D,f):mix(D,A,f);}";
  function quad(gl) {
    var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    return b;
  }
  function onVisible(el, cb) {
    if (!("IntersectionObserver" in window)) { cb(true); return; }
    new IntersectionObserver(function (e) { cb(e[e.length - 1].isIntersecting); }, { rootMargin: "80px" }).observe(el);
  }

  /* ---------------- 1. background ---------------- */
  var BG_FS = PREC + "uniform vec2 R;uniform float T,S;" + PAL +
    "float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}" +
    "float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
    "float fbm(vec2 p){float v=0.,a=.5;mat2 M=mat2(.8,.6,-.6,.8);for(int i=0;i<4;i++){v+=a*n(p);p=M*p*2.03+11.7;a*=.5;}return v;}" +
    "void main(){vec2 uv=(gl_FragCoord.xy-.5*R)/R.y;float t=T*.035;vec2 p=uv*1.3+vec2(0.,S);" +
    "vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t*.8));" +
    "vec2 r=vec2(fbm(p+2.6*q+vec2(1.7,9.2)+t*.6),fbm(p+2.6*q+vec2(8.3,2.8)-t*.5));" +
    "float f=fbm(p+2.4*r);" +
    /* plasma hue through the warp, contour lines with a slight split per colour channel */
    "vec3 film=pal(f*1.6+.7*length(q)-.3*r.x+t*.2);" +
    "float line=1.-smoothstep(0.,.07,abs(fract(f*17.)-.5));" +
    "float edge=1.-smoothstep(0.,.05,abs(fract(f*17.+.09)-.5));" + /* a thin second line in the next hue: oil-film shimmer */
    "float glow=smoothstep(.42,.95,f);" +
    "vec3 bg=vec3(.043,.043,.047);vec3 col=bg+film*glow*glow*.24+line*film*(.06+.3*glow)+edge*pal(f*1.6+.7*length(q)+.28+t*.2)*(.03+.12*glow);" +
    "float vg=1.-smoothstep(.15,1.2,length((uv-vec2(.35,.25))*vec2(.75,1.)));col=mix(bg,col,.3+.7*vg);" +
    "col+=(h(gl_FragCoord.xy+fract(T*7.))-.5)/255.;gl_FragColor=vec4(col,1.);}";

  function background() {
    var host = document.querySelector(".aura");
    if (!host) return;
    var cv = document.createElement("canvas");
    var gl = ctx(cv);
    if (!gl) { st.bg = "no webgl"; return; }
    var prog, buf;
    try { prog = program(gl, QUAD_VS, BG_FS); buf = quad(gl); } catch (e) { st.bg = "shader: " + e.message; return; }
    st.bg = "running";
    host.appendChild(cv);
    var scale = small ? 0.4 : 0.5, fps = small ? 24 : 30, w = 0, h = 0, t0 = performance.now(), last = 0, raf = 0, slow = 0;
    function size(force) {
      var W = Math.round(innerWidth * scale), H = Math.round(innerHeight * scale);
      /* phones resize the viewport as the address bar slides; the canvas just stretches unless the change is big */
      if (!force && W === w && Math.abs(H - h) < h * 0.2) return false;
      w = cv.width = W; h = cv.height = H; gl.viewport(0, 0, w, h); return true;
    }
    function draw(now) {
      gl.useProgram(prog.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(prog.u.R, w, h);
      gl.uniform1f(prog.u.T, ((now - t0) / 1000) % 3600);
      gl.uniform1f(prog.u.S, (window.scrollY || 0) * 0.00025);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function loop(now) {
      raf = requestAnimationFrame(loop);
      var dt = now - last;
      if (dt < 1000 / fps - 2) return;
      last = now;
      var a = performance.now(); draw(now);
      /* if a frame keeps costing too much, draw fewer pixels */
      if (performance.now() - a > 12 && ++slow > 20 && scale > 0.26) { scale -= 0.08; slow = 0; size(true); }
    }
    size(true); draw(performance.now());
    host.classList.add("on");
    var resizeT;
    addEventListener("resize", function () { clearTimeout(resizeT); resizeT = setTimeout(function () { if (size(false)) draw(performance.now()); }, 150); }, { passive: true });
    if (reduce) return;
    function run(on) { cancelAnimationFrame(raf); raf = 0; if (on) raf = requestAnimationFrame(loop); }
    document.addEventListener("visibilitychange", function () { run(!document.hidden); });
    cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); run(false); host.classList.remove("on"); });
    run(!document.hidden);
  }

  /* ---------------- 2. hero: one flow-line engine, a system per page ----------------
     Every page draws the same way: a few thousand particles leave hairline streaks (each
     frame draws the segment from where a particle was to where it is), the streaks fade in
     place, and a last pass adds a little chromatic dispersion. Only the physics differs:
       orbit    the figure-eight three-body orbit, with its path traced faintly (hdslave)
       vortex   sixteen point vortices on a ring, kicked by a 16-step sequence (not on a page now)
       pads     a 4x4 lattice of attracting pads that fire bursts on a drum pattern (hdslaveOS)
       pool     the same 16 pads drawn as water, with each pad a raised square of water (DriftOS, SP-16)
     The page picks one with data-system on the figure, and each system brings its own look (LOOKS). */
  var LINE_VS = "attribute vec4 p;uniform vec2 S;uniform mat2 M;uniform float Z;uniform vec3 A,B,C,D;varying vec3 c;" +
    "void main(){gl_Position=vec4((M*p.xy)*S,0.,1.);gl_PointSize=Z;" +
    "float w=fract(p.z/4.)*4.;" +
    "c=(w<1.?mix(A,B,w):w<2.?mix(B,C,w-1.):w<3.?mix(C,D,w-2.):mix(D,A,w-3.))*p.w;}";
  var LINE_FS = PREC + "varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}";
  /* markers: a soft dot, a rounded square for the pads, or (Q 2) a soft rounded mound of water for the water pads */
  var MARK_FS = PREC + "uniform float Q;varying vec3 c;void main(){vec2 d=abs(gl_PointCoord-.5);" +
    "if(Q>1.5){d*=d;float r=sqrt(sqrt(dot(d,d)));gl_FragColor=vec4(c*(1.-smoothstep(.22,.5,r)),1.);return;}" +
    "float r=Q>.5?max(d.x,d.y):length(d);gl_FragColor=vec4(c*(1.-smoothstep(.2,.5,r))*(Q>.5?.6+.4*smoothstep(.3,.42,r):1.),1.);}";
  var DECAY_FS = PREC + "uniform float K;void main(){gl_FragColor=vec4(K,K,K,0.);}";
  /* Each page has its own look over the same engine (LOOKS below): this pass is the long-exposure
     one, with a little chromatic dispersion toward the edges */
  var OUT2_FS = PREC + "uniform sampler2D P;varying vec2 v;void main(){vec2 d=v-.5;vec2 o=d*dot(d,d)*.07;" +
    "vec3 c=vec3(texture2D(P,v+o).r,texture2D(P,v).g,texture2D(P,v-o).b);c=1.-exp(-c*1.8);" +
    "gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}";
  /* water: the particles are drawn as soft dots into a half-size picture, which this pass reads as the
     height of a water surface. Five reads give the slope (for the light and the sheen at the edges) and the
     curvature (bright where the surface would focus light, as caustics do). A few sine ripples move on top. */
  var OUT_WATER_FS = PREC + "uniform sampler2D P;uniform vec2 TX;uniform float T;varying vec2 v;" +
    "vec3 s(vec2 o){return texture2D(P,v+o*TX).rgb;}float L(vec3 c){return c.r+c.g+c.b;}" +
    "void main(){vec3 c0=s(vec2(0.));float h=L(c0),a1=L(s(vec2(1.5,0.))),a0=L(s(vec2(-1.5,0.))),b1=L(s(vec2(0.,1.5))),b0=L(s(vec2(0.,-1.5)));" +
    "float d=1.-exp(-h*1.6),lap=a1+a0+b1+b0-4.*h;" +
    "vec2 w=v*vec2(TX.y/TX.x,1.)*11.;" +
    "vec2 rp=vec2(sin(w.y*1.7+T*1.3)+sin((w.x+w.y)*1.1-T*.9),cos(w.x*1.5-T*1.1)+sin((w.x-w.y)*1.3+T*.7))*.04;" +
    "vec3 n=normalize(vec3((a0-a1)*1.1+rp.x*d,(b0-b1)*1.1+rp.y*d,.42));" +
    "vec3 Lg=normalize(vec3(-.45,.55,.7));float sp=pow(max(dot(reflect(-Lg,n),vec3(0.,0.,1.)),0.),56.);" +
    "float fr=pow(1.-n.z,2.5),ca=clamp(-lap*1.8,0.,1.);" +
    "vec3 tint=c0*(3./max(h,1e-3));" +
    "vec3 col=mix(vec3(.004,.06,.09),mix(vec3(.07,.55,.72),tint*.6,.3),d)+ca*vec3(.5,1.,.92)*(.35+d)+fr*vec3(.3,.7,.85)+sp*vec3(1.,1.,.96)*1.2;" +
    "float a=clamp(smoothstep(.015,.3,d)+sp,0.,1.);gl_FragColor=vec4(col*a,a);}";
  /* DriftOS pool: the same height-field water as above, filling a rounded-square pool. Under it, a slow
     nebula of aqua, violet and magenta flows (four warps of a sin field), with a moving web of caustics on
     top (two layers of a warped sin grid). Both are seen through the surface, so the pads and splashes bend
     them. A few motes twinkle as they drift up. The pads are soft mounds of water; the edge fades out. */
  var OUT_POOL_FS = PREC + "uniform sampler2D P;uniform vec2 TX;uniform float T;varying vec2 v;" +
    "vec3 s(vec2 o){return texture2D(P,v+o*TX).rgb;}float L(vec3 c){return c.r+c.g+c.b;}" +
    "float cw(vec2 p,float t){for(int i=0;i<3;i++){float f=float(i);vec2 o=p;" +
    "p+=.5*vec2(sin(o.y*1.1+t*(.4+.1*f)+f),sin(o.x*1.2-t*(.35+.1*f)+2.*f));}" +
    "return pow(max(0.,1.-abs(sin(p.x)*sin(p.y))*2.2),6.);}" +
    "vec3 hue(float t){return mix(vec3(.1,.85,.95),vec3(.55,.3,1.),t);}" +
    "void main(){vec2 q=(v-.5)*vec2(TX.y/TX.x,1.),w=q*9.,e=q*q;float r=sqrt(sqrt(dot(e,e)));" +
    "if(r>.5){gl_FragColor=vec4(0.);return;}" + /* outside the pool: skip the work */
    "vec3 c0=s(vec2(0.));float h=L(c0),a1=L(s(vec2(1.5,0.))),a0=L(s(vec2(-1.5,0.))),b1=L(s(vec2(0.,1.5))),b0=L(s(vec2(0.,-1.5)));" +
    "float d=1.-exp(-h*1.4),lap=a1+a0+b1+b0-4.*h;" +
    "vec2 rp=vec2(sin(w.y*1.3+T*.9)+sin((w.x+w.y)*.9-T*.7),cos(w.x*1.2-T*.8)+sin((w.x-w.y)*1.1+T*.6))*.03;" +
    "vec3 n=normalize(vec3(vec2(a0-a1,b0-b1)*1.1+rp*(.4+d),.42));" +
    "vec2 f=q*12.+n.xy*(.12+.9*d);float k=cw(f,T)*.75+cw(f*1.6+vec2(3.1,1.7),T*1.3)*.35;" +
    "vec2 p=q*6.+n.xy*.35;for(int i=0;i<4;i++){float g=float(i);vec2 o=p;" +
    "p+=.7*vec2(sin(o.y*1.4+T*.23+g*1.3),sin(o.x*1.2-T*.19+g*2.1));}" +
    "float nb=.5+.5*sin(p.x*1.3+p.y*.9),fl=.5+.5*sin(p.x*.9-p.y*1.4+T*.3);fl*=fl*fl;" +
    "vec3 deep=vec3(0.,.025,.05)+(hue(nb)*(1.-fl*.4)+vec3(1.,.35,.85)*(fl*.4*nb))*(.06+.75*fl)*(1.-smoothstep(.05,.5,r));" +
    "vec3 cc=hue(nb)*.55,col=deep+k*cc*(1.-.6*smoothstep(.2,.5,r));" +
    "vec3 body=vec3(.0325,.2925,.39)+c0*(.7875/max(h,1e-3));" +
    "col=mix(col,body*.8+deep*.6+k*cc*.7,d*.7);" +
    "col+=clamp(-lap*1.8,0.,1.)*vec3(.5,1.,.92)*(.3+d);" +
    "col+=pow(1.-n.z,2.5)*vec3(.3,.7,.85)*(.3+d);" +
    "vec3 Lg=normalize(vec3(-.45,.55,.7));col+=pow(max(dot(reflect(-Lg,n),vec3(0.,0.,1.)),0.),64.)*vec3(1.,1.,.95)*(.15+d);" +
    "vec2 m=vec2(q.x*40.+sin(q.y*5.+T*.3)*.8,q.y*40.+T*.4),mc=floor(m),mo=m-mc-.5;" +
    "float hh=fract(sin(dot(mc,vec2(12.9898,78.233)))*43758.5453),st=max(0.,1.-length(mo)*2.2);" +
    "col+=step(.965,hh)*st*st*(.5+.5*sin(T*2.3+hh*60.))*vec3(.75,.9,1.)*1.4*(1.-smoothstep(.25,.45,r));" +
    "float a=1.-smoothstep(.36,.5,r);gl_FragColor=vec4(col*a,a);}";
  /* LED panel: the picture is drawn at low resolution, then each pixel lights one square LED with a dark gap,
     in five brightness steps, and the unlit LEDs stay faintly visible */
  var OUT_LCD_FS = PREC + "uniform sampler2D P;uniform vec2 G;varying vec2 v;" +
    "void main(){vec2 g=v*G;vec3 c=texture2D(P,(floor(g)+.5)/G).rgb;c=1.-exp(-c*2.2);c=floor(c*5.+.35)/5.;" +
    "vec2 f=abs(fract(g)-.5);float led=1.-smoothstep(.3,.42,max(f.x,f.y));" +
    "vec3 col=(c+vec3(.06,.035,.03))*led;gl_FragColor=vec4(col,max(col.r,max(col.g,col.b)));}";
  /* the three looks: palette (four colours round the hue wheel), how particles are drawn, how fast trails fade,
     the faint guide drawing's strength, and the final pass */
  var LOOKS = {
    /* hdslave: long-exposure hairline streaks in the full acid palette */
    streak: { pal: [.77, .93, .13, .25, .94, 1, .61, .42, 1, 1, .31, .85], draw: "lines", keep: 0.991, guide: 0.0058, gain: 1, out: "disp",
      rgb: ["197,238,34", "64,240,255", "156,107,255", "255,79,216"] },
    /* DriftOS: a lit water surface, aqua and ice with a touch of lime, at half resolution */
    water: { pal: [.25, .94, 1, .6, .95, 1, .77, .93, .13, .16, .6, .86], draw: "dots", dot: 20, keep: 0.94, guide: 0, gain: 0.16, out: "water", scale: 0.5, markers: false,
      rgb: ["64,240,255", "153,242,255", "197,238,34", "41,153,219"] },
    /* DriftOS: hdslaveOS's 16 pads as water in a lit, glowing pool (OUT_POOL_FS). pad is each pad's size in world units, drawn as a
       raised rounded square of water that swells when the pad fires; padGain scales how much water it holds */
    pool: { pal: [.25, .94, 1, .6, .95, 1, .77, .93, .13, .85, .45, 1], draw: "dots", dot: 18, keep: 0.9, guide: 0, gain: 0.045, out: "pool", scale: 0.5,
      pad: 0.32, padGain: 0.12, rgb: ["64,240,255", "153,242,255", "197,238,34", "216,115,255"] },
    /* hdslaveOS: a warm LED dot-matrix panel, amber to red to magenta, like a drum machine's display */
    lcd: { pal: [1, .62, .12, 1, .3, .16, 1, .31, .85, 1, .86, .5], draw: "lines", keep: 0.86, guide: 0.012, gain: 0.5, out: "lcd", cell: 7,
      rgb: ["255,158,31", "255,77,41", "255,79,216", "255,219,128"] }
  };

  function rnd() { return Math.random(); }
  /* a closed polyline as guide segments: x0, y0, x1, y1, hue per segment */
  function loop(pts, hue) {
    var out = [], n = pts.length / 2;
    for (var i = 0; i < n; i++) { var j = (i + 1) % n; out.push(pts[2 * i], pts[2 * i + 1], pts[2 * j], pts[2 * j + 1], hue(i / n)); }
    return out;
  }
  function gauss() { return (rnd() + rnd() + rnd() - 1.5) * 1.15; }

  /* Each system owns its physics. Shared particle state: x, y (now), ox, oy (last frame),
     vx, vy, life, hue (0..4 round the palette), lum. step(dt) moves everything; markers(out)
     writes its fixed points as x, y, hue, lum. */
  var SYSTEMS = {
    orbit: function (P) {
      var EPS2 = 0.012, ESC2 = 2.4 * 2.4, T = 6.32591398;
      var X1 = [0.97000436, -0.24308753], V3 = [-0.93240737, -0.86473146];
      var bx = new Float64Array(6), bv = new Float64Array(6), ab = new Float64Array(6), simT = 0;
      function bodies0() {
        bx.set([X1[0], X1[1], -X1[0], -X1[1], 0, 0]);
        bv.set([-V3[0] / 2, -V3[1] / 2, -V3[0] / 2, -V3[1] / 2, V3[0], V3[1]]);
      }
      function accB() {
        ab.fill(0);
        for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if (i !== j) {
          var dx = bx[2 * j] - bx[2 * i], dy = bx[2 * j + 1] - bx[2 * i + 1], r2 = dx * dx + dy * dy, k = 1 / (r2 * Math.sqrt(r2));
          ab[2 * i] += dx * k; ab[2 * i + 1] += dy * k;
        }
      }
      function stepBodies(dt) {
        accB(); for (var i = 0; i < 6; i++) bv[i] += ab[i] * dt / 2;
        for (i = 0; i < 6; i++) bx[i] += bv[i] * dt;
        accB(); for (i = 0; i < 6; i++) bv[i] += ab[i] * dt / 2;
      }
      /* the figure-eight itself, sampled once */
      bodies0(); var pts = [];
      for (var s = 0, ds = T / 2400; s < 2400; s++) { stepBodies(ds); if (s % 8 === 0) pts.push(bx[0], bx[1]); }
      bodies0();
      var guide = loop(pts, function (u) { return 1.1 + 2 * u; });
      function spawn(i) {
        var x, y, vx, vy;
        if (rnd() < 0.45) {
          var r = 0.35 + 1.2 * Math.pow(rnd(), 0.8), th = rnd() * 6.2832;
          var vc = Math.sqrt(3 / r) * (0.7 + 0.3 * rnd()) * (rnd() < 0.8 ? 1 : -1);
          x = r * Math.cos(th); y = r * Math.sin(th); vx = -Math.sin(th) * vc; vy = Math.cos(th) * vc;
        } else {
          var j = (rnd() * 3) | 0;
          x = bx[2 * j] + gauss() * 0.08; y = bx[2 * j + 1] + gauss() * 0.08;
          vx = bv[2 * j] + gauss() * 0.35; vy = bv[2 * j + 1] + gauss() * 0.35;
        }
        P.put(i, x, y, vx, vy, 4 + 10 * rnd());
      }
      return {
        name: "Figure-eight three-body orbit", look: "streak", half: 1.7, rate: 0.36, h: 0.0045, spin: 0.012, spawn: spawn, guide: guide,
        step: function (dt) {
          stepBodies(dt); simT += dt; if (simT >= T) { simT -= T; bodies0(); }
          var b0x = bx[0], b0y = bx[1], b1x = bx[2], b1y = bx[3], b2x = bx[4], b2y = bx[5];
          var X = P.x, Y = P.y, VX = P.vx, VY = P.vy, L = P.life, H = P.hue, n = P.n, m = P.mass, mx = P.mx, my = P.my;
          for (var i = 0; i < n; i++) {
            var x = X[i], y = Y[i], dx, dy, r0, r1, r2, k, ax = 0, ay = 0;
            dx = b0x - x; dy = b0y - y; r0 = dx * dx + dy * dy + EPS2; k = 1 / (r0 * Math.sqrt(r0)); ax += dx * k; ay += dy * k;
            dx = b1x - x; dy = b1y - y; r1 = dx * dx + dy * dy + EPS2; k = 1 / (r1 * Math.sqrt(r1)); ax += dx * k; ay += dy * k;
            dx = b2x - x; dy = b2y - y; r2 = dx * dx + dy * dy + EPS2; k = 1 / (r2 * Math.sqrt(r2)); ax += dx * k; ay += dy * k;
            if (m > 0.01) { dx = mx - x; dy = my - y; var rm = dx * dx + dy * dy + 0.03; k = m / (rm * Math.sqrt(rm)); ax += dx * k; ay += dy * k; }
            var vx = VX[i] + ax * dt, vy = VY[i] + ay * dt;
            X[i] = x + vx * dt; Y[i] = y + vy * dt; VX[i] = vx; VY[i] = vy;
            /* colour follows whichever body holds the particle: lime, cyan, magenta */
            var w0 = 1 / (r0 * r0 + 0.002), w1 = 1 / (r1 * r1 + 0.002), w2 = 1 / (r2 * r2 + 0.002);
            H[i] = (w1 * 1.1 + w2 * 3) / (w0 + w1 + w2);
            L[i] -= dt;
            if (x * x + y * y > ESC2 || vx * vx + vy * vy > 81 || L[i] < 0) spawn(i);
          }
        },
        markers: function (o) {
          for (var j = 0; j < 3; j++) { o[4 * j] = bx[2 * j]; o[4 * j + 1] = bx[2 * j + 1]; o[4 * j + 2] = [0, 1.1, 3][j]; o[4 * j + 3] = 1; }
          return 3;
        },
        lum: function (i) { var vx = P.vx[i], vy = P.vy[i]; return 0.55 + 0.25 * Math.min(Math.sqrt(vx * vx + vy * vy), 4); }
      };
    },

    vortex: function (P) {
      /* sixteen point vortices on a ring, alternating spin, so neighbours pair into dipoles that
         shed filaments; each one is kicked on its step of a 16-step pattern at 124 BPM */
      var NV = 16, R = 0.92, D2 = 0.009, STEP = 60 / 124 / 4, ACC = [1, 0, 0, 0.5, 0, 0, 1, 0, 0, 0.5, 0, 0, 1, 0, 0.7, 0];
      var vx = new Float32Array(NV), vy = new Float32Array(NV), g = new Float32Array(NV), kick = new Float32Array(NV), t = 0, cur = -1;
      for (var k = 0; k < NV; k++) { var a = k / NV * 6.2832; vx[k] = R * Math.cos(a); vy[k] = R * Math.sin(a); }
      var ring = [], inner = [];
      for (k = 0; k < 128; k++) { var b = k / 128 * 6.2832; ring.push(R * Math.cos(b), R * Math.sin(b)); inner.push(R * 0.5 * Math.cos(b), R * 0.5 * Math.sin(b)); }
      var guide = loop(ring, function (u) { return u * 4 + 2; }).concat(loop(inner, function (u) { return u * 4 + 2; }));
      for (k = 0; k < NV; k++) { var c0 = Math.cos(k / NV * 6.2832), s0 = Math.sin(k / NV * 6.2832); guide.push(c0 * R * 0.5, s0 * R * 0.5, c0 * R * 1.08, s0 * R * 1.08, (k / NV + 0.5) * 4 % 4); }
      function spawn(i) {
        var r = Math.sqrt(rnd()) * 1.35, th = rnd() * 6.2832;
        P.put(i, r * Math.cos(th), r * Math.sin(th), 0, 0, 2.5 + 6 * rnd());
      }
      return {
        name: "16-step vortex ring", look: "water", half: 1.45, rate: 1, h: 1 / 120, spin: -0.02, spawn: spawn, guide: guide,
        step: function (dt) {
          t += dt;
          var s = Math.floor(t / STEP) % 16;
          if (s !== cur) { cur = s; kick[s] = 0.5 + 0.9 * ACC[s]; }
          for (k = 0; k < NV; k++) { kick[k] *= Math.exp(-dt * 3.2); g[k] = (k & 1 ? -1 : 1) * (0.05 + kick[k]) * 0.2; }
          var X = P.x, Y = P.y, VX = P.vx, VY = P.vy, L = P.life, H = P.hue, n = P.n, m = P.mass, mx = P.mx, my = P.my;
          for (var i = 0; i < n; i++) {
            var x = X[i], y = Y[i], ux = -y * 0.08, uy = x * 0.08;
            for (var j = 0; j < NV; j++) {
              var dx = x - vx[j], dy = y - vy[j], q = g[j] / (dx * dx + dy * dy + D2);
              ux -= dy * q; uy += dx * q;
            }
            if (m > 0.01) { var ex = x - mx, ey = y - my, qm = m * 0.25 / (ex * ex + ey * ey + 0.03); ux -= ey * qm; uy += ex * qm; }
            /* gentle pull back toward the ring keeps the flow inside the frame */
            var rr = Math.sqrt(x * x + y * y) + 1e-6, pull = (R - rr) * 0.22;
            ux += x / rr * pull; uy += y / rr * pull;
            X[i] = x + ux * dt; Y[i] = y + uy * dt; VX[i] = ux; VY[i] = uy;
            var ang = Math.atan2(y, x) / 6.2832 + 0.5;
            H[i] = ang * 4;
            L[i] -= dt;
            if (L[i] < 0 || rr > 1.6) spawn(i);
          }
        },
        markers: function (o) {
          for (var j = 0; j < NV; j++) {
            o[4 * j] = vx[j]; o[4 * j + 1] = vy[j]; o[4 * j + 2] = (j / NV + 0.5) * 4 % 4;
            o[4 * j + 3] = 0.25 + 1.1 * Math.min(1, kick[j]);
          }
          return NV;
        },
        lum: function (i) { var a = P.vx[i], b = P.vy[i]; return 0.45 + 0.9 * Math.min(Math.sqrt(a * a + b * b), 1.2); }
      };
    },

    pads: function (P, o) {
      /* sixteen pads in a 4x4 grid, each a soft attractor; a drum pattern fires them, and a
         fired pad throws a ring of particles that curves through the lattice */
      var SW = (o && o.swirl) || 0, sg = new Float32Array(16), G = 0.56, EPS2 = 0.05, STEP = 60 / 124 / 4, px = new Float32Array(16), py = new Float32Array(16), hit = new Float32Array(16);
      /* pad numbers 0..15, bottom-left first, as on an MPC: a kick, a snare, hats and a few fills */
      var PAT = [[0, 12], [10], [2], [10, 7], [0, 5], [10], [2, 13], [10], [0, 15], [10, 9], [2], [10, 6], [0, 4], [10, 14], [2, 1], [10, 11]];
      for (var k = 0; k < 16; k++) { px[k] = ((k & 3) - 1.5) * G; py[k] = ((k >> 2) - 1.5) * G; sg[k] = ((k ^ (k >> 2)) & 1) ? SW : -SW; }
      var t = 0, cur = -1, next = 0, guide = [], E = 0.15, Z = 2 * G;
      for (k = 0; k < 16; k++) {
        var cx = px[k], cy = py[k], hh = k / 4;
        guide.push(cx - E, cy - E, cx + E, cy - E, hh, cx + E, cy - E, cx + E, cy + E, hh, cx + E, cy + E, cx - E, cy + E, hh, cx - E, cy + E, cx - E, cy - E, hh);
      }
      for (k = 0; k < 4; k++) { var u = (k - 1.5) * G; guide.push(-Z, u, Z, u, k, u, -Z, u, Z, k + 0.5); }
      function spawn(i) {
        var j = (rnd() * 16) | 0, a = rnd() * 6.2832, sp = 0.25 + 0.35 * rnd();
        P.put(i, px[j] + Math.cos(a) * 0.05, py[j] + Math.sin(a) * 0.05, Math.cos(a) * sp - Math.sin(a) * 0.3, Math.sin(a) * sp + Math.cos(a) * 0.3, 2 + 5 * rnd());
        P.hue[i] = j / 4;
      }
      function burst(j, count) {
        for (var c = 0; c < count; c++) {
          var i = next; next = (next + 1) % P.n;
          var a = c / count * 6.2832 + rnd() * 0.05, sp = 1.2 + 0.5 * rnd();
          P.put(i, px[j], py[j], Math.cos(a) * sp, Math.sin(a) * sp, 1.6 + 1.6 * rnd());
          P.hue[i] = j / 4;
        }
      }
      return {
        name: "4x4 pad lattice", look: "lcd", half: 1.45, rate: 1, h: 1 / 120, spin: 0.008, spawn: spawn, square: true, guide: guide,
        step: function (dt) {
          t += dt;
          var s = Math.floor(t / STEP) % 16;
          if (s !== cur) { cur = s; var hs = PAT[s]; for (var q = 0; q < hs.length; q++) { hit[hs[q]] = 1; burst(hs[q], Math.max(24, P.n / 90 | 0)); } }
          for (k = 0; k < 16; k++) hit[k] *= Math.exp(-dt * 5);
          var X = P.x, Y = P.y, VX = P.vx, VY = P.vy, L = P.life, n = P.n, m = P.mass, mx = P.mx, my = P.my, drag = Math.exp(-dt * 0.35);
          for (var i = 0; i < n; i++) {
            var x = X[i], y = Y[i], ax = 0, ay = 0;
            for (var j = 0; j < 16; j++) {
              var dx = px[j] - x, dy = py[j] - y, r2 = dx * dx + dy * dy + EPS2, kk = (0.05 - 0.4 * hit[j]) / (r2 * Math.sqrt(r2)), ks = sg[j] / r2;
              ax += dx * kk - dy * ks; ay += dy * kk + dx * ks;
            }
            if (m > 0.01) { dx = mx - x; dy = my - y; r2 = dx * dx + dy * dy + 0.03; kk = m * 0.4 / (r2 * Math.sqrt(r2)); ax += dx * kk; ay += dy * kk; }
            var vx = (VX[i] + ax * dt) * drag, vy = (VY[i] + ay * dt) * drag;
            X[i] = x + vx * dt; Y[i] = y + vy * dt; VX[i] = vx; VY[i] = vy;
            L[i] -= dt;
            if (L[i] < 0 || x * x > 2.6 || y * y > 2.6 || vx * vx + vy * vy > 36) spawn(i);
          }
        },
        markers: function (o) {
          for (var j = 0; j < 16; j++) { o[4 * j] = px[j]; o[4 * j + 1] = py[j]; o[4 * j + 2] = j / 4; o[4 * j + 3] = 0.22 + 1.2 * hit[j]; }
          return 16;
        },
        lum: function (i) { var a = P.vx[i], b = P.vy[i]; return 0.4 + 0.5 * Math.min(Math.sqrt(a * a + b * b), 2); }
      };
    }
  };

  /* DriftOS: the hdslaveOS pads, as water */
  /* the pads swirl gently, neighbours in opposite directions, so the splashes curl between them */
  SYSTEMS.pool = function (P) { var s = SYSTEMS.pads(P, { swirl: 0.04 }); s.name = "16 water pads"; s.look = "pool"; s.spin = 0; s.view = 0; return s; };

  function particles(N) {
    var P = { n: N, x: new Float32Array(N), y: new Float32Array(N), ox: new Float32Array(N), oy: new Float32Array(N),
      vx: new Float32Array(N), vy: new Float32Array(N), life: new Float32Array(N), hue: new Float32Array(N),
      fresh: new Uint8Array(N), mass: 0, mx: 0, my: 0 };
    P.put = function (i, x, y, vx, vy, life) { P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy; P.life[i] = life; P.fresh[i] = 1; };
    return P;
  }

  /* run a system without drawing: used by the tests and to warm up before the first frame */
  function simulate(sys, P, seconds) {
    var n = Math.max(1, Math.ceil(seconds * sys.rate / sys.h)), dt = seconds * sys.rate / n;
    for (var k = 0; k < n; k++) sys.step(dt);
  }

  function hero() {
    var fig = document.querySelector(".orbit");
    if (!fig) return;
    var make = SYSTEMS[fig.getAttribute("data-system")] || SYSTEMS.orbit;
    var cap = fig.querySelector(".orbit-n");
    var cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    var gl = ctx(cv);
    var N = small ? 2400 : 6000;
    var P = particles(N), sys = make(P), look = LOOKS[sys.look] || LOOKS.streak;
    for (var i = 0; i < N; i++) sys.spawn(i);
    simulate(sys, P, 1.5);
    P.ox.set(P.x); P.oy.set(P.y); P.fresh.fill(0);
    if (!gl) { st.orbit = "no webgl"; still2d(fig, cv, sys, P, cap, look); return; }
    var ln, mk, dc, out, qb;
    try { ln = program(gl, LINE_VS, LINE_FS, "p"); mk = program(gl, LINE_VS, MARK_FS, "p"); dc = program(gl, QUAD_VS, DECAY_FS); out = program(gl, QUAD_VS, look.out === "pool" ? OUT_POOL_FS : look.out === "water" ? OUT_WATER_FS : look.out === "lcd" ? OUT_LCD_FS : OUT2_FS); qb = quad(gl); }
    catch (e) { st.orbit = "shader: " + e.message; return; }
    fig.appendChild(cv);

    var active = N, verts = new Float32Array(N * 8), mbuf = new Float32Array(16 * 4), pathBuf = null;
    var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW);
    var maxPt = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64;
    var mb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mb); gl.bufferData(gl.ARRAY_BUFFER, mbuf.byteLength, gl.DYNAMIC_DRAW);
    if (sys.guide) {
      /* the faint hairline drawing under the streaks; steady because it is redrawn every frame */
      var gs = sys.guide, ns = gs.length / 5, pv = new Float32Array(ns * 8);
      for (i = 0; i < ns; i++) {
        pv.set([gs[5 * i], gs[5 * i + 1], gs[5 * i + 4], look.guide, gs[5 * i + 2], gs[5 * i + 3], gs[5 * i + 4], look.guide], 8 * i);
      }
      pathBuf = { b: gl.createBuffer(), n: ns * 2 };
      gl.bindBuffer(gl.ARRAY_BUFFER, pathBuf.b); gl.bufferData(gl.ARRAY_BUFFER, pv, gl.STATIC_DRAW);
    }
    var W = 0, H = 0, FW = 0, FH = 0, cell = 1, tex = null, fbo = null, bright = 0.1, dpr = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5), view = sys.view != null ? sys.view : -0.35;
    function size() {
      var r = cv.getBoundingClientRect(), w = Math.max(64, Math.round(r.width * dpr)), h = Math.max(64, Math.round(r.height * dpr));
      if (w === W && h === H) return;
      W = cv.width = w; H = cv.height = h;
      /* the LED look draws into a small picture, one pixel per LED */
      cell = look.cell ? Math.max(4, Math.round(look.cell * dpr)) : 1;
      FW = Math.ceil(W / cell * (look.scale || 1)); FH = Math.ceil(H / cell * (look.scale || 1));
      if (!tex) { tex = gl.createTexture(); fbo = gl.createFramebuffer(); }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      var filt = cell > 1 ? gl.NEAREST : gl.LINEAR; /* the water's half-size picture is smoothed when stretched */
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      /* streaks read the same on any screen: fewer pixels per particle means brighter strokes */
      bright = look.gain * Math.min(0.2, 0.075 * Math.sqrt((FW * FH) / (active * 9)));
    }
    function pack() {
      var X = P.x, Y = P.y, OX = P.ox, OY = P.oy, Hh = P.hue, F = P.fresh;
      for (var i = 0; i < active; i++) {
        var o = 8 * i, l = bright * sys.lum(i), h = Hh[i];
        if (F[i]) { OX[i] = X[i]; OY[i] = Y[i]; F[i] = 0; }
        /* the tail end is dimmer, so each streak tapers in the direction it came from */
        verts[o] = OX[i]; verts[o + 1] = OY[i]; verts[o + 2] = h; verts[o + 3] = l * 0.25;
        verts[o + 4] = X[i]; verts[o + 5] = Y[i]; verts[o + 6] = h; verts[o + 7] = l;
        OX[i] = X[i]; OY[i] = Y[i];
      }
    }
    function colours(pr) { var q = look.pal; gl.uniform3f(pr.u.A, q[0], q[1], q[2]); gl.uniform3f(pr.u.B, q[3], q[4], q[5]); gl.uniform3f(pr.u.C, q[6], q[7], q[8]); gl.uniform3f(pr.u.D, q[9], q[10], q[11]); }
    function attrib(buf) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); }
    function render() {
      var aspect = W / H, sx = 1 / sys.half, sy = sx * aspect;
      if (aspect > 1) { sy = 1 / sys.half; sx = sy / aspect; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, FW, FH);
      /* fade in place with blending, no texture read: dst*0.94^(1/7) then minus one step so it reaches black */
      gl.enable(gl.BLEND);
      gl.useProgram(dc.p); gl.uniform1f(dc.u.K, 1.0 / 255);
      gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT); gl.blendFuncSeparate(gl.ONE, gl.CONSTANT_COLOR, gl.ZERO, gl.ONE);
      gl.blendColor(look.keep, look.keep, look.keep, 1);
      attrib(qb); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
      var c = Math.cos(view), s = Math.sin(view);
      gl.useProgram(ln.p); colours(ln);
      gl.uniformMatrix2fv(ln.u.M, false, [c, s, -s, c]); gl.uniform2f(ln.u.S, sx, sy); gl.uniform1f(ln.u.Z, 1);
      if (pathBuf && look.guide) { attrib(pathBuf.b); gl.drawArrays(gl.LINES, 0, pathBuf.n); }
      attrib(vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts.subarray(0, active * 8));
      if (look.draw === "dots") {
        /* each particle as a soft dot where it is now: the second vertex of its streak */
        gl.useProgram(mk.p); colours(mk);
        gl.uniformMatrix2fv(mk.u.M, false, [c, s, -s, c]); gl.uniform2f(mk.u.S, sx, sy); gl.uniform1f(mk.u.Z, (look.dot || 2.6) * dpr * (look.scale || 1)); gl.uniform1f(mk.u.Q, 0);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 16); gl.drawArrays(gl.POINTS, 0, active);
      } else gl.drawArrays(gl.LINES, 0, active * 2);
      var nm = look.markers === false ? 0 : sys.markers(mbuf);
      if (look.pad) for (var j = 0; j < nm; j++) mbuf[4 * j + 3] *= look.padGain;
      gl.useProgram(mk.p); colours(mk);
      gl.uniformMatrix2fv(mk.u.M, false, [c, s, -s, c]); gl.uniform2f(mk.u.S, sx, sy);
      gl.uniform1f(mk.u.Z, look.pad ? Math.min(maxPt, look.pad * sx * FW / 2) : cell > 1 ? 3 : (sys.square ? 9 : 5) * dpr); gl.uniform1f(mk.u.Q, look.pad ? 2 : sys.square ? 1 : 0);
      attrib(mb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mbuf.subarray(0, nm * 4)); gl.drawArrays(gl.POINTS, 0, nm);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.useProgram(out.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(out.u.P, 0);
      if (out.u.TX) gl.uniform2f(out.u.TX, 1 / FW, 1 / FH);
      if (out.u.G) gl.uniform2f(out.u.G, FW, FH);
      if (out.u.T) gl.uniform1f(out.u.T, (performance.now() / 1000) % 3600);
      attrib(qb); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function advance(real) {
      var simDt = real * sys.rate, n = Math.max(1, Math.ceil(simDt / sys.h)), dt = simDt / n;
      P.mass += ((P.to || 0) - P.mass) * Math.min(1, real * 3);
      var keep = P.n; P.n = active;
      for (var k = 0; k < n; k++) sys.step(dt);
      P.n = keep;
      view += real * sys.spin;
    }
    function label() { if (cap) cap.textContent = active.toLocaleString("en-US") + " particles · live"; }

    /* pointer: a gentle extra mass, or vortex, under the cursor or finger */
    function toWorld(e) {
      var r = cv.getBoundingClientRect(), aspect = r.width / r.height;
      var ux = ((e.clientX - r.left) / r.width) * 2 - 1, uy = 1 - ((e.clientY - r.top) / r.height) * 2;
      var hx = sys.half, hy = sys.half; if (aspect > 1) hx *= aspect; else hy /= aspect;
      var wx = ux * hx, wy = uy * hy, c = Math.cos(-view), s = Math.sin(-view);
      P.mx = c * wx - s * wy; P.my = s * wx + c * wy; P.to = 0.9;
    }
    fig.addEventListener("pointermove", toWorld, { passive: true });
    fig.addEventListener("pointerdown", toWorld, { passive: true });
    fig.addEventListener("pointerleave", function () { P.to = 0; }, { passive: true });
    fig.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") P.to = 0; }, { passive: true });

    if (reduce) {
      /* one still picture, drawn from a short run, then nothing moves */
      size(); for (var f = 0; f < 90; f++) { advance(1 / 60); pack(); render(); }
      fig.classList.add("live"); st.orbit = "reduced motion"; if (cap) cap.textContent = "still";
      return;
    }
    st.orbit = "running";
    var raf = 0, last = 0, visible = false, frames = 0, costly = 0;
    function loop(now) {
      raf = requestAnimationFrame(loop);
      var real = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now;
      var t0 = performance.now();
      size(); advance(real); pack(); render();
      if (++frames === 30) fig.classList.add("live");
      /* a slow device gets fewer particles, then fewer pixels */
      if (performance.now() - t0 > 12 || real > 0.024) costly++; else costly = Math.max(0, costly - 1);
      if (costly > 45) {
        costly = 0;
        if (active > 1200) { active = Math.round(active * 0.7); W = 0; }
        else if (dpr > 1) { dpr = 1; W = 0; }
        label();
      }
    }
    function run() {
      cancelAnimationFrame(raf); raf = 0; last = 0;
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    }
    label();
    onVisible(fig, function (v) { visible = v; run(); });
    document.addEventListener("visibilitychange", run);
    cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); visible = false; run(); fig.classList.remove("live"); if (cap) cap.textContent = "still"; });
  }

  /* no WebGL: the same streaks, drawn once on a 2D canvas */
  function still2d(fig, cv, sys, P, cap, look) {
    var c2 = cv.getContext("2d");
    if (!c2) return;
    fig.appendChild(cv);
    var r = cv.getBoundingClientRect(), W = cv.width = Math.max(64, Math.round(r.width)), H = cv.height = Math.max(64, Math.round(r.height));
    var sc = Math.min(W, H) / 2 / sys.half, cx = W / 2, cy = H / 2, cs = Math.cos(-0.35), sn = Math.sin(-0.35);
    var pal = look.rgb;
    c2.fillStyle = "#000"; c2.fillRect(0, 0, W, H); c2.globalCompositeOperation = "lighter"; c2.lineWidth = 1;
    var gs = sys.guide || [];
    for (var g = 0; g < gs.length; g += 5) {
      c2.strokeStyle = "rgba(" + pal[Math.round(gs[g + 4]) & 3] + ",.22)"; c2.beginPath();
      c2.moveTo(cx + (cs * gs[g] - sn * gs[g + 1]) * sc, cy - (sn * gs[g] + cs * gs[g + 1]) * sc);
      c2.lineTo(cx + (cs * gs[g + 2] - sn * gs[g + 3]) * sc, cy - (sn * gs[g + 2] + cs * gs[g + 3]) * sc); c2.stroke();
    }
    for (var f = 0; f < 60; f++) {
      P.ox.set(P.x); P.oy.set(P.y);
      simulate(sys, P, 1 / 60);
      for (var i = 0; i < P.n; i += 2) {
        if (P.fresh[i]) { P.fresh[i] = 0; continue; }
        c2.strokeStyle = "rgba(" + pal[Math.round(P.hue[i]) & 3] + ",.08)";
        c2.beginPath();
        c2.moveTo(cx + (cs * P.ox[i] - sn * P.oy[i]) * sc, cy - (sn * P.ox[i] + cs * P.oy[i]) * sc);
        c2.lineTo(cx + (cs * P.x[i] - sn * P.y[i]) * sc, cy - (sn * P.x[i] + cs * P.y[i]) * sc);
        c2.stroke();
      }
    }
    fig.classList.add("live"); if (cap) cap.textContent = "still";
  }

  if (window.__fxTest) { window.__fxTest = { SYSTEMS: SYSTEMS, particles: particles, simulate: simulate }; return; }
  function start() {
    try { background(); } catch (e) { st.bg = "error: " + e.message; }
    try { hero(); } catch (e) { st.orbit = "error: " + e.message; }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
