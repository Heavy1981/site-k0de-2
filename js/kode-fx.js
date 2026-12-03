/* køde — efeitos visuais do site
 * 1) Hero: nuvem de partículas com bokeh (WebGL) + símbolo ø em cromo 3D
 * 2) Site inteiro: rastro de partículas seguindo o cursor
 * Respeita prefers-reduced-motion e cai fora sem WebGL.
 */
import * as THREE from 'three';
import { RoomEnvironment } from '/vendor/three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from '/vendor/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from '/vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three/examples/jsm/postprocessing/OutputPass.js';

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BRAND = [['#4B7BFF', .46], ['#8FAEFF', .18], ['#b8c8d8', .16], ['#8899aa', .08], ['#f0f4f8', .07], ['#818cf8', .05]];

/* ─────────────────────── 1) CENA DE FUNDO (página inteira) ───────────────────────
   Canvas fixo atrás de todo o conteúdo. A rolagem vira uma viagem da câmera
   pela nuvem; as partículas "dão a volta" em profundidade (wrap no shader),
   então a nuvem nunca acaba, por mais longa que seja a página.
   Trocar de seção (menu ou rolagem rápida) gera um "salto": a câmera acelera
   e o desfoque/brilho sobem por um instante. */
function pageScene() {
  const hero = document.querySelector('.hero');
  const old = document.getElementById('heroCanvas');
  if (old) old.remove();                                     // rede de pontos antiga sai
  const canvas = document.createElement('canvas');
  canvas.id = 'fxScene'; canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block;pointer-events:none;z-index:-1';
  document.body.prepend(canvas);
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { canvas.remove(); return; }
  const narrowQ = () => innerWidth < 760;
  const DPR = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const CAM_Z0 = 9;
  camera.position.set(0, 0, CAM_Z0);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .5, .45, .78);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* Partículas bokeh: cada ponto calcula seu "círculo de confusão"
     (distância até o foco). Fora de foco = disco maior, mais fraco e com
     borda clara, como numa lente. Mistura aditiva acende as nuvens. */
  const SPAN = 40;                                            // profundidade de um "ciclo" da nuvem
  const COUNT = narrowQ() ? 4500 : 11000;
  const pos = new Float32Array(COUNT * 3), col = new Float32Array(COUNT * 3), size = new Float32Array(COUNT), seed = new Float32Array(COUNT);
  const pal = BRAND.map(([h, w]) => [new THREE.Color(h), w]);
  const pick = () => { let r = Math.random(), a = 0; for (const [c, w] of pal) { a += w; if (r <= a) return c; } return pal[0][0]; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // aglomerados ao longo da viagem, preferindo as laterais (o centro é onde fica o texto)
  const clusters = [];
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    clusters.push({ c: [side * (3.2 + Math.random() * 3), (Math.random() - .5) * 6, -i * (SPAN / 16) + 4], s: [1 + Math.random(), 1.4 + Math.random() * 1.6, 1.2 + Math.random()], n: .7 / 16 });
  }
  clusters.push({ c: [0, 2.6, -2], s: [2.4, .9, 1.4], n: .06 });           // halo acima do símbolo no hero
  let k = 0;
  for (const cl of clusters) {
    const n = Math.floor(COUNT * cl.n);
    for (let i = 0; i < n && k < COUNT; i++, k++) {
      pos[k * 3] = cl.c[0] + gauss() * cl.s[0]; pos[k * 3 + 1] = cl.c[1] + gauss() * cl.s[1]; pos[k * 3 + 2] = cl.c[2] + gauss() * cl.s[2];
      const c = pick(); col.set([c.r, c.g, c.b], k * 3);
      size[k] = Math.pow(Math.random(), 3) * 1.6 + .25; seed[k] = Math.random() * 100;
    }
  }
  for (; k < COUNT; k++) {                                    // poeira esparsa em todo o volume
    pos.set([(Math.random() - .5) * 26, (Math.random() - .5) * 16, 4 - Math.random() * SPAN], k * 3);
    const c = pick(); col.set([c.r, c.g, c.b], k * 3); size[k] = .3; seed[k] = Math.random() * 100;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);   // wrap no shader: nunca recortar
  const pmat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: {
      uTime: { value: 0 }, uFocus: { value: 9 }, uAperture: { value: 1 }, uScale: { value: 450 }, uFade: { value: 1 },
      uCamZ: { value: CAM_Z0 }, uSpan: { value: SPAN }, uHero: { value: 1 }, uBoost: { value: 0 },
      uMouse: { value: new THREE.Vector3(99, 99, 0) }
    },
    vertexShader: `
      attribute float aSize; attribute float aSeed;
      uniform float uTime,uFocus,uAperture,uScale,uCamZ,uSpan,uHero,uBoost; uniform vec3 uMouse;
      varying vec3 vColor; varying float vAlpha; varying float vCoc;
      void main(){
        vec3 p=position;
        // wrap em profundidade: a nuvem acompanha a câmera e se repete
        float front=uCamZ-1.5;
        p.z=front-mod(front-p.z,uSpan);
        p.x+=sin(uTime*.12+aSeed)*.18; p.y+=cos(uTime*.10+aSeed*1.3)*.22; p.z+=sin(uTime*.08+aSeed*.7)*.15;
        // o cursor empurra a poeira próxima do plano de foco
        vec2 d=p.xy-uMouse.xy; float md=length(d);
        p.xy+=normalize(d+1e-4)*uMouse.z*.6*exp(-md*md*1.8)*smoothstep(4.,0.,abs(p.z-(uCamZ-uFocus)));
        vec4 mv=modelViewMatrix*vec4(p,1.);
        float dist=-mv.z;
        float coc=abs(dist-uFocus)*(uAperture+uBoost*1.4)/dist;
        gl_PointSize=clamp((aSize*.06+coc*.55)*uScale/dist,1.,90.);
        vAlpha=clamp(1.6/(1.+coc*9.),.03,1.)*smoothstep(.2,2.,dist);
        // some suavemente ao "nascer" no fundo e ao passar pela câmera
        vAlpha*=smoothstep(uSpan,uSpan-6.,dist)*smoothstep(.6,2.2,dist);
        vCoc=clamp(coc*4.,0.,1.);
        vColor=color*(1.+uBoost*.6);
        gl_Position=projectionMatrix*mv;
        // no hero, a coluna central (texto) fica quase limpa; nas outras seções, mais calma
        vec2 sp=gl_Position.xy/gl_Position.w;
        float col=smoothstep(.72,.42,abs(sp.x));
        float heroMask=smoothstep(-.95,-.7,sp.y)*smoothstep(.62,.4,sp.y)*.85;
        float txt=col*mix(.55,heroMask,uHero);
        vAlpha*=1.-txt;
        vAlpha*=mix(1.,.35,smoothstep(8.,22.,dist));
      }`,
    fragmentShader: `
      uniform float uFade;
      varying vec3 vColor; varying float vAlpha; varying float vCoc;
      void main(){
        float d=length(gl_PointCoord-.5);
        if(d>.5) discard;
        float disc=smoothstep(.5,.5-mix(.25,.05,vCoc),d);
        float rim=smoothstep(.28,.48,d)*vCoc*.6;
        float core=exp(-d*d*28.)*(1.-vCoc);
        float a=(disc*(.55+rim)+core)*vAlpha*uFade;
        gl_FragColor=vec4(vColor*a,a);
      }`
  });
  const particles = new THREE.Points(pg, pmat);
  particles.frustumCulled = false;
  scene.add(particles);

  // símbolo ø em cromo iridescente — vive no hero
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xdfe6ff, metalness: 1, roughness: .16, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 520], clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.4 });
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(new THREE.TorusGeometry(.62, .15, 48, 128), chrome));
  const bar = new THREE.Mesh(new RoundedBoxGeometry(.16, 1.75, .24, 5, .07), chrome); bar.rotation.z = -.62; obj.add(bar);
  scene.add(obj);
  const key = new THREE.PointLight(0x4B7BFF, 30, 12, 1.5); key.position.set(-2, 1.5, 2.5); scene.add(key);
  const fill = new THREE.PointLight(0xb8c8d8, 14, 12, 1.5); fill.position.set(2.5, -1, 2); scene.add(fill);

  // posiciona o símbolo acima do selo do hero (espaço reservado no CSS)
  let objY = 2, objScale = .6, heroH = innerHeight;
  function layout() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    pmat.uniforms.uScale.value = h * DPR * .5;
    if (!hero) return;
    heroH = hero.offsetHeight;
    const badge = hero.querySelector('.hero-content .badge') || hero.querySelector('.hero-content');
    const slot = narrowQ() ? 70 : 92;
    const sy = (badge.getBoundingClientRect().top + scrollY) - slot;   // centro do símbolo (px, topo da página)
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z0;
    objY = (0.5 - sy / h) * 2 * halfH;
    objScale = (slot * 2 * .82) / (1.9 * (h / (2 * halfH)));
  }
  addEventListener('resize', layout); layout();
  document.fonts && document.fonts.ready.then(layout);

  // mouse: inclina o símbolo e empurra a poeira próxima
  let mx = 0, my = 0, sx = 0, sy = 0, push = 0, lastMove = 0;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), ndc = new THREE.Vector2(), mw = new THREE.Vector3();
  addEventListener('pointermove', e => {
    mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5;
    ndc.set(mx * 2, -my * 2); ray.setFromCamera(ndc, camera);
    plane.constant = -(camera.position.z - pmat.uniforms.uFocus.value);
    ray.ray.intersectPlane(plane, mw);
    push = Math.min(1, push + .15); lastMove = performance.now();
  }, { passive: true });

  // "salto" ao trocar de seção pelo menu/âncoras
  let boost = 0, travel = scrollY, lastScroll = scrollY;
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href').length > 1) boost = 1;
  });

  const clock = new THREE.Clock();
  const UNITS_PER_SCREEN = 2.4;                               // quanto a câmera avança por tela rolada
  let running = false;
  function frame() {
    const t = REDUCE ? 0 : clock.getElapsedTime();
    // rolagem suavizada → viagem; velocidade alta também gera o "salto"
    const dy = scrollY - lastScroll; lastScroll = scrollY;
    travel += (scrollY - travel) * (REDUCE ? 1 : .08);
    boost = Math.max(boost * .94, Math.min(1, Math.abs(dy) / innerHeight * 3));
    const ph = Math.min(Math.max(scrollY / heroH, 0), 1.2);   // progresso dentro do hero
    sx += (mx - sx) * .035; sy += (my - sy) * .035;

    camera.position.z = CAM_Z0 - travel / innerHeight * UNITS_PER_SCREEN;
    camera.position.x = sx * .6; camera.position.y = -sy * .35;
    camera.lookAt(camera.position.x * .3, camera.position.y * .3, camera.position.z - 11);

    // o símbolo fica no hero: sobe e sai de cena ao rolar
    obj.visible = ph < 1.15;
    obj.scale.setScalar(objScale);
    obj.position.set(0, objY + ph * 3, 0);
    obj.rotation.set(sy * .3 + Math.sin(t * .3) * .05, sx * .6 + Math.sin(t * .25) * .3 + ph * .6, 0);

    const u = pmat.uniforms;
    u.uFocus.value = THREE.MathUtils.lerp(CAM_Z0, 10, Math.min(ph, 1));
    u.uCamZ.value = camera.position.z;
    u.uHero.value = 1 - Math.min(ph, 1);
    u.uTime.value = t;
    u.uFade.value = 1 - Math.min(ph, 1) * .35;
    u.uBoost.value = REDUCE ? 0 : boost;
    bloom.strength = .5 + boost * .35;
    if (performance.now() - lastMove > 120) push *= .94;
    u.uMouse.value.set(mw.x, mw.y, push);
    key.intensity = 28 + Math.sin(t * 1.1) * 4;
    composer.render();
    if (!REDUCE && !document.hidden) requestAnimationFrame(frame); else running = false;
  }
  const start = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
  if (REDUCE) { addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true }); frame(); }
  else start();
}

/* ─────────────────── 2) RASTRO DE PARTÍCULAS NO CURSOR ───────────────────
   Partículas nascem ao longo do caminho do mouse (interpoladas, sem falhas
   em movimentos rápidos), herdam parte da velocidade, sofrem arrasto,
   flutuam e apagam. Brilho somado ("lighter") e sprites pré-renderizados. */
function cursorTrail() {
  if (REDUCE || matchMedia('(hover: none)').matches) return;
  const c = document.createElement('canvas');
  c.id = 'fxTrail'; c.setAttribute('aria-hidden', 'true');
  c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9998;mix-blend-mode:screen';
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  const DPR = Math.min(devicePixelRatio, 2);
  const fit = () => { c.width = innerWidth * DPR; c.height = innerHeight * DPR; };
  fit(); addEventListener('resize', fit);
  const colors = [['#4B7BFF', .5], ['#8FAEFF', .22], ['#b8c8d8', .14], ['#f0f4f8', .08], ['#818cf8', .06]];
  const sprites = colors.map(([hex]) => {
    const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#fff'); r.addColorStop(.18, hex); r.addColorStop(.5, hex + '55'); r.addColorStop(1, hex + '00');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return s;
  });
  const pickC = () => { let r = Math.random(), a = 0; for (let i = 0; i < colors.length; i++) { a += colors[i][1]; if (r <= a) return i; } return 0; };
  const P = [], MAX = 1400;
  let lx = null, ly = null, lt = 0, running = false;
  function spawn(x, y, vx, vy) {
    if (P.length >= MAX) P.shift();
    const big = Math.random() < .12;
    P.push({
      x, y, vx: vx * .12 + (Math.random() - .5) * 1.4, vy: vy * .12 + (Math.random() - .5) * 1.4 - .25,
      life: 1, decay: big ? .009 + Math.random() * .008 : .011 + Math.random() * .02,
      s: big ? 16 + Math.random() * 20 : 3 + Math.random() * 8, a: big ? .3 : 1, ci: pickC(), ph: Math.random() * 6.28
    });
  }
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const x = e.clientX, y = e.clientY, t = performance.now();
    if (lx === null) { lx = x; ly = y; lt = t; }
    const dx = x - lx, dy = y - ly, dist = Math.hypot(dx, dy), dt = Math.max(16, t - lt);
    const n = Math.min(22, 2 + Math.floor(dist / 3));
    for (let i = 0; i < n; i++) { const f = i / n; spawn(lx + dx * f, ly + dy * f, dx / dt * 16, dy / dt * 16); }
    lx = x; ly = y; lt = t;
    if (!running) { running = true; requestAnimationFrame(tick); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { lx = null; });
  addEventListener('blur', () => { lx = null; });
  function tick() {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.vx *= .94; p.vy *= .94; p.vy -= .02; p.ph += .08;
      p.x += p.vx + Math.sin(p.ph) * .25; p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) { P.splice(i, 1); continue; }
      const s = p.s * (.4 + p.life * .6) * DPR;
      ctx.globalAlpha = p.a * p.life * p.life;
      ctx.drawImage(sprites[p.ci], p.x * DPR - s, p.y * DPR - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1;
    if (P.length) requestAnimationFrame(tick); else { running = false; ctx.clearRect(0, 0, c.width, c.height); }
  }
}

pageScene();
cursorTrail();
