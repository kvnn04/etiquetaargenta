/* ============================================================================
 * ILUMINACIÓN Y ZOOM DEL CUERO — Imperial y Torpedo
 * ----------------------------------------------------------------------------
 * El cuerpo de cuero queda aislado del IBL del estudio (`envMapIntensity`
 * 0.08) para que el negro profundo no se lave. El relieve y el grano se leen
 * con una direccional baja y lateral que raspa la superficie: la misma luz en
 * editor, visor y Ficha HD.
 *
 * El mínimo de órbita evita ampliar tanto la cámara que los texels del cuerpo
 * se conviertan en manchas, conservando el detalle del grabado.
 * ============================================================================ */

/**
 * Direccional dedicada: baja y lateral respecto del centro del mate. La altura
 * queda a la mitad del cuerpo, así los rayos llegan casi tangentes a la pared
 * y marcan el grano y el bisel del surco.
 */
export const LEATHER_RAKING_LIGHT = {
  position: [-220, 55, 130] as [number, number, number],
  intensity: 1.15,
  color: '#ffe7c2',
};

/**
 * Distancia mínima cámara→punto de mira para Imperial/Torpedo. Equivale a
 * ~0.5 alturas de cuerpo, como el `minDistance` del prototipo, y deja la
 * vista de producto y la de grabado completas.
 */
export const LEATHER_MIN_ORBIT_DISTANCE_MM = 120;
