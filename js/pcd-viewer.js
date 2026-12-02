import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { PCDLoader } from 'three/addons/PCDLoader.js';

/**
 * Visor de nubes de puntos .pcd (ASCII / binary / binary_compressed).
 * Se crea perezosamente y solo renderiza mientras está activo.
 */
export class PCDViewer {
  constructor(container, statsEl, loadingEl) {
    this.container = container;
    this.statsEl = statsEl;
    this.loadingEl = loadingEl;
    this.active = false;
    this.points = null;
    this.colorMode = 'rgb';

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
    this.camera.up.set(0, 0, 1); // ROS / R3LIVE: Z arriba
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.material = new THREE.PointsMaterial({ size: 0.02, vertexColors: true, sizeAttenuation: true });

    new ResizeObserver(() => this.resize()).observe(container);
    this._loop = this._loop.bind(this);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() { if (!this.active) { this.active = true; this.resize(); requestAnimationFrame(this._loop); } }
  stop() { this.active = false; }

  _loop() {
    if (!this.active) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._loop);
  }

  _showLoading(text, frac) {
    this.loadingEl.hidden = false;
    this.loadingEl.querySelector('.msg').textContent = text;
    if (frac != null) this.loadingEl.querySelector('.bar > div').style.width = `${(frac * 100).toFixed(0)}%`;
  }

  loadURL(url) {
    this._showLoading('Cargando nube de puntos…', 0);
    new PCDLoader().load(
      url,
      (pts) => this._setPoints(pts, url.split('/').pop()),
      (e) => e.total && this._showLoading(`Cargando… ${(e.loaded / 1e6).toFixed(1)} / ${(e.total / 1e6).toFixed(1)} MB`, e.loaded / e.total),
      (err) => this._showLoading(`Error al cargar: ${err.message || err}`)
    );
  }

  loadFile(file) {
    this._showLoading(`Leyendo ${file.name}…`, 0.5);
    file.arrayBuffer().then((buf) => {
      try { this._setPoints(new PCDLoader().parse(buf), file.name); }
      catch (err) { this._showLoading(`Archivo no válido: ${err.message}`); }
    });
  }

  _setPoints(pts, name) {
    if (this.points) { this.scene.remove(this.points); this.points.geometry.dispose(); }
    const geo = pts.geometry;
    geo.computeBoundingBox();
    const box = geo.boundingBox.clone();
    // Centro robusto (mediana): los mapas de LiDAR tienen puntos aislados muy lejanos.
    const p = geo.getAttribute('position');
    const step = Math.max(1, Math.floor(p.count / 50000));
    const xs = [], ys = [], zs = [];
    for (let i = 0; i < p.count; i += step) { xs.push(p.getX(i)); ys.push(p.getY(i)); zs.push(p.getZ(i)); }
    const q = (a, f) => { const s = Float32Array.from(a).sort(); return s[Math.floor(f * (s.length - 1))]; };
    const center = new THREE.Vector3(q(xs, 0.5), q(ys, 0.5), q(zs, 0.5));
    geo.translate(-center.x, -center.y, -center.z);
    geo.computeBoundingBox();
    // Radio que contiene al 90 % de los puntos en el plano horizontal.
    const d = xs.map((x, k) => Math.hypot(x - center.x, ys[k] - center.y));
    this.radius = Math.max(q(d, 0.9), 0.5);
    this.zLow = q(zs, 0.02) - center.z;
    this.zHigh = q(zs, 0.98) - center.z;

    // Guardamos el color RGB original para poder alternar modos de color.
    this.hasRGB = !!geo.getAttribute('color');
    if (this.hasRGB) geo.userData.rgb = geo.getAttribute('color').array.slice();

    this.points = new THREE.Points(geo, this.material);
    this.scene.add(this.points);
    this.setColorMode(this.hasRGB ? this.colorMode : 'height');
    this.resetView();

    const n = geo.getAttribute('position').count;
    const size = box.getSize(new THREE.Vector3());
    this.statsEl.textContent =
      `${name} · ${n.toLocaleString('es-MX')} puntos · ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} m`;
    this.loadingEl.hidden = true;
  }

  resetView() {
    if (!this.points) return;
    const r = this.radius;
    this.camera.position.set(r * 1.1, -r * 1.1, r * 0.9);
    this.controls.target.set(0, 0, 0);
    this.camera.near = r / 500; this.camera.far = r * 200;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  setPointSize(s) { this.material.size = s; }

  setColorMode(mode) {
    this.colorMode = mode;
    if (!this.points) return;
    const geo = this.points.geometry;
    const pos = geo.getAttribute('position');
    const n = pos.count;
    let col = geo.getAttribute('color');
    if (!col) { col = new THREE.BufferAttribute(new Float32Array(n * 3), 3); geo.setAttribute('color', col); }
    const c = col.array;

    if (mode === 'rgb' && geo.userData.rgb) {
      c.set(geo.userData.rgb);
    } else if (mode === 'height') {
      const min = { z: this.zLow }, max = { z: this.zHigh };
      const zr = (max.z - min.z) || 1;
      const tmp = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const t = Math.min(1, Math.max(0, (pos.getZ(i) - min.z) / zr));
        tmp.setHSL(0.66 - 0.66 * t, 0.85, 0.55); // azul (bajo) → rojo (alto)
        c[3 * i] = tmp.r; c[3 * i + 1] = tmp.g; c[3 * i + 2] = tmp.b;
      }
    } else {
      c.fill(0.92);
    }
    col.needsUpdate = true;
  }
}
