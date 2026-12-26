import * as THREE from 'three';

/** Corners of the unit cube a camera's view volume occupies after projection. */
const NDC_CORNERS: ReadonlyArray<readonly [number, number, number]> = [
  [-1, -1, -1],
  [1, -1, -1],
  [-1, 1, -1],
  [1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [-1, 1, 1],
  [1, 1, 1],
];
/** Pairs of {@link NDC_CORNERS} that span the view volume's six edge directions: two of the near rectangle, four from near to far. */
const VIEW_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0, 2],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];
const BOX_AXES: readonly THREE.Vector3[] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
/** Below this length (squared) the cross product of two edges is no direction: the edges are parallel. */
const DEGENERATE_AXIS_SQ = 1e-10;

/**
 * Exact test of an axis-aligned box against a camera's view volume.
 *
 * `Frustum.intersectsBox` only asks whether the box lies wholly outside one of the six view
 * planes. A box much wider than the view fails that for none of them even when it is entirely
 * behind or beside the camera, and is then drawn for nothing. Two convex bodies are apart exactly
 * when some axis separates them, and the candidates are few: the planes' normals, the box's own
 * three axes and the cross products of the edges of both. This tests all of them, with scratch
 * storage only.
 */
export class BoxViewTest {
  private readonly viewProjection = new THREE.Matrix4();
  private readonly inverse = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly viewCorners = NDC_CORNERS.map(() => new THREE.Vector3());
  private readonly boxCorners = NDC_CORNERS.map(() => new THREE.Vector3());
  private readonly edge = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();

  /** Whether any part of `box` (world space) can appear in the picture `camera` takes. The camera's world matrix must be current. */
  public isInView(camera: THREE.Camera, box: THREE.Box3): boolean {
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProjection);
    if (!this.frustum.intersectsBox(box)) return false;

    this.inverse.copy(this.viewProjection).invert();
    for (let i = 0; i < NDC_CORNERS.length; i++) {
      const [x, y, z] = NDC_CORNERS[i];
      this.viewCorners[i].set(x, y, z).applyMatrix4(this.inverse);
      this.boxCorners[i].set(x < 0 ? box.min.x : box.max.x, y < 0 ? box.min.y : box.max.y, z < 0 ? box.min.z : box.max.z);
    }

    for (const boxAxis of BOX_AXES) {
      if (this.separates(boxAxis)) return false;
    }
    for (const [from, to] of VIEW_EDGES) {
      this.edge.subVectors(this.viewCorners[to], this.viewCorners[from]);
      for (const boxAxis of BOX_AXES) {
        this.axis.crossVectors(this.edge, boxAxis);
        if (this.axis.lengthSq() > DEGENERATE_AXIS_SQ && this.separates(this.axis)) return false;
      }
    }
    return true;
  }

  /** True when the view volume and the box, projected onto `axis`, do not overlap. */
  private separates(axis: THREE.Vector3): boolean {
    let viewMin = Infinity;
    let viewMax = -Infinity;
    let boxMin = Infinity;
    let boxMax = -Infinity;
    for (let i = 0; i < NDC_CORNERS.length; i++) {
      const v = this.viewCorners[i].dot(axis);
      if (v < viewMin) viewMin = v;
      if (v > viewMax) viewMax = v;
      const b = this.boxCorners[i].dot(axis);
      if (b < boxMin) boxMin = b;
      if (b > boxMax) boxMax = b;
    }
    return viewMax < boxMin || boxMax < viewMin;
  }
}
