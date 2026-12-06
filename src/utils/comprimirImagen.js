// Reduce y comprime una foto en el propio navegador y la devuelve como
// "data URL" (texto base64) lista para guardarse dentro del documento de
// Firestore. Así las fotos viven en la misma base de datos que las tapas:
// sin servicios externos (ImgBB) que puedan borrarlas y sin coste.
//
// Firestore admite documentos de hasta 1 MiB, así que se apunta a ~600 KB
// como máximo para dejar margen al resto de campos.

const LIMITE_BYTES = 600 * 1024;
const LADO_MAXIMO = 1280; // px del lado largo

const leerComoImagen = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    img.src = url;
  });

// Tamaño aproximado en bytes de un data URL base64
const bytesDeDataUrl = (dataUrl) =>
  Math.ceil(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);

export async function comprimirImagen(file) {
  const img = await leerComoImagen(file);

  let lado = LADO_MAXIMO;
  // Se prueba con calidades y tamaños decrecientes hasta que quepa
  for (let intento = 0; intento < 6; intento++) {
    const escala = Math.min(1, lado / Math.max(img.width, img.height));
    const ancho = Math.round(img.width * escala);
    const alto = Math.round(img.height * escala);

    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    // Fondo blanco por si la imagen original tiene transparencia (PNG)
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(img, 0, 0, ancho, alto);

    for (const calidad of [0.8, 0.7, 0.6, 0.5]) {
      const dataUrl = canvas.toDataURL("image/jpeg", calidad);
      if (bytesDeDataUrl(dataUrl) <= LIMITE_BYTES) return dataUrl;
    }
    lado = Math.round(lado * 0.75);
  }
  throw new Error("La imagen no se ha podido reducir lo suficiente");
}
