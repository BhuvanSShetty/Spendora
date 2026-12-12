/** Maps chapter positions to the phone screen, holding each screen between transitions. */
export function scrollTourProgress(positions: number[], anchor: number): number {
  let progress = 0;
  for (let index = 0; index < positions.length - 1; index++) {
    const distance = Math.max(positions[index + 1] - positions[index], 1);
    const chapterProgress = Math.min(1, Math.max(0, (anchor - positions[index]) / distance));
    progress += Math.min(1, Math.max(0, (chapterProgress - 0.7) / 0.28));
  }
  return progress;
}
