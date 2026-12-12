import { RenderPipeline } from 'three/webgpu';
import {
  pass,
  uniform,
  screenUV,
  length,
  smoothstep,
  mix,
  vec3,
  vec4,
  float
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

export function createPostPipeline(renderer, scene, camera) {
  const pipeline = new RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  const sceneColor = scenePass.getTextureNode('output');

  const bloomPass = bloom(sceneColor, 0.72, 0.36, 0.74);

  const hitFlashUniform = uniform(0.0);
  const speedRatioUniform = uniform(0.0);

  const combined = sceneColor.rgb.add(bloomPass.rgb);
  const centered = screenUV.sub(0.5);
  const dist = length(centered);

  const speedVignette = smoothstep(0.28, 0.78, dist).mul(speedRatioUniform.mul(0.32));
  const afterSpeed = mix(combined, vec3(0.02, 0.08, 0.16), speedVignette);

  const hitEdge = smoothstep(0.18, 0.75, dist).mul(0.75).add(0.25);
  const hitStrength = hitFlashUniform.mul(hitEdge);
  const finalRgb = mix(afterSpeed, vec3(1.0, 0.12, 0.08), hitStrength);

  pipeline.outputNode = vec4(finalRgb, sceneColor.a);

  return {
    pipeline,
    hitFlashUniform,
    speedRatioUniform,
    render() {
      pipeline.render();
    }
  };
}
