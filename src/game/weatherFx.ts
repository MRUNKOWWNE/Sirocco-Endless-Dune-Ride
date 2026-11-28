export const WeatherAtmosphereShader = {
  name: 'WeatherAtmosphereShader',
  uniforms: {
    tDiffuse: { value: null },
    uAberration: { value: 0.0 },
    uVignetteStrength: { value: 0.22 },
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
    uniform float uAberration;
    uniform float uVignetteStrength;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      float ab = clamp(uAberration, 0.0, 0.02);

      // Subtle chromatic aberration RGB splitting
      vec2 centerDir = uv - vec2(0.5);
      vec2 rUv = uv + centerDir * ab;
      vec2 bUv = uv - centerDir * ab;

      float r = texture2D(tDiffuse, rUv).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, bUv).b;
      vec3 col = vec3(r, g, b);

      // Atmospheric darkroom edge vignette
      float dist = distance(uv, vec2(0.5));
      float vig = smoothstep(0.32, 0.92, dist) * clamp(uVignetteStrength, 0.0, 0.85);
      col *= (1.0 - vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
