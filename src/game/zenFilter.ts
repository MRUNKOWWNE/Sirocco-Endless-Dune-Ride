export interface ZenShaderUniforms {
  tDiffuse: { value: unknown };
  uIntensity: { value: number };
}

export const ZenSepiaShader = {
  name: 'ZenSepiaShader',
  uniforms: {
    tDiffuse: { value: null },
    uIntensity: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uIntensity;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      float intensity = clamp(uIntensity, 0.0, 1.0);
      if (intensity <= 0.001) {
        gl_FragColor = texel;
        return;
      }

      // 1. Strong desaturation toward perceptual luma for minimalist calm
      float luma = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
      vec3 desaturated = mix(texel.rgb, vec3(luma), 0.84 * intensity);

      // 2. Luminance-preserving warm sepia wash (no highlight blowout)
      vec3 sepia = vec3(
        luma * 1.06,
        luma * 0.94,
        luma * 0.78
      );
      vec3 graded = mix(desaturated, sepia, 0.78 * intensity);

      // 3. Gentle contrast & tranquil midtone grounding
      vec3 contrasted = (graded - 0.5) * 1.08 + 0.485;
      graded = mix(graded, contrasted, 0.65 * intensity);

      // 4. Subtle darkroom edge vignette
      float dist = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.38, 0.94, dist) * 0.24 * intensity;
      graded *= (1.0 - vig);

      gl_FragColor = vec4(clamp(graded, 0.0, 1.0), texel.a);
    }
  `,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Pure reference implementation matching ZenSepiaShader center-pixel grading
 * for deterministic unit verification.
 */
export function applyZenSepiaRgb(
  r: number,
  g: number,
  b: number,
  intensity: number
): [number, number, number] {
  const t = clamp01(intensity);
  if (t <= 0.001) return [r, g, b];

  const luma = r * 0.299 + g * 0.587 + b * 0.114;
  const dr = r + (luma - r) * (0.84 * t);
  const dg = g + (luma - g) * (0.84 * t);
  const db = b + (luma - b) * (0.84 * t);

  const sr = luma * 1.06;
  const sg = luma * 0.94;
  const sb = luma * 0.78;

  const mixSepia = 0.78 * t;
  const gr = dr + (sr - dr) * mixSepia;
  const gg = dg + (sg - dg) * mixSepia;
  const gb = db + (sb - db) * mixSepia;

  const mixContrast = 0.65 * t;
  return [
    clamp01(gr + ((gr - 0.5) * 1.08 + 0.485 - gr) * mixContrast),
    clamp01(gg + ((gg - 0.5) * 1.08 + 0.485 - gg) * mixContrast),
    clamp01(gb + ((gb - 0.5) * 1.08 + 0.485 - gb) * mixContrast),
  ];
}
