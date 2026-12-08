// Brasas flutuando sobre o castelo da tela inicial.
export function startEmbers() {
  const c = document.getElementById('embers'), x = c.getContext('2d');
  let W = 0, H = 0, run = true;
  const resize = () => { W = c.width = innerWidth; H = c.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  const mk = init => ({ x: Math.random() * W, y: init ? Math.random() * H : H + 10, r: Math.random() * 2 + 0.6, v: Math.random() * 22 + 10, s: Math.random() * 6.28, a: Math.random() * 0.6 + 0.3 });
  const P = Array.from({ length: 80 }, () => mk(true));
  let last = performance.now();
  (function frame(now) {
    if (!run) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    x.clearRect(0, 0, W, H);
    for (const p of P) {
      p.y -= p.v * dt; p.s += dt * 2; p.x += Math.sin(p.s) * 12 * dt;
      if (p.y < -10) Object.assign(p, mk(false));
      x.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(p.s * 3));
      x.fillStyle = '#ffb84a'; x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill();
    }
    requestAnimationFrame(frame);
  })(last);
  return () => { run = false; removeEventListener('resize', resize); };
}
