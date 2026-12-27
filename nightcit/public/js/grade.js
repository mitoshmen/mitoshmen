// Насыщенность и контраст всей картинки. Раньше это делал фильтр браузера поверх экрана, и телефон каждый кадр
// перерисовывал весь экран второй раз. Теперь цвет считает сама видеокарта вместе с точкой.
import * as THREE from 'three';

const SATURATE = 1.28, CONTRAST = 1.06;
// только для экрана: в отражениях и картах теней цвет остаётся линейным
export const GRADE = `
if (linearToOutputTexel(vec4(0.5)).x > 0.6) {
  vec3 tone = clamp(gl_FragColor.rgb, 0.0, 1.0);
  tone = mix(vec3(dot(tone, vec3(0.213, 0.715, 0.072))), tone, ${SATURATE});
  gl_FragColor.rgb = clamp((clamp(tone, 0.0, 1.0) - 0.5) * ${CONTRAST} + 0.5, 0.0, 1.0);
}
`;
THREE.ShaderChunk.fog_fragment += GRADE; // этот кусок есть во всех обычных материалах и идёт последним

// то же для цвета фона, который рисуется без шейдера
export function grade(color, out = new THREE.Color()) {
  const c = color.getRGB({}, THREE.SRGBColorSpace), grey = c.r * 0.213 + c.g * 0.715 + c.b * 0.072, clip = (v) => Math.max(0, Math.min(1, v));
  const [r, g, b] = [c.r, c.g, c.b].map((v) => clip((clip(grey + (v - grey) * SATURATE) - 0.5) * CONTRAST + 0.5));
  return out.setRGB(r, g, b, THREE.SRGBColorSpace);
}
