/* hdslave.github.io visuals, no libraries.
   1. A fixed background shader: domain-warped noise drawn as thin iridescent contour lines,
      rendered at a fraction of screen size and capped at 30 frames a second.
   2. The hero: test particles falling through the gravity of three equal masses on the
      figure-eight orbit (Chenciner and Montgomery, 2000), with feedback trails and a little
      chromatic dispersion. Physics runs on the CPU, drawing on the GPU.
   Both stop when the tab is hidden, the hero stops when it is off screen, and with reduced
   motion the background draws one still frame and the hero keeps its still picture. */
(function () {
  "use strict";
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

  /* ---------------- 2. hero: figure-eight three-body orbit ---------------- */
  var FB_FS = PREC + "uniform sampler2D P;uniform float Z,A,D,K;varying vec2 v;" +
    "void main(){vec2 d=v-.5;d.x*=K;float c=cos(A),s=sin(A);d=mat2(c,-s,s,c)*d/Z;d.x/=K;" +
    "vec3 col=texture2D(P,d+.5).rgb;col=mix(col,col.gbr,.003);" + /* old light slowly drifts in hue */
    "gl_FragColor=vec4(max(col*D-.6/255.,0.),1.);}";
  var PT_VS = "attribute vec4 p;uniform vec2 S;uniform mat2 M;uniform float Z;varying vec3 c;" +
    "void main(){gl_Position=vec4((M*p.xy)*S,0.,1.);gl_PointSize=Z;" +
    "vec3 A=vec3(.77,.93,.13),B=vec3(.25,.94,1.),C=vec3(1.,.31,.85);float w=p.z;" +
    "c=(w<1.?mix(A,B,w):mix(B,C,w-1.))*p.w;}";
  var PT_FS = PREC + "varying vec3 c;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(c*(1.-smoothstep(.15,.5,r)),1.);}";
  var OUT_FS = PREC + "uniform sampler2D P;varying vec2 v;void main(){vec2 d=v-.5;vec2 o=d*dot(d,d)*.06;" +
    "vec3 c=vec3(texture2D(P,v+o).r,texture2D(P,v).g,texture2D(P,v-o).b);c=1.-exp(-c*1.7);" +
    "gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}";
  /* data-look="refined" (the home page only). The same output with two changes: a soft five-tap blur, 1.5 texels
     wide (T is the trail texture's texel size), takes the hard edge off each particle; and one gain for all three
     channels keeps the bright cores in their colour, where the original curve washes them out to white. */
  var OUT_FS_REFINED = PREC + "uniform sampler2D P;uniform vec2 T;varying vec2 v;void main(){vec2 d=v-.5;vec2 o=d*dot(d,d)*.06;" +
    "vec2 x=vec2(T.x*1.5,0.),y=vec2(0.,T.y*1.5);" +
    "vec3 c=vec3(" +
    "(2.*texture2D(P,v+o).r+texture2D(P,v+o+x).r+texture2D(P,v+o-x).r+texture2D(P,v+o+y).r+texture2D(P,v+o-y).r)/6.," +
    "(2.*texture2D(P,v).g+texture2D(P,v+x).g+texture2D(P,v-x).g+texture2D(P,v+y).g+texture2D(P,v-y).g)/6.," +
    "(2.*texture2D(P,v-o).b+texture2D(P,v-o+x).b+texture2D(P,v-o-x).b+texture2D(P,v-o+y).b+texture2D(P,v-o-y).b)/6.);" +
    "float m=max(c.r,max(c.g,c.b));c*=(1.-exp(-m*1.7))/max(m,1e-6);" +
    "gl_FragColor=vec4(c,max(c.r,max(c.g,c.b)));}";

  function orbit() {
    var fig = document.querySelector(".orbit");
    if (!fig) return;
    var cap = fig.querySelector(".orbit-n");
    var refined = fig.getAttribute("data-look") === "refined"; /* the home page's look, see OUT_FS_REFINED */
    if (reduce) { st.orbit = "reduced motion"; if (cap) cap.textContent = "still"; return; }
    var cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    var gl = ctx(cv);
    if (!gl) { st.orbit = "no webgl"; return; }
    var fb, pt, out, qb;
    try { fb = program(gl, QUAD_VS, FB_FS); pt = program(gl, PT_VS, PT_FS, "p"); out = program(gl, QUAD_VS, refined ? OUT_FS_REFINED : OUT_FS); qb = quad(gl); } catch (e) { st.orbit = "shader: " + e.message; return; }
    st.orbit = "running";
    fig.appendChild(cv);

    /* --- physics: G = 1, three unit masses, softened test particles --- */
    var N = small ? 2600 : 7000, active = N;
    var EPS2 = 0.012, HALF = 1.7, ESC2 = 2.4 * 2.4, T = 6.32591398;
    var X1 = [0.97000436, -0.24308753], V3 = [-0.93240737, -0.86473146];
    var bx = new Float64Array(6), bv = new Float64Array(6), simT = 0;
    function bodies0() {
      bx.set([X1[0], X1[1], -X1[0], -X1[1], 0, 0]);
      bv.set([-V3[0] / 2, -V3[1] / 2, -V3[0] / 2, -V3[1] / 2, V3[0], V3[1]]);
    }
    function accB(a) {
      a.fill(0);
      for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if (i !== j) {
        var dx = bx[2 * j] - bx[2 * i], dy = bx[2 * j + 1] - bx[2 * i + 1], r2 = dx * dx + dy * dy, k = 1 / (r2 * Math.sqrt(r2));
        a[2 * i] += dx * k; a[2 * i + 1] += dy * k;
      }
    }
    var ab = new Float64Array(6);
    function stepBodies(dt) { /* leapfrog keeps the orbit together */
      accB(ab); for (var i = 0; i < 6; i++) bv[i] += ab[i] * dt / 2;
      for (i = 0; i < 6; i++) bx[i] += bv[i] * dt;
      accB(ab); for (i = 0; i < 6; i++) bv[i] += ab[i] * dt / 2;
    }
    bodies0();
    var px = new Float32Array(N * 2), pv = new Float32Array(N * 2), life = new Float32Array(N);
    var gpu = new Float32Array((N + 3) * 4);
    function spawn(i) {
      var x, y, vx, vy;
      if (Math.random() < 0.45) { /* a loose orbit round the whole system */
        var r = 0.35 + 1.2 * Math.pow(Math.random(), 0.8), th = Math.random() * 6.2832;
        var vc = Math.sqrt(3 / r) * (0.7 + 0.3 * Math.random()) * (Math.random() < 0.8 ? 1 : -1);
        x = r * Math.cos(th); y = r * Math.sin(th); vx = -Math.sin(th) * vc; vy = Math.cos(th) * vc;
      } else { /* shed from one of the bodies */
        var j = (Math.random() * 3) | 0, g = function () { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.4; };
        x = bx[2 * j] + g() * 0.08; y = bx[2 * j + 1] + g() * 0.08;
        vx = bv[2 * j] + g() * 0.35; vy = bv[2 * j + 1] + g() * 0.35;
      }
      px[2 * i] = x; px[2 * i + 1] = y; pv[2 * i] = vx; pv[2 * i + 1] = vy; life[i] = 4 + 10 * Math.random();
    }
    for (var i = 0; i < N; i++) spawn(i);

    var mx = 0, my = 0, mass = 0, massTo = 0, view = -0.35;
    function stepParticles(dt) {
      var b0x = bx[0], b0y = bx[1], b1x = bx[2], b1y = bx[3], b2x = bx[4], b2y = bx[5];
      for (var i = 0; i < active; i++) {
        var x = px[2 * i], y = px[2 * i + 1], ax = 0, ay = 0, dx, dy, r2, k;
        dx = b0x - x; dy = b0y - y; r2 = dx * dx + dy * dy + EPS2; k = 1 / (r2 * Math.sqrt(r2)); ax += dx * k; ay += dy * k;
        dx = b1x - x; dy = b1y - y; r2 = dx * dx + dy * dy + EPS2; k = 1 / (r2 * Math.sqrt(r2)); ax += dx * k; ay += dy * k;
        dx = b2x - x; dy = b2y - y; r2 = dx * dx + dy * dy + EPS2; k = 1 / (r2 * Math.sqrt(r2)); ax += dx * k; ay += dy * k;
        if (mass > 0.01) { dx = mx - x; dy = my - y; r2 = dx * dx + dy * dy + 0.03; k = mass / (r2 * Math.sqrt(r2)); ax += dx * k; ay += dy * k; }
        var vx = pv[2 * i] + ax * dt, vy = pv[2 * i + 1] + ay * dt;
        x += vx * dt; y += vy * dt;
        pv[2 * i] = vx; pv[2 * i + 1] = vy; px[2 * i] = x; px[2 * i + 1] = y;
        life[i] -= dt;
        if (x * x + y * y > ESC2 || vx * vx + vy * vy > 81 || life[i] < 0) spawn(i);
      }
    }
    function pack() {
      var b0x = bx[0], b0y = bx[1], b1x = bx[2], b1y = bx[3], b2x = bx[4], b2y = bx[5];
      for (var i = 0; i < active; i++) {
        var x = px[2 * i], y = px[2 * i + 1], o = 4 * i;
        /* colour: blend of the three bodies' colours, weighted by closeness; brightness by speed */
        var d0 = (b0x - x) * (b0x - x) + (b0y - y) * (b0y - y) + EPS2,
            d1 = (b1x - x) * (b1x - x) + (b1y - y) * (b1y - y) + EPS2,
            d2 = (b2x - x) * (b2x - x) + (b2y - y) * (b2y - y) + EPS2;
        var w0 = 1 / (d0 * d0 + 0.002), w1 = 1 / (d1 * d1 + 0.002), w2 = 1 / (d2 * d2 + 0.002);
        var sp = Math.sqrt(pv[2 * i] * pv[2 * i] + pv[2 * i + 1] * pv[2 * i + 1]);
        gpu[o] = x; gpu[o + 1] = y; gpu[o + 2] = (w1 + 2 * w2) / (w0 + w1 + w2); gpu[o + 3] = bright * (0.55 + 0.25 * Math.min(sp, 4));
      }
      for (var j = 0; j < 3; j++) { var q = 4 * (active + j); gpu[q] = bx[2 * j]; gpu[q + 1] = bx[2 * j + 1]; gpu[q + 2] = j; gpu[q + 3] = 1; }
    }

    /* --- GPU: two trail targets, ping-pong --- */
    var pbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pbuf); gl.bufferData(gl.ARRAY_BUFFER, gpu.byteLength, gl.DYNAMIC_DRAW);
    var W = 0, H = 0, tex = [], fbo = [], cur = 0, bright = 0.1, dpr = Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5);
    function target(i) {
      if (!tex[i]) { tex[i] = gl.createTexture(); fbo[i] = gl.createFramebuffer(); }
      gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[i]);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[i], 0);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    function size() {
      var r = cv.getBoundingClientRect(), w = Math.max(64, Math.round(r.width * dpr)), h = Math.max(64, Math.round(r.height * dpr));
      if (w === W && h === H) return;
      W = cv.width = w; H = cv.height = h; target(0); target(1);
      /* dots read as the same size on any screen; fewer, brighter dots on small canvases */
      bright = Math.min(0.16, 0.06 * Math.sqrt((W * H) / (active * 9)));
    }
    function drawQuad() { gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    function render() {
      var aspect = W / H, sx = 1 / HALF, sy = sx * aspect;
      if (aspect > 1) { sy = 1 / HALF; sx = sy / aspect; }
      var nxt = 1 - cur;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[nxt]); gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.useProgram(fb.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
      gl.uniform1i(fb.u.P, 0); gl.uniform1f(fb.u.Z, 1.0006); gl.uniform1f(fb.u.A, 0.0005); gl.uniform1f(fb.u.D, 0.993); gl.uniform1f(fb.u.K, aspect);
      drawQuad();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(pt.p);
      var c = Math.cos(view), s = Math.sin(view);
      gl.uniformMatrix2fv(pt.u.M, false, [c, s, -s, c]); gl.uniform2f(pt.u.S, sx, sy);
      gl.bindBuffer(gl.ARRAY_BUFFER, pbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, gpu.subarray(0, (active + 3) * 4));
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(pt.u.Z, Math.max(1, 1.6 * dpr)); gl.drawArrays(gl.POINTS, 0, active);
      gl.uniform1f(pt.u.Z, 5 * dpr); gl.drawArrays(gl.POINTS, active, 3);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      gl.useProgram(out.p); gl.bindTexture(gl.TEXTURE_2D, tex[nxt]); gl.uniform1i(out.u.P, 0);
      if (refined) gl.uniform2f(out.u.T, 1 / W, 1 / H);
      drawQuad();
      cur = nxt;
    }

    /* --- pointer: a fourth, gentle mass under the cursor or finger --- */
    function toWorld(e) {
      var r = cv.getBoundingClientRect(), aspect = r.width / r.height;
      var ux = ((e.clientX - r.left) / r.width) * 2 - 1, uy = 1 - ((e.clientY - r.top) / r.height) * 2;
      var hx = HALF, hy = HALF; if (aspect > 1) hx = HALF * aspect; else hy = HALF / aspect;
      var wx = ux * hx, wy = uy * hy, c = Math.cos(-view), s = Math.sin(-view);
      mx = c * wx - s * wy; my = s * wx + c * wy; massTo = 0.9;
    }
    fig.addEventListener("pointermove", toWorld, { passive: true });
    fig.addEventListener("pointerdown", toWorld, { passive: true });
    fig.addEventListener("pointerleave", function () { massTo = 0; }, { passive: true });
    fig.addEventListener("pointerup", function (e) { if (e.pointerType !== "mouse") massTo = 0; }, { passive: true });

    /* --- loop --- */
    var raf = 0, last = 0, visible = false, frames = 0, costly = 0, RATE = 0.36; /* one orbit in about 18 s */
    function loop(now) {
      raf = requestAnimationFrame(loop);
      var real = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now;
      var t0 = performance.now();
      size();
      var simDt = real * RATE, n = Math.max(1, Math.ceil(simDt / 0.0045)), dt = simDt / n;
      mass += (massTo - mass) * Math.min(1, real * 3);
      for (var k = 0; k < n; k++) {
        stepBodies(dt); simT += dt;
        if (simT >= T) { simT -= T; bodies0(); } /* restart each period so rounding never builds up */
        stepParticles(dt);
      }
      view += real * 0.012;
      pack(); render();
      if (++frames === 40) fig.classList.add("live");
      /* a slow device gets fewer particles, then fewer pixels */
      if (performance.now() - t0 > 14 || real > 0.024) costly++; else costly = Math.max(0, costly - 1);
      if (costly > 45) {
        costly = 0;
        if (active > 1400) { active = Math.round(active * 0.7); size(); W = 0; }
        else if (dpr > 1) { dpr = 1; W = 0; }
        if (cap) cap.textContent = active.toLocaleString("en-US") + " test particles · live";
      }
    }
    function run() {
      cancelAnimationFrame(raf); raf = 0; last = 0;
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    }
    if (cap) cap.textContent = active.toLocaleString("en-US") + " test particles · live";
    onVisible(fig, function (v) { visible = v; run(); });
    document.addEventListener("visibilitychange", run);
    cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); visible = false; run(); fig.classList.remove("live"); if (cap) cap.textContent = "still"; });
  }

  function start() {
    try { background(); } catch (e) { st.bg = "error: " + e.message; }
    try { orbit(); } catch (e) { st.orbit = "error: " + e.message; }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
