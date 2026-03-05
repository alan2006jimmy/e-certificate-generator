(() => {
  // Simple Balatro-like canvas component (vanilla JS)
  class Balatro {
    constructor(container, opts = {}) {
      this.container = container;
      this.isRotate = opts.isRotate || false;
      this.mouseInteraction = opts.mouseInteraction || false;
      this.pixelFilter = Number(opts.pixelFilter) || 300;
      this.colors = opts.colors || ['#252222', '#006BB4', '#28aec3'];

      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d');
      this.container.appendChild(this.canvas);
      this.particles = [];
      this.width = 0;
      this.height = 0;
      this.angle = 0;
      this.mouse = { x: 0, y: 0 };
      this.offset = { x: 0, y: 0 };

      this._resize = this._resize.bind(this);
      this._frame = this._frame.bind(this);
      this._onMove = this._onMove.bind(this);

      window.addEventListener('resize', this._resize);
      if (this.mouseInteraction) {
        window.addEventListener('mousemove', this._onMove);
      }

      this._resize();
      this._initParticles();
      requestAnimationFrame(this._frame);
    }

    _onMove(e) {
      const rect = this.container.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    }

    _resize() {
      this.width = this.container.clientWidth || 600;
      this.height = Math.max(140, Math.floor(this.width * 0.22));
      this.canvas.width = this.width * devicePixelRatio;
      this.canvas.height = this.height * devicePixelRatio;
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
      this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      this._initParticles();
    }

    _initParticles() {
      this.particles.length = 0;
      const count = Math.max(30, Math.min(600, Math.floor(this.pixelFilter / 10)));
      for (let i = 0; i < count; i++) {
        const size = 2 + Math.random() * 6;
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * Math.min(this.width, this.height) * 0.5;
        const cx = this.width / 2 + Math.cos(angle) * radius;
        const cy = this.height / 2 + Math.sin(angle) * radius;
        const color = this.colors[i % this.colors.length];
        const speed = 0.2 + Math.random() * 0.8;
        this.particles.push({ x: cx, y: cy, ox: cx, oy: cy, angle, radius, size, color, speed });
      }
    }

    _frame() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      // update offset based on mouse
      if (this.mouseInteraction) {
        const tx = (this.mouse.x - this.width / 2) * 0.03;
        const ty = (this.mouse.y - this.height / 2) * 0.03;
        this.offset.x += (tx - this.offset.x) * 0.08;
        this.offset.y += (ty - this.offset.y) * 0.08;
      }

      if (this.isRotate) this.angle += 0.003;

      ctx.save();
      ctx.translate(this.width / 2 + this.offset.x, this.height / 2 + this.offset.y);
      if (this.isRotate) ctx.rotate(this.angle);
      ctx.translate(-this.width / 2 - this.offset.x, -this.height / 2 - this.offset.y);

      for (let p of this.particles) {
        p.angle += 0.002 * p.speed;
        const nx = this.width / 2 + Math.cos(p.angle) * p.radius + Math.sin(p.angle * 1.2) * 6;
        const ny = this.height / 2 + Math.sin(p.angle) * p.radius + Math.cos(p.angle * 1.3) * 4;

        // slight float toward original
        p.x += (nx - p.x) * 0.06;
        p.y += (ny - p.y) * 0.06;

        ctx.beginPath();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.9;
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      requestAnimationFrame(this._frame);
    }

    updateOptions(opts = {}) {
      if (typeof opts.isRotate !== 'undefined') this.isRotate = opts.isRotate;
      if (typeof opts.mouseInteraction !== 'undefined') {
        if (!this.mouseInteraction && opts.mouseInteraction) window.addEventListener('mousemove', this._onMove);
        if (this.mouseInteraction && !opts.mouseInteraction) window.removeEventListener('mousemove', this._onMove);
        this.mouseInteraction = opts.mouseInteraction;
      }
      if (typeof opts.pixelFilter !== 'undefined') this.pixelFilter = Number(opts.pixelFilter) || this.pixelFilter;
      if (opts.colors && Array.isArray(opts.colors)) this.colors = opts.colors;
      this._initParticles();
    }
  }

  // Expose class globally and auto-initialize any #balatro elements
  window.Balatro = Balatro;
  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('balatro');
    if (!el) return;
    const opts = {
      isRotate: el.dataset.isRotate === 'true',
      mouseInteraction: el.dataset.mouseInteraction === 'true',
      pixelFilter: Number(el.dataset.pixelFilter) || 300,
      colors: [el.dataset.color1 || '#252222', el.dataset.color2 || '#006BB4', el.dataset.color3 || '#28aec3']
    };
    window.balatroInstance = new Balatro(el, opts);
  });
})();
