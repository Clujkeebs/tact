import sharp from "sharp";

export async function checkImage(bytes:Buffer, width:number, height:number) {
  if(bytes.length >= 120*1024) throw Error("Capture exceeds budget");
  const decoder = sharp(bytes,{failOn:"warning",limitInputPixels:1300*900});
  const info = await decoder.metadata();
  if (info.format!=="webp" || info.width!==width || info.height!==height || (info.pages??1)!==1)
    throw Error("Unexpected format or viewport");
  // Decode all pixels. Reject empty frames even if the WebP header looks right.
  const pixels = await decoder.flatten().greyscale().raw().toBuffer();
  let sum = 0, squares = 0;
  for (const value of pixels) {sum += value; squares += value*value;}
  if (Math.sqrt(squares/pixels.length - (sum/pixels.length)**2) < 5) throw Error("Blank or near-flat capture");
}
