/* eslint-disable */

import * as THREE from 'three';

import { Environment, Sphere, View, useTexture } from '@react-three/drei';
import { extend, useFrame } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import PropTypes from 'prop-types';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

extend({ RoundedBoxGeometry });

const DEFAULT_ITERATIONS = 48;
const DEFAULT_SMOOTHING = 0.02;
const DEFAULT_RAY_DIR_POS = new THREE.Vector3(0, 0, 0);
const DEFAULT_RAY_ORIG_POS = new THREE.Vector3(0, 0, 0);
const TEXT_CANVAS_SIZE = 512;
const CAMERA_VISIBLE_HEIGHT = 2 * 5 * Math.tan(THREE.MathUtils.degToRad(75 / 2));

function useTextTexture(text, isSphere) {
  const texture = useMemo(() => {
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = TEXT_CANVAS_SIZE;
    canvas.height = TEXT_CANVAS_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, TEXT_CANVAS_SIZE, TEXT_CANVAS_SIZE);
    ctx.save();
    ctx.translate(TEXT_CANVAS_SIZE / 2, TEXT_CANVAS_SIZE / 2);
    ctx.scale(0.7, 1.5);

    const fontSize = Math.round(((isSphere ? 1 : 0.8) / CAMERA_VISIBLE_HEIGHT) * TEXT_CANVAS_SIZE);
    ctx.font = `400 ${fontSize}px "Roboto", "Helvetica Neue", Arial, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();

    const canvasTexture = new THREE.CanvasTexture(canvas);
    canvasTexture.wrapS = THREE.RepeatWrapping;
    canvasTexture.wrapT = THREE.RepeatWrapping;
    canvasTexture.minFilter = THREE.LinearFilter;
    canvasTexture.magFilter = THREE.LinearFilter;
    canvasTexture.needsUpdate = true;
    return canvasTexture;
  }, [text, isSphere]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  return texture;
}

export default function MagicBall({ roughness, color, isSphere, text }) {
  return (
    <View style={{ width: '100%', height: '100%' }}>
      <Suspense fallback={null}>
        <Marble roughness={roughness} color={color} isSphere={isSphere} text={text} />
      </Suspense>
      <Suspense fallback={null}>
        <Environment files={isSphere ? '/other/warehouse.hdr' : '/other/studio_small_09_1k.hdr'} blur={1} />
      </Suspense>
    </View>
  );
}

function Marble({ roughness, color, isSphere, text }) {
  const mesh = useRef();
  const texture = useTextTexture(text, isSphere);

  useFrame(({ clock }) => {
    if (mesh.current) {
      mesh.current.rotation.y = clock.getElapsedTime();
    }
  });

  return isSphere ? (
    <Sphere args={[1.8, 32, 32]} ref={mesh}>
      <MagicMarbleMaterial isSphere={isSphere} texture={texture} color={color} roughness={roughness} />
    </Sphere>
  ) : (
    <mesh ref={mesh}>
      <roundedBoxGeometry attach="geometry" args={[2.7, 2.7, 2.7, 7, 0.2]} />
      <MagicMarbleMaterial isSphere={isSphere} texture={texture} color={color} roughness={roughness} />
    </mesh>
  );
}

MagicBall.propTypes = {
  roughness: PropTypes.number.isRequired,
  color: PropTypes.string.isRequired,
  isSphere: PropTypes.bool.isRequired,
  text: PropTypes.string.isRequired,
};

const sNoiseFuncs = `
vec3 mod289(vec3 x) {
   return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec2 mod289(vec2 x) {
   return x - floor(x * (1.0 / 289.0)) * 289.0;
}

vec3 permute(vec3 x) {
   return mod289(((x*34.0)+1.0)*x);
}

#define noiseFactor 0.2

float snoise(vec2 v) {
 const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
 vec2 i  = floor(v + dot(v, C.yy));
 vec2 x0 = v - i + dot(i, C.xx);

 vec2 i1;
 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
 vec4 x12 = x0.xyxy + C.xxzz;
 x12.xy -= i1;

 i = mod289(i);
 vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));

 vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
 m = m*m;
 m = m*m;

 vec3 x = 2.0 * fract(p * C.www) - 1.0;
 vec3 h = abs(x) - 0.5;
 vec3 ox = floor(x + 0.5);
 vec3 a0 = x - ox;

 m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);

 vec3 g;
 g.x  = a0.x  * x0.x  + h.x  * x0.y;
 g.yz = a0.yz * x12.xz + h.yz * x12.yw;
 return noiseFactor * dot(m, g);
}`;

function MagicMarbleMaterial({ roughness, color, texture, isSphere }) {
   const volumeColor = {
    r: 0,
    g: 0,
    b: 255,
  };
  const iterations = DEFAULT_ITERATIONS;
  const smoothing = DEFAULT_SMOOTHING;
  const rayDirPos = DEFAULT_RAY_DIR_POS;
  const rayOrigPos = DEFAULT_RAY_ORIG_POS;
  THREE.Cache.enabled = true;
  const [baseTexture1, baseTexture2, heightVolumeTexture1] = useTexture([
    '/other/noise1.png',
    '/other/peakpx.jpg',
    '/other/noise2.png',
  ]);

  useEffect(() => {
    [baseTexture1, baseTexture2, heightVolumeTexture1].forEach((tex) => {
      tex.minFilter = THREE.NearestFilter;
      tex.wrapS = THREE.MirroredRepeatWrapping;
      tex.wrapT = THREE.MirroredRepeatWrapping;
      tex.needsUpdate = true;
    });
  }, [baseTexture1, baseTexture2, heightVolumeTexture1]);

  const getTextures = (sphere) => ({
    baseMap: baseTexture2,
    heightVolumeMap: sphere ? baseTexture1 : heightVolumeTexture1,
  });

  const { baseMap, heightVolumeMap } = getTextures(isSphere);

  const [uniforms] = useState(() => ({
    time: { value: 0 },
    uTime: { value: 0 },
    volumeColor: { value: new THREE.Color(color) },
    baseMap: { value: baseMap },
    heightVolumeMap: { value: heightVolumeMap },
    iterations: { value: iterations },
    smoothing: { value: smoothing },
    rayDirPos: { value: rayDirPos },
    rayOrigPos: { value: rayOrigPos },
    uRepeats: { value: new THREE.Vector2(isSphere ? 5 : 1, isSphere ? 4 : 1) },
    uTextSpeed: { value: 0.3 },
    uHasTexture: { value: !!texture },
    uTexture: { value: texture },
    uUseTextAnimation: { value: true },
  }));

  useEffect(() => {
    uniforms.volumeColor.value.set(color);
    uniforms.baseMap.value = baseMap;
    uniforms.heightVolumeMap.value = heightVolumeMap;
    uniforms.uRepeats.value.set(isSphere ? 5 : 1, isSphere ? 4 : 1);
    uniforms.uHasTexture.value = !!texture;
    uniforms.uTexture.value = texture;
  }, [uniforms, color, baseMap, heightVolumeMap, isSphere, texture]);

  useFrame(({ clock }) => {
    uniforms.time.value = 1 + clock.elapsedTime * 0.05;
    uniforms.uTime.value = clock.elapsedTime;
  });

  const onBeforeCompile = useCallback(
    (shader) => {
      shader.uniforms = { ...shader.uniforms, ...uniforms };

      shader.vertexShader = /* glsl */ `
      varying vec3 v_pos;
      varying vec3 v_dir;
      varying vec2 vUv;

    ${shader.vertexShader}`;

      shader.vertexShader = shader.vertexShader.replace(
        /void main\(\) {/,
        (match) =>
          `${
            match
            /* glsl */
          }
        vUv = uv;
        vNormal = normal;

        vec3 cameraPositionLocal = transpose(mat3(modelMatrix)) * (cameraPosition - modelMatrix[3].xyz);
        v_pos = position;
        v_dir = normalize(position - cameraPositionLocal);

        vec3 newPosition = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
        `,
      );

      shader.fragmentShader = /* glsl */ `
      #define FLIP vec2(1., -1.)

      uniform vec3 volumeColor;
      uniform sampler2D baseMap;
      uniform sampler2D heightVolumeMap;
      uniform int iterations;
      uniform float smoothing;
      uniform float time;
      uniform vec3 rayDirPos;
      uniform vec3 rayOrigPos;

      uniform bool uHasTexture;
      uniform vec2 uRepeats;
      uniform sampler2D uTexture;
      uniform float uTextSpeed;
      uniform float uTime;
      uniform bool uUseTextAnimation;

      varying vec3 v_pos;
      varying vec3 v_dir;
      varying vec2 vUv;

    ${shader.fragmentShader}`;

      shader.fragmentShader = shader.fragmentShader.replace(
        /void main\(\) {/,
        (match) =>
          `${
            sNoiseFuncs
            /* glsl */
          }


      /**
      * @param rayOrigin - Point on sphere
      * @param rayDir - Normalized ray direction
      * @returns Diffuse RGB color
      */

      vec3 raymarching_sphere(vec3 rayOrigin, vec3 rayDir) {
        float perIteration = 1.0 / float(iterations);
        vec3 deltaRay = rayDir * perIteration;
        vec3 p = rayOrigin;
        float totalVolume = 0.0;
        vec2 uv2 = vUv;

        for (int i = 0; i < 48; ++i) {
            if (i >= iterations) {
                break;
            }
            vec2 uv = uv2;
            float s = snoise(vec2(uv.x * 1.0 + time * 10.0, uv.y * 1.3 + time * 10.0));
            uv *= 1.0 + s * 100.0;
            float heightMapVal = texture2D(heightVolumeMap, uv).r;
            float height = length(p);
            float cutoff = 1.0 - float(i) * perIteration;
            float slice = smoothstep(cutoff, cutoff + smoothing, heightMapVal);
            totalVolume += slice * perIteration;
            p += deltaRay;


            if (totalVolume >= 1.0) {
                break;
            }
        }

        float s2 = snoise(vec2(uv2.x * 1.0 - time * 10.0, uv2.y * 1.3 - time * 10.0));
        uv2 *= 1.0 + s2 * 100.0;

        return volumeColor.rgb;
    }
      ${match}`,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        /vec4 diffuseColor.*;/,
        `
      vec2 repeat = vec2(uRepeats.x, uRepeats.y);
      float animationSpeed = uUseTextAnimation ? uTime * uTextSpeed * 0.5: 0.0;
      vec2 uv = fract(animationSpeed + vUv * repeat);
      vec3 textureColor = uHasTexture ? texture2D(uTexture, uv).rgb : vec3(0.0);

      vec3 rayDir = normalize(v_dir + rayDirPos);
      vec3 rayOrigin = v_pos + rayOrigPos;
      vec3 rgb = raymarching_sphere(rayOrigin, rayDir);
      vec4 sphereColor = vec4(rgb, 1.0);
      vec4 textColor =  vec4(0.0, 0.0, 0.0, 1.0);
      vec4 diffuseColor = mix(sphereColor, textColor, step(0.5, textureColor.r));`,
      );
    },
    [uniforms],
  );

  return <meshStandardMaterial roughness={roughness} onBeforeCompile={onBeforeCompile} customProgramCacheKey={() => 'magic-marble-material-v1'} />;
}
