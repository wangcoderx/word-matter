(function () {
  "use strict";

  const TAU = Math.PI * 2;

  function unit(value, fallback) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(1, Math.max(0, parsed));
  }

  class MatterField {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.particles = [];
      this.width = 0;
      this.height = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.running = false;
      this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas.parentElement);
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(1, rect.width);
      this.height = Math.max(1, rect.height);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    pulse(type, origin, physics) {
      const center = origin || { x: this.width / 2, y: this.height * 0.58 };
      const profile = physics || {};
      const mass = unit(profile.mass, 0.45);
      const heat = unit(profile.heat, 0.2);
      const elasticity = unit(profile.elasticity, 0.35);
      const luminance = unit(profile.luminance, 0.55);
      const baseCount = type === "whisper" ? 34 : 48;
      const count = this.reduceMotion ? 12 : Math.round(baseCount * (0.82 + luminance * 0.4));
      const palette = {
        glass: ["#d6fff0", "#a8e8d0", "#f3fbf7"],
        volcano: ["#ff8d5c", "#f6c65b", "#ff5d4a"],
        whisper: ["#d5eee8", "#91b5ad", "#f1f8f4"],
        bounce: ["#c7f36d", "#7fe1a7", "#eef9c9"],
        gravity: ["#f4ce72", "#b9d7c6", "#f8f2d8"],
        bloom: ["#a8e17f", "#f0d977", "#f5f0c8"],
        error: ["#ff7b62", "#e94f44", "#ffcab9"],
      }[type] || ["#d6fff0"];

      for (let index = 0; index < count; index += 1) {
        const angle = type === "gravity"
          ? Math.PI / 2 + (Math.random() - 0.5) * 0.25
          : -Math.PI / 2 + (Math.random() - 0.5) * (type === "volcano" ? 1.15 : TAU);
        const baseSpeed = type === "whisper" ? 0.5 + Math.random() * 1.5 : 2.5 + Math.random() * 6;
        const speed = baseSpeed * (0.82 + heat * 0.42) * (1 - mass * 0.12);
        const particle = {
          x: center.x + (Math.random() - 0.5) * (type === "whisper" ? 180 : 50),
          y: center.y + (Math.random() - 0.5) * 25,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          decay: (0.012 + Math.random() * 0.018) * (1.12 - mass * 0.28),
          size: (2 + Math.random() * (type === "glass" ? 8 : 5)) * (0.78 + mass * 0.62),
          color: palette[index % palette.length],
          rotation: Math.random() * TAU,
          spin: (Math.random() - 0.5) * 0.18,
          type,
          mass,
          heat,
          drift: (Math.random() - 0.5) * 0.12,
        };

        if (type === "whisper") {
          particle.vx = 1.4 + Math.random() * 2.4;
          particle.vy = (Math.random() - 0.5) * 0.55;
          particle.decay = 0.006 + Math.random() * 0.01;
          particle.size = 18 + Math.random() * 38;
        }

        if (type === "bounce") {
          particle.vy = (-3 - Math.random() * 6) * (0.8 + elasticity * 0.5);
          particle.vx = (Math.random() - 0.5) * 7;
        }

        if (type === "bloom") {
          particle.vy = -2 - Math.random() * 4;
          particle.size = (3 + Math.random() * 7) * (0.85 + mass * 0.4);
        }

        if (type === "error") {
          particle.decay = 0.018 + Math.random() * 0.025;
          particle.vx *= 0.75;
          particle.vy *= 0.75;
        }

        this.particles.push(particle);
      }

      if (!this.running) {
        this.running = true;
        requestAnimationFrame(() => this.frame());
      }
    }

    frame() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.globalCompositeOperation = "lighter";

      this.particles = this.particles.filter((particle) => {
        particle.life -= particle.decay;
        particle.rotation += particle.spin;
        particle.vx *= 0.988;
        particle.vy *= 0.988;

        if (particle.type === "bounce") {
          particle.vy += 0.14 + particle.mass * 0.18;
          if (particle.y > this.height * 0.72 && particle.vy > 0) {
            particle.y = this.height * 0.72;
            particle.vy *= -0.54;
          }
        } else if (particle.type === "glass" || particle.type === "error") {
          particle.vy += 0.05 + particle.mass * 0.08;
        } else if (particle.type === "whisper") {
          particle.vy += Math.sin(particle.x * 0.03) * 0.018;
          particle.vx += particle.drift;
        } else if (particle.type === "gravity") {
          particle.vy += 0.18 + particle.mass * 0.2;
        } else if (particle.type === "bloom") {
          particle.vx += Math.sin(particle.y * 0.025) * 0.03;
          particle.vy += 0.012 + (1 - particle.heat) * 0.018;
        }

        particle.x += particle.vx;
        particle.y += particle.vy;

        if (particle.life <= 0) return false;
        ctx.save();
        ctx.globalAlpha = Math.max(0, particle.life) * 0.82;
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        ctx.fillStyle = particle.color;
        ctx.strokeStyle = particle.color;

        if (particle.type === "glass") {
          ctx.beginPath();
          ctx.moveTo(-particle.size, particle.size * 0.65);
          ctx.lineTo(0, -particle.size);
          ctx.lineTo(particle.size * 0.45, particle.size * 0.8);
          ctx.closePath();
          ctx.fill();
        } else if (particle.type === "whisper") {
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-particle.size, 0);
          ctx.bezierCurveTo(-particle.size * 0.3, -5, particle.size * 0.3, 5, particle.size, 0);
          ctx.stroke();
        } else if (particle.type === "bloom") {
          ctx.scale(1, 0.55);
          ctx.beginPath();
          ctx.ellipse(0, 0, particle.size, particle.size * 0.55, 0, 0, TAU);
          ctx.fill();
        } else if (particle.type === "gravity") {
          ctx.lineWidth = Math.max(1, particle.size * 0.25);
          ctx.beginPath();
          ctx.moveTo(0, -particle.size * 4);
          ctx.lineTo(0, particle.size * 2);
          ctx.stroke();
        } else if (particle.type === "error") {
          ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, particle.size, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        return true;
      });

      ctx.globalCompositeOperation = "source-over";
      if (this.particles.length) {
        requestAnimationFrame(() => this.frame());
      } else {
        this.running = false;
        ctx.clearRect(0, 0, this.width, this.height);
      }
    }
  }

  class MemoryPlanet {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.words = [];
      this.debrisCount = 0;
      this.width = 0;
      this.height = 0;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.flash = 0;
      this.startTime = performance.now();
      this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas.parentElement);
      this.resize();
      requestAnimationFrame((time) => this.frame(time));
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(1, rect.width);
      this.height = Math.max(1, rect.height);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    setWords(words, pulse) {
      this.words = Array.isArray(words) ? words.slice() : [];
      if (pulse) this.flash = 1;
    }

    setDebris(count) {
      this.debrisCount = Number(count) || 0;
    }

    frame(now) {
      const ctx = this.ctx;
      const t = this.reduceMotion ? 0 : (now - this.startTime) / 1000;
      const cx = this.width * 0.5;
      const cy = this.height * 0.52;
      const radius = Math.min(this.width, this.height) * 0.26;
      ctx.clearRect(0, 0, this.width, this.height);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = "rgba(186, 224, 205, 0.13)";
      ctx.lineWidth = 1;
      for (let ring = 0; ring < 3; ring += 1) {
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * (1.45 + ring * 0.25), radius * (0.42 + ring * 0.08), -0.23, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      if (this.debrisCount > 0) {
        const count = Math.min(this.debrisCount, 8);
        for (let index = 0; index < count; index += 1) {
          const angle = index * (TAU / count) + t * 0.05;
          const x = cx + Math.cos(angle) * radius * 1.86;
          const y = cy + Math.sin(angle) * radius * 0.52;
          ctx.save();
          ctx.globalAlpha = 0.22 + Math.abs(Math.sin(t * 1.4 + index)) * 0.28;
          ctx.fillStyle = "#8fa79b";
          ctx.beginPath();
          ctx.arc(x, y, 1.7, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.shadowColor = `rgba(160, 246, 188, ${0.16 + this.flash * 0.32})`;
      ctx.shadowBlur = 34 + this.flash * 44;
      const planetGradient = ctx.createRadialGradient(
        cx - radius * 0.42,
        cy - radius * 0.48,
        radius * 0.06,
        cx,
        cy,
        radius * 1.14,
      );
      planetGradient.addColorStop(0, "#b9e6b7");
      planetGradient.addColorStop(0.34, "#527f63");
      planetGradient.addColorStop(0.72, "#233e33");
      planetGradient.addColorStop(1, "#101916");
      ctx.fillStyle = planetGradient;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 1, 0, TAU);
      ctx.clip();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = "#d9edc0";
      for (let island = 0; island < 9; island += 1) {
        const angle = island * 1.87 + t * 0.035;
        const ix = cx + Math.sin(angle) * radius * 0.7;
        const iy = cy + Math.cos(angle * 1.31) * radius * 0.46;
        const size = radius * (0.08 + (island % 4) * 0.025);
        ctx.beginPath();
        ctx.ellipse(ix, iy, size * 1.8, size, angle * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.23;
      ctx.strokeStyle = "#e5f3e5";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.78, -0.9, 1.6);
      ctx.stroke();
      ctx.restore();

      const visibleWords = this.words.slice(-6);
      visibleWords.forEach((item, index) => {
        const word = typeof item === "string" ? item : item.word;
        const strength = typeof item === "string" || item.retention == null ? 1 : item.retention;
        const repaired = typeof item === "string" ? false : Boolean(item.repaired);
        const orbitRadiusX = radius * (1.46 + (index % 3) * 0.22);
        const orbitRadiusY = radius * (0.43 + (index % 3) * 0.08);
        const angle = index * 1.85 + t * (0.065 + index * 0.006) - 1.1;
        const x = cx + Math.cos(angle) * orbitRadiusX;
        const y = cy + Math.sin(angle) * orbitRadiusY;
        const front = Math.sin(angle) > -0.1;
        const latest = index === visibleWords.length - 1;
        const nodeRadius = latest ? 4.5 + this.flash * 3 : 3.5;
        const nodeColor = repaired ? (latest ? "#f6d391" : "#d8b57c") : latest ? "#d6f68c" : "#a8d7b7";
        ctx.save();
        ctx.globalAlpha = (front ? 1 : 0.34) * (0.5 + strength * 0.5);
        ctx.shadowColor = repaired ? "#f0c674" : "#c9f782";
        ctx.shadowBlur = latest ? 18 + this.flash * 18 : 8;
        ctx.fillStyle = nodeColor;
        ctx.beginPath();
        ctx.arc(x, y, nodeRadius, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.font = "600 10px 'Avenir Next', sans-serif";
        ctx.letterSpacing = "1px";
        ctx.textAlign = x > cx ? "left" : "right";
        ctx.textBaseline = "middle";
        ctx.fillStyle = repaired
          ? front
            ? "rgba(246, 220, 170, .92)"
            : "rgba(246, 220, 170, .4)"
          : front
            ? "rgba(231, 242, 234, .9)"
            : "rgba(231, 242, 234, .4)";
        ctx.fillText(word.toUpperCase(), x + (x > cx ? 10 : -10), y);
        ctx.restore();
      });

      this.flash *= 0.94;
      requestAnimationFrame((time) => this.frame(time));
    }
  }

  window.MatterField = MatterField;
  window.MemoryPlanet = MemoryPlanet;
})();
