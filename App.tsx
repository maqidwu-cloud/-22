
// Added missing React imports for hooks used in the component
import React, { useState, useRef, useEffect } from 'react';
import { Photo } from './types';
import { detectOpenPalm, detectHeartGesture, countExtendedFingers } from './services/gestureUtils';
import { Firework, PhotoOrbit } from './components/FireworkEngine';

// Global p5 instance handled in index.html
declare const p5: any;

const DEBOUNCE_THRESHOLD = 8;

// Stages for the gesture-controlled countdown
type FireworkStage = 'IDLE' | 'READY' | 'THREE' | 'TWO' | 'ONE';

const App: React.FC = () => {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [isFiring, setIsFiring] = useState(false);
  const [isOrbitMode, setIsOrbitMode] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [fireworkStage, setFireworkStage] = useState<FireworkStage>('IDLE');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasParentRef = useRef<HTMLDivElement>(null);
  const p5Instance = useRef<any>(null);
  const fireworks = useRef<Firework[]>([]);
  const orbit = useRef<PhotoOrbit | null>(null);
  
  const isFiringRef = useRef(false);
  const isOrbitModeRef = useRef(false);
  const stageRef = useRef<FireworkStage>('IDLE');
  const debounceCounter = useRef(0);
  
  const handsRef = useRef<any>(null);
  const cameraRef = useRef<any>(null);

  useEffect(() => { isFiringRef.current = isFiring; }, [isFiring]);
  useEffect(() => { isOrbitModeRef.current = isOrbitMode; }, [isOrbitMode]);

  useEffect(() => {
    if (!videoRef.current) return;
    const Hands = (window as any).Hands;
    const Camera = (window as any).Camera;
    if (!Hands || !Camera) return;

    if (!handsRef.current) {
      const hands = new Hands({
        locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
      });
      hands.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.6,
        minTrackingConfidence: 0.6,
      });
      hands.onResults((results: any) => {
        if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
          debounceCounter.current = 0;
          return;
        }
        const landmarks = results.multiHandLandmarks[0];
        const fingerCount = countExtendedFingers(landmarks);
        if (!isFiringRef.current) {
          if (stageRef.current === 'IDLE' && detectOpenPalm(landmarks)) {
            debounceCounter.current++;
            if (debounceCounter.current > DEBOUNCE_THRESHOLD) {
              stageRef.current = 'READY'; setFireworkStage('READY'); debounceCounter.current = 0;
            }
          } else if (stageRef.current === 'READY' && fingerCount === 3) {
            debounceCounter.current++;
            if (debounceCounter.current > DEBOUNCE_THRESHOLD) {
              stageRef.current = 'THREE'; setFireworkStage('THREE'); debounceCounter.current = 0;
            }
          } else if (stageRef.current === 'THREE' && fingerCount === 2) {
            debounceCounter.current++;
            if (debounceCounter.current > DEBOUNCE_THRESHOLD) {
              stageRef.current = 'TWO'; setFireworkStage('TWO'); debounceCounter.current = 0;
            }
          } else if (stageRef.current === 'THREE' && fingerCount === 2) {
            debounceCounter.current++;
            if (debounceCounter.current > DEBOUNCE_THRESHOLD) {
              stageRef.current = 'TWO'; setFireworkStage('TWO'); debounceCounter.current = 0;
            }
          } else if (stageRef.current === 'TWO' && fingerCount === 1) {
            debounceCounter.current++;
            if (debounceCounter.current > DEBOUNCE_THRESHOLD) {
              stageRef.current = 'ONE'; setFireworkStage('ONE'); debounceCounter.current = 0;
              setTimeout(() => { setIsFiring(true); setFireworkStage('IDLE'); stageRef.current = 'IDLE'; }, 600);
            }
          }
        }
        if (!isOrbitModeRef.current && detectHeartGesture(results.multiHandLandmarks)) {
          setIsOrbitMode(true);
        }
      });
      handsRef.current = hands;
    }

    if (isTracking) {
      if (!cameraRef.current) {
        cameraRef.current = new Camera(videoRef.current, {
          onFrame: async () => {
            if (videoRef.current && handsRef.current) {
              try { await handsRef.current.send({ image: videoRef.current }); } catch (e) {}
            }
          },
          width: 640, height: 480,
        });
      }
      cameraRef.current.start().catch((err: any) => setErrorMsg(err.message));
    } else {
      if (cameraRef.current) cameraRef.current.stop();
    }
    return () => { if (cameraRef.current) cameraRef.current.stop(); };
  }, [isTracking]);

  useEffect(() => {
    if (!canvasParentRef.current) return;
    const sketch = (p: any) => {
      p.setup = () => {
        const canvas = p.createCanvas(p.windowWidth, p.windowHeight);
        canvas.parent(canvasParentRef.current);
        p.background(0);
      };

      p.draw = () => {
        // 稍微加深透明度减少混合负担
        p.background(0, 0, 0, 55); 

        // 批量化烟花渲染，减少 blendMode 切换
        if (isFiringRef.current || fireworks.current.length > 0) {
          p.push();
          p.blendMode(p.ADD);
          if (isFiringRef.current && p.random(1) < 0.08) {
            fireworks.current.push(new Firework(p));
          }
          for (let i = fireworks.current.length - 1; i >= 0; i--) {
            fireworks.current[i].update();
            fireworks.current[i].show();
            if (fireworks.current[i].done()) fireworks.current.splice(i, 1);
          }
          p.pop();
        }

        // 照片轨道单独渲染
        if (isOrbitModeRef.current && orbit.current) {
          orbit.current.update();
          orbit.current.show();
        }
      };
      p.windowResized = () => p.resizeCanvas(p.windowWidth, p.windowHeight);
    };
    p5Instance.current = new p5(sketch);
    return () => { if (p5Instance.current) p5Instance.current.remove(); };
  }, []);

  useEffect(() => {
    if (p5Instance.current && photos.length > 0) {
      orbit.current = new PhotoOrbit(p5Instance.current, photos);
    }
  }, [photos]);

  const toggleTracking = () => {
    if (isTracking) {
      setIsTracking(false); setIsFiring(false); setIsOrbitMode(false);
      setFireworkStage('IDLE'); stageRef.current = 'IDLE';
    } else { setIsTracking(true); }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !p5Instance.current) return;
    Array.from(files).forEach((file) => {
      const url = URL.createObjectURL(file);
      p5Instance.current.loadImage(url, (img: any) => {
        setPhotos((prev) => [...prev, { img, url, id: Math.random().toString(36).substr(2, 9) }]);
      });
    });
  };

  const getStageText = () => {
    switch (fireworkStage) {
      case 'READY': return 'GO!';
      case 'THREE': return '3';
      case 'TWO': return '2';
      case 'ONE': return '1';
      default: return null;
    }
  };

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden font-sans text-white">
      <div className="absolute top-4 left-4 z-50 group">
        <div className="relative border-2 border-white/10 rounded-xl overflow-hidden shadow-2xl bg-black w-32 h-24 md:w-40 md:h-30 transition-all duration-300">
          <video ref={videoRef} className="w-full h-full object-cover grayscale opacity-40 group-hover:opacity-80 transition-opacity" playsInline muted />
          <div className="absolute inset-x-0 bottom-0 py-1 text-[8px] text-center uppercase tracking-tighter text-white/40 bg-black/60 backdrop-blur-sm">手势监测</div>
        </div>
      </div>

      {getStageText() && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
          <h2 className="text-[7rem] md:text-[9rem] font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-white to-transparent opacity-90 animate-pulse leading-none">{getStageText()}</h2>
        </div>
      )}

      <div ref={canvasParentRef} className="absolute inset-0 z-0" />

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-4 w-full max-w-lg px-4 ui-fade-in">
        <div className="flex items-center gap-3 bg-white/5 backdrop-blur-xl p-2.5 rounded-2xl border border-white/10 shadow-2xl">
          <button onClick={toggleTracking} className={`px-6 py-2 rounded-xl font-bold text-sm transition-all duration-300 flex items-center gap-2 ${isTracking ? 'bg-red-500/80 hover:bg-red-600' : 'bg-indigo-600/80 hover:bg-indigo-600'}`}>{isTracking ? '停止追踪' : '开始互动'}</button>
          <label className="flex items-center gap-2 cursor-pointer bg-white/10 hover:bg-white/20 px-6 py-2 rounded-xl font-bold text-sm border border-white/10 transition-all duration-300">
            <span>上传回忆</span>
            <input type="file" multiple accept="image/*" className="hidden" onChange={handlePhotoUpload} />
          </label>
        </div>
        {(isFiring || isOrbitMode) && (
          <div className="flex gap-2">
             {isFiring && <button onClick={() => setIsFiring(false)} className="text-[9px] uppercase tracking-[0.2em] px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-red-300">停止烟花</button>}
             {isOrbitMode && <button onClick={() => setIsOrbitMode(false)} className="text-[9px] uppercase tracking-[0.2em] px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">退出回忆</button>}
          </div>
        )}
      </div>

      {!isTracking && (
        <div className="absolute inset-0 z-40 bg-black/90 backdrop-blur-md flex items-center justify-center text-center px-6 transition-opacity duration-500">
          <div className="max-w-2xl w-full flex flex-col justify-center space-y-6 md:space-y-10">
            <div className="space-y-4 pt-32 md:pt-0">
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-black tracking-tight bg-gradient-to-br from-cyan-400 via-white to-fuchsia-500 bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(255,255,255,0.2)] whitespace-nowrap overflow-visible leading-tight">Happy New Year!</h1>
              <p className="text-white/40 uppercase tracking-[0.5em] text-[10px]">跨年手势互动体验</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 text-sm pb-24 md:pb-0">
              <div className="p-6 md:p-8 border border-white/5 rounded-3xl bg-white/5 hover:bg-white/[0.08] transition-colors group">
                <div className="text-3xl md:text-4xl mb-4 md:mb-6 group-hover:scale-110 transition-transform">🖐️ → 3-2-1</div>
                <h3 className="font-bold text-indigo-300 mb-2 text-lg">点火序列</h3>
                <p className="text-xs text-white/50 leading-relaxed font-light">张开手掌准备，随后依次伸出<br/>3、2、1 根手指即可引燃烟花</p>
              </div>
              <div className="p-6 md:p-8 border border-white/5 rounded-3xl bg-white/5 hover:bg-white/[0.08] transition-colors group">
                <div className="text-3xl md:text-4xl mb-4 md:mb-6 group-hover:scale-110 transition-transform">🫶</div>
                <h3 className="font-bold text-fuchsia-400 mb-2 text-lg">爱心回忆</h3>
                <p className="text-xs text-white/50 leading-relaxed font-light">双手高举组成爱心形状，<br/>开启 3D 悬浮照片画廊轨道</p>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="absolute top-4 right-4 z-50 pointer-events-none flex flex-col items-end gap-2">
         {isFiring && <span className="flex items-center gap-2 text-[9px] px-3 py-1 bg-indigo-500/20 text-indigo-300 rounded-full font-bold uppercase tracking-widest border border-indigo-500/30 backdrop-blur-md"><span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />烟花绽放中</span>}
         {isOrbitMode && <span className="text-[9px] px-3 py-1 bg-cyan-500/20 text-cyan-300 rounded-full font-bold uppercase tracking-widest border border-cyan-500/30 backdrop-blur-md shadow-lg shadow-cyan-500/20">回忆模式已激活</span>}
      </div>
    </div>
  );
};

export default App;
