
import { HandLandmark } from '../types';

/**
 * Calculates distance between two 3D points
 */
const getDistance = (p1: HandLandmark, p2: HandLandmark) => {
  return Math.sqrt(
    Math.pow(p1.x - p2.x, 2) + 
    Math.pow(p1.y - p2.y, 2)
  );
};

/**
 * Detects if a single hand is an open palm.
 * Logic: All fingers extended (tip further from wrist than PIP joint)
 */
export const detectOpenPalm = (landmarks: HandLandmark[]): boolean => {
  return countExtendedFingers(landmarks) >= 4;
};

/**
 * Counts how many fingers are extended on a hand.
 * Excludes thumb for more reliable count in the 3-2-1 sequence, 
 * but checks standard tips for index, middle, ring, pinky.
 */
export const countExtendedFingers = (landmarks: HandLandmark[]): number => {
  if (!landmarks || landmarks.length < 21) return 0;
  
  const wrist = landmarks[0];
  const fingers = [8, 12, 16, 20]; // index, middle, ring, pinky tips
  const pips = [6, 10, 14, 18]; // PIP joints
  
  let count = 0;
  
  // Check Thumb (special logic: distance from index MCP)
  const thumbTip = landmarks[4];
  const indexMCP = landmarks[5];
  const dThumb = getDistance(thumbTip, indexMCP);
  const dThumbBase = getDistance(landmarks[2], indexMCP);
  if (dThumb > dThumbBase * 1.5) count++;

  // Check other fingers
  for (let i = 0; i < fingers.length; i++) {
    const dTip = getDistance(landmarks[fingers[i]], wrist);
    const dPip = getDistance(landmarks[pips[i]], wrist);
    if (dTip > dPip * 1.2) count++;
  }
  
  return count;
};

/**
 * Detects 'Heart' gesture.
 * Simplified: Triggers if two hands are detected in the upper part of the screen.
 */
export const detectHeartGesture = (multiHandLandmarks: HandLandmark[][]): boolean => {
  if (multiHandLandmarks.length < 2) return false;
  
  const hand1 = multiHandLandmarks[0];
  const hand2 = multiHandLandmarks[1];
  
  // Check if both hands' wrists are in the top 45% of the screen
  const isOverHead = hand1[0].y < 0.45 && hand2[0].y < 0.45;
  
  return isOverHead;
};
