// Images are cropped to a small square in the browser, so the original file
// never leaves it.
async function draw(file: File, side: number, background?: string) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.imageSmoothingQuality = "high";
  const place = (edge: number) => {
    const scale = side / edge;
    const w = image.width * scale,
      h = image.height * scale;
    pen.clearRect(0, 0, side, side);
    if (background) {
      pen.fillStyle = background;
      pen.fillRect(0, 0, side, side);
    }
    pen.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
  };
  return { canvas, pen, image, place };
}
export async function photo(file: File) {
  const { canvas, image, place } = await draw(file, 160, "#fff");
  place(Math.min(image.width, image.height));
  return canvas.toDataURL("image/jpeg", 0.86).split(",")[1];
}
/** A photo fills the square. A logo with a transparent corner is kept whole. */
export async function square(file: File) {
  const side = 128;
  const { canvas, pen, image, place } = await draw(file, side);
  pen.drawImage(image, 0, 0, side, side);
  const logo = pen.getImageData(0, 0, 1, 1).data[3] < 200;
  place((logo ? Math.max : Math.min)(image.width, image.height));
  let data = canvas.toDataURL("image/webp", 0.88);
  // Browsers without a WebP encoder answer with a larger PNG.
  if (data.length > 48000) {
    pen.globalCompositeOperation = "destination-over";
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, side, side);
    data = canvas.toDataURL("image/jpeg", 0.82);
  }
  return data;
}
