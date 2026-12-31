import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

// Use the system picker for access to just the selected photo. Re-encode
// the crop so HEIC and PNG inputs also produce a small, predictable JPEG.
export async function pickAvatar() {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: "images",
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (result.canceled) return null;
  const context = ImageManipulator.manipulate(result.assets[0].uri, {
    maxWidth: 768,
    maxHeight: 768,
  });
  let source, crop, thumbnail;
  try {
    source = await context.renderAsync();
    const { width, height } = source;
    const side = Math.min(width, height);
    crop = ImageManipulator.manipulate(source);
    if (width !== height) {
      crop.crop({
        originX: Math.floor((width - side) / 2),
        originY: Math.floor((height - side) / 2),
        width: side,
        height: side,
      });
    }
    if (side > 200) crop.resize({ width: 200, height: 200 });
    thumbnail = await crop.renderAsync();
    for (const compress of [0.82, 0.6, 0.4]) {
      const { base64 } = await thumbnail.saveAsync({
        format: SaveFormat.JPEG,
        base64: true,
        compress,
      });
      if (base64?.startsWith("/9j/") && base64.length <= 65536) return base64;
    }
    throw new Error("Cannot encode profile photo");
  } finally {
    thumbnail?.release();
    crop?.release();
    source?.release();
    context.release();
  }
}
