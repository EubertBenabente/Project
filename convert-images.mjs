
import sharp from "sharp";
import path from "path";

const images = [
  "src/assets/owl1-transparent.png",
  "src/assets/owl2-transparent.png",
  "src/assets/start-transparent.png",
  "src/assets/start1-transparent.png",
  "src/assets/owl-logo.png",
];

for (const image of images) {
  const output = image.replace(/\.png$/i, ".webp");

  try {
    await sharp(image)
      .webp({
        quality: 88,
        alphaQuality: 100,
        effort: 6,
      })
      .toFile(output);

    console.log(`Converted: ${path.basename(image)}`);
    console.log(`Output: ${output}`);
  } catch (error) {
    console.error(`Failed: ${image}`);
    console.error(error.message);
  }
}
