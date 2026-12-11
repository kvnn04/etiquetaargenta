'use client';

/* ============================================================================
 * MARCA DE AGUA DEL PLAN FREE — capa WebGL COMPARTIDA
 * ----------------------------------------------------------------------------
 * Decisión del titular (dic-2026): todo lo que genere o muestre un plan FREE
 * lleva el nombre de la marca `YunqueDeIdeas` (reemplaza el sello del demo
 * anterior).
 *
 * COCIDA AL RENDER: tras el pase principal, una segunda pasada ortográfica
 * pinta la banda diagonal EN EL MISMO canvas WebGL (autoClear off + clearDepth
 * + render del overlay). Las capturas del SO la incluyen y no existe overlay
 * DOM que arrancar. Se monta SOLO con plan FREE (la shell del editor y el
 * visor público resuelven el plan vigente por request).
 *
 * El componente es el MISMO en el editor y en el visor público: una sola
 * fuente para el texto, la textura y el pase de render.
 * ============================================================================ */

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WATERMARK_TEXT } from '@/lib/branding';

/** Texto EXACTO de la marca de agua (decisión dic-2026) — re-export local para
 *  que editor y visor importen el componente desde un solo lugar. */
export { WATERMARK_TEXT };

const WATERMARK_TEXTURE_W = 2048;
const WATERMARK_TEXTURE_H = 512;
const WATERMARK_FONT_PX = 148;
const WATERMARK_BAND_FRACTION = 0.78; // ancho de la banda ≈ fracción del viewport
const WATERMARK_SKEW_DEG = -9; // banda "cruzada" sobre el centro del render
const WATERMARK_OPACITY = 0.3; // semitransparente: el producto sigue leyéndose

/** Textura de la banda: texto diagonal con contorno oscuro suave (legible
 *  sobre metal claro y oscuro). Canvas transparente — sin fondo legal. */
function buildWatermarkTexture(): THREE.CanvasTexture {
  const w = WATERMARK_TEXTURE_W;
  const h = WATERMARK_TEXTURE_H;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas no disponible');
  const fontOf = (px: number) =>
    `800 ${px}px system-ui, 'Segoe UI', -apple-system, sans-serif`;

  ctx.save();
  ctx.font = fontOf(WATERMARK_FONT_PX);
  const textW = ctx.measureText(WATERMARK_TEXT).width || 1;
  const fit = Math.min(1, (w * 0.94) / textW); // nunca recortar texto: escalea

  ctx.translate(w / 2, h / 2);
  ctx.rotate((WATERMARK_SKEW_DEG * Math.PI) / 180);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Halo oscuro + relleno cálido legible: la misma paleta de la escena.
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(11,11,13,0.45)';
  ctx.fillStyle = 'rgba(255,244,224,0.94)';
  ctx.font = fontOf(WATERMARK_FONT_PX * fit);
  ctx.strokeText(WATERMARK_TEXT, 0, 0);
  ctx.fillText(WATERMARK_TEXT, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function WatermarkLayer() {
  /* Escena ortográfica PROPIA (2 NDC × 2 NDC): no vive en el árbol R3F, así el
   * raycaster/pointer y el resto de capas jamás la ven. */
  const overlay = useMemo(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const material = new THREE.MeshBasicMaterial({
      map: buildWatermarkTexture(),
      transparent: true,
      opacity: WATERMARK_OPACITY,
      depthTest: false, // pinta SIEMPRE sobre el render (es un sello, no una superficie)
      depthWrite: false,
      toneMapped: false, // texto puro del sello: sin tonemapping del pipeline PBR
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    mesh.renderOrder = 999;
    scene.add(mesh);
    return { scene, camera, mesh, material };
  }, []);

  useEffect(
    () => () => {
      (overlay.mesh.geometry as THREE.BufferGeometry).dispose();
      overlay.material.map?.dispose();
      overlay.material.dispose();
    },
    [overlay],
  );

  /* priority 1 ⇒ R3F delega el render a este callback (patrón de pasadas
   * custom): 1° la ESCENA principal (manual), 2° el sello por encima. */
  useFrame(({ gl, scene, camera }) => {
    const el = gl.domElement;
    const aspect = el.height > 0 ? el.width / el.height : 1;
    // PlaneGeometry(2,2) ⇒ ancho completo = 2 NDC: scale.x = fracción de ancho.
    // scale.y preserva píxeles cuadrados: frac * (texH/texW) * aspect.
    overlay.mesh.scale.set(
      WATERMARK_BAND_FRACTION,
      (WATERMARK_TEXTURE_H / WATERMARK_TEXTURE_W) * WATERMARK_BAND_FRACTION * aspect,
      1,
    );
    gl.render(scene, camera); // pase principal (manual: priority > 0)
    gl.autoClear = false; // la pasada del sello NO borra el producto recién pintado
    gl.clearDepth();
    gl.render(overlay.scene, overlay.camera);
    gl.autoClear = true; // restablece para el clear del frame siguiente
  }, 1);

  return null;
}
