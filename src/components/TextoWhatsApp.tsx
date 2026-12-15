import type { ReactNode } from "react";

/**
 * Muestra un texto con el formato de WhatsApp: *negrita*, _cursiva_ y ~tachado~.
 * (Solo aplica cuando el marcador abre y cierra en la misma línea.)
 */
export default function TextoWhatsApp({ texto }: { texto: string }) {
  const partes: ReactNode[] = [];
  const re = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    const dentro = m[0].slice(1, -1);
    const k = `f${i++}`;
    if (m[0][0] === "*") partes.push(<strong key={k}>{dentro}</strong>);
    else if (m[0][0] === "_") partes.push(<em key={k}>{dentro}</em>);
    else partes.push(<s key={k}>{dentro}</s>);
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return <>{partes}</>;
}
