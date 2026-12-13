"use client";
// Ultra graphics only, and downloaded only when Ultra is chosen: ambient occlusion, a soft glow on lights, sharper edges.
import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from "@react-three/postprocessing";

export default function Post() {
  return (
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={2.2} intensity={1.6} distanceFalloff={0.6} halfRes />
      <Bloom luminanceThreshold={0.85} intensity={0.55} mipmapBlur />
      <SMAA />
      <Vignette offset={0.3} darkness={0.35} />
    </EffectComposer>
  );
}
