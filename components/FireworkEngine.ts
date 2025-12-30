
import { Photo } from '../types';

// Access global p5 instead of importing from a problematic esm.sh module
declare const p5: any;

const COLORS = [
  '#FF1493', '#00FFFF', '#FFD700', '#FF4500', 
  '#ADFF2F', '#FFFFFF', '#8A2BE2', '#FF6347'
];

export class Particle {
  p: any;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  lifespan: number;
  color: any;
  size: number;
  drag: number;
  gravity: number;
  shimmer: boolean;
  decay: number;

  constructor(p: any, x: number, y: number, colorStr: string, isRocket: boolean) {
    this.p = p;
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.color = p.color(colorStr);
    this.lifespan = 255;
    this.shimmer = p.random(1) < 0.25; 
    // 稍微降低衰减速度，让粒子存留时间更长一些 (从 3,5 降为 2,4)
    this.decay = p.random(2, 4); 
    
    if (isRocket) {
      this.size = 2;
      const targetDist = p.height * 0.45; 
      const gravityVal = 0.22;
      const initialVel = -Math.sqrt(2 * gravityVal * targetDist);
      this.vx = p.random(-0.3, 0.3);
      this.vy = initialVel;
      this.drag = 1.0; 
      this.gravity = gravityVal;
    } else {
      this.size = p.random(1, 2);
      const angle = p.random(p.TWO_PI);
      const speed = p.random(2, 7.5); // 略微增加一点最大速度，让爆炸张力更好
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed;
      this.drag = 0.94;
      this.gravity = 0.15;
    }
    this.ax = 0;
    this.ay = 0;
  }

  update() {
    this.px = this.x;
    this.py = this.y;
    
    // 直接数值操作，避免 Vector 对象创建，减少 GC 压力
    this.ay += this.gravity;
    this.vx += this.ax;
    this.vy += this.ay;
    this.vx *= this.drag;
    this.vy *= this.drag;
    this.x += this.vx;
    this.y += this.vy;
    this.ax = 0;
    this.ay = 0;
    
    if (this.lifespan > 0) {
      this.lifespan -= this.decay;
    }
  }

  show() {
    if (this.lifespan <= 0) return;
    
    let alpha = this.lifespan;
    if (this.shimmer && alpha < 150) {
      if (Math.random() < 0.1) return; // 闪烁节流
    }

    const c = this.color;
    c.setAlpha(alpha);
    this.p.stroke(c);
    this.p.strokeWeight(this.size);
    this.p.line(this.x, this.y, this.px, this.py);
  }

  done() {
    return this.lifespan <= 0;
  }
}

export class Firework {
  p: any;
  rocket: Particle;
  exploded: boolean;
  particles: Particle[];
  color: string;

  constructor(p: any) {
    this.p = p;
    this.color = p.random(COLORS);
    this.rocket = new Particle(p, p.random(p.width * 0.1, p.width * 0.9), p.height, this.color, true);
    this.exploded = false;
    this.particles = [];
  }

  update() {
    if (!this.exploded) {
      this.rocket.update();
      if (this.p.frameCount % 4 === 0) {
        const spark = new Particle(this.p, this.rocket.x, this.rocket.y, '#FFD700', false);
        spark.vx *= 0.1;
        spark.vy *= 0.1;
        spark.lifespan = 25;
        spark.decay = 8; // 火箭尾迹也稍微持久一点点
        this.particles.push(spark);
      }
      if (this.rocket.vy >= 0) {
        this.exploded = true;
        this.explode();
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      this.particles[i].update();
      if (this.particles[i].done()) {
        this.particles.splice(i, 1);
      }
    }
  }

  explode() {
    const count = 80; // 从 60 增加到 80，增强绚烂度
    for (let i = 0; i < count; i++) {
      this.particles.push(new Particle(this.p, this.rocket.x, this.rocket.y, this.color, false));
    }
  }

  show() {
    if (!this.exploded) {
      this.rocket.show();
    }
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].show();
    }
  }

  done() {
    return this.exploded && this.particles.length === 0;
  }
}

export class PhotoOrbit {
  p: any;
  photos: Photo[];
  angle: number = 0;
  rotationSpeed: number = 0.01;
  sortedIndices: number[] = [];

  constructor(p: any, photos: Photo[]) {
    this.p = p;
    this.photos = photos;
    this.sortedIndices = photos.map((_, i) => i);
  }

  update() {
    if (this.photos.length === 0) return;
    this.angle += this.rotationSpeed;

    // 节流：每 3 帧进行一次深度排序
    if (this.p.frameCount % 3 === 0) {
      const spacing = this.p.TWO_PI / this.photos.length;
      this.sortedIndices.sort((a, b) => {
        const zA = Math.sin(this.angle + a * spacing);
        const zB = Math.sin(this.angle + b * spacing);
        return zA - zB;
      });
    }
  }

  show() {
    if (this.photos.length === 0) return;
    
    const centerX = this.p.width / 2;
    const centerY = this.p.height * 0.4;
    const radiusX = Math.min(this.p.width, this.p.height) * 0.35;
    const radiusY = radiusX * 0.12; 
    const spacing = this.p.TWO_PI / this.photos.length;

    this.p.push();
    this.p.imageMode(this.p.CENTER);

    for (const i of this.sortedIndices) {
      const photo = this.photos[i];
      const curAngle = this.angle + i * spacing;
      const z = Math.sin(curAngle);
      const x = centerX + Math.cos(curAngle) * radiusX;
      const y = centerY + z * radiusY;

      const scale = this.p.map(z, -1, 1, 0.03, 0.15);
      const alpha = this.p.map(z, -1, 1, 30, 255);

      this.p.tint(255, alpha);
      
      const imgW = photo.img.width;
      const imgH = photo.img.height;
      const aspect = imgW / imgH;
      const displayW = 600 * scale;
      const displayH = displayW / aspect;
      
      this.p.image(photo.img, x, y, displayW, displayH);
    }
    this.p.pop();
  }
}
