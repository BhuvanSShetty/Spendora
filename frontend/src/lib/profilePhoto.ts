// Crop the center of a photo to a square before resizing it for an avatar.
export function squarePhotoCrop(width: number, height: number) {
  const size = Math.min(width, height);
  return { x: (width - size) / 2, y: (height - size) / 2, size };
}

export async function prepareProfilePhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('This image could not be opened. Choose another photo.'));
      element.src = url;
    });
    const { x, y, size } = squarePhotoCrop(image.naturalWidth, image.naturalHeight);
    if (!size) throw new Error('This image has no usable dimensions.');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo editing is unavailable in this browser.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 512, 512);
    context.drawImage(image, x, y, size, size, 0, 0, 512, 512);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error('Could not prepare this photo.')),
      'image/jpeg', 0.88,
    ));
  } finally {
    URL.revokeObjectURL(url);
  }
}
