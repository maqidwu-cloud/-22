
export interface Photo {
  img: any; // p5.Image
  id: string;
  url: string;
}

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export type GestureType = 'NONE' | 'PALM' | 'HEART';

export interface GestureState {
  type: GestureType;
  confidence: number;
}
