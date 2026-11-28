import * as THREE from 'three';

/**
 * Cinematic Depth of Field (DoF) post-processing shader.
 * Produces multi-tap Poisson disc bokeh on distant horizon vistas
 * and immediate foreground, keeping the focused focal plane (centered
 * on the sandboarder) pin-sharp for minimalist photography.
 */
export const DepthOfFieldShader = {
  name: 'DepthOfFieldShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uEnabled: { value: 0.0 },
    uFocusPoint: { value: new THREE.Vector2(0.5, 0.46) },
    uFocalRange: { value: 0.28 },
    uAperture: { value: 3.8 },
    uAspect: { value: 1.0 },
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
    uniform float uEnabled;
    uniform vec2 uFocusPoint;
    uniform float uFocalRange;
    uniform float uAperture;
    uniform float uAspect;
    varying vec2 vUv;

    // 16-sample Poisson disc for soft, creamy optical bokeh
    const vec2 POISSON[16] = vec2[16](
      vec2(-0.326212, -0.405810),
      vec2(-0.840144, -0.073580),
      vec2(-0.695914,  0.457137),
      vec2(-0.203345,  0.620716),
      vec2( 0.962340, -0.194983),
      vec2( 0.473434, -0.480026),
      vec2( 0.519456,  0.767022),
      vec2( 0.185461, -0.893124),
      vec2( 0.507431,  0.064425),
      vec2( 0.896420,  0.412458),
      vec2(-0.321940, -0.932615),
      vec2(-0.791559, -0.597710),
      vec2( 0.051421,  0.245810),
      vec2(-0.412580,  0.187420),
      vec2(-0.112450, -0.158420),
      vec2( 0.284520, -0.184510)
    );

    void main() {
      vec4 baseCol = texture2D(tDiffuse, vUv);
      if (uEnabled < 0.01) {
        gl_FragColor = baseCol;
        return;
      }

      // Normalized distance from focal center with aspect correction
      vec2 diff = vUv - uFocusPoint;
      diff.x *= uAspect;
      float dist = length(diff);

      // Smoothstep circle-of-confusion factor
      float blurFactor = smoothstep(uFocalRange * 0.45, uFocalRange * 1.75, dist);
      float blurRadius = blurFactor * uAperture;

      if (blurRadius < 0.12) {
        gl_FragColor = baseCol;
        return;
      }

      vec4 acc = baseCol;
      float totalWeight = 1.0;
      vec2 texel = vec2(1.0 / 1280.0, 1.0 / 720.0);

      for (int i = 0; i < 16; i++) {
        vec2 offset = POISSON[i] * blurRadius * texel;
        offset.x /= uAspect;
        vec4 sampleCol = texture2D(tDiffuse, vUv + offset);
        
        // Lens weighting: light highlights blossom into gentle bokeh disks
        float lum = dot(sampleCol.rgb, vec3(0.299, 0.587, 0.114));
        float w = 1.0 + pow(lum, 2.2) * 0.4;
        acc += sampleCol * w;
        totalWeight += w;
      }

      gl_FragColor = acc / totalWeight;
    }
  `,
};
