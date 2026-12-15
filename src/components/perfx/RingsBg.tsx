"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// Purple 3D rings with a bloom glow, as a fixed full-screen background (Three.js scene from the pasted code)
export default function RingsBg() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return undefined;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020104);

    const size = () => ({ w: Math.max(1, container.clientWidth), h: Math.max(1, container.clientHeight) });
    const { w: w0, h: h0 } = size();
    const camera = new THREE.PerspectiveCamera(42, w0 / h0, 0.1, 100);
    camera.position.set(0, 0, 13);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w0, h0, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.5;
    container.appendChild(renderer.domElement);

    // Environment map: the metal rings need something to reflect, otherwise they render black
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Lighting
    scene.add(new THREE.AmbientLight(0x8060ff, 2));
    const addLight = (color: number, intensity: number, position: [number, number, number]) => {
      const light = new THREE.PointLight(color, intensity, 15);
      light.position.set(...position);
      scene.add(light);
    };
    addLight(0xd78aff, 100, [-5, 4, 6]);
    addLight(0x8b35ff, 120, [4, -3, 5]);
    addLight(0xffffff, 60, [0, 5, -3]);
    addLight(0xff8bdf, 80, [3, 2, 2]);

    // Ring material
    const purpleMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xc77aff,
      metalness: 0.85,
      roughness: 0.16,
      transparent: true,
      opacity: 0.95,
      transmission: 0.12,
      thickness: 1.2,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      emissive: 0x541080,
      emissiveIntensity: 0.45,
    });

    const createRing = (index: number) => {
      const group = new THREE.Group();
      const radius = 0.55 + Math.random() * 0.22;
      const tube = 0.11 + Math.random() * 0.035;

      // Main metallic torus
      group.add(new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 32, 120), purpleMaterial.clone()));

      // Outer glowing edge
      group.add(
        new THREE.Mesh(
          new THREE.TorusGeometry(radius + tube * 0.72, 0.018, 12, 120),
          new THREE.MeshBasicMaterial({ color: 0xe9a5ff }),
        ),
      );

      // Inner glowing edge
      group.add(
        new THREE.Mesh(
          new THREE.TorusGeometry(radius - tube * 0.72, 0.015, 12, 120),
          new THREE.MeshBasicMaterial({ color: 0xb45aff }),
        ),
      );

      // Diagonal formation
      group.position.set((index - 3.5) * 1.65, Math.sin(index * 0.8) * 0.5, -Math.abs(index - 3.5) * 0.12);
      group.rotation.set(Math.random() * 0.8, Math.random() * 1.2, Math.random() * 0.4);
      group.userData = {
        speed: 0.3 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        originalY: group.position.y,
        index,
      };
      scene.add(group);
      return group;
    };

    const rings: THREE.Group[] = [];
    for (let i = 0; i < 8; i++) rings.push(createRing(i));

    // Bloom / neon glow
    // 8-bit render targets: half-float targets can render black on some GPUs/headless browsers
    const target = new THREE.WebGLRenderTarget(w0 * renderer.getPixelRatio(), h0 * renderer.getPixelRatio(), { type: THREE.UnsignedByteType, samples: 4 });
    const composer = new EffectComposer(renderer, target);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(w0, h0), 1.15, 0.65, 0.15));
    // Tone mapping and sRGB output for the composed image (without it the render is near-black)
    composer.addPass(new OutputPass());

    // Reduced motion: draw one still frame
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const clock = new THREE.Clock();
    let raf = 0;

    const animate = () => {
      const time = clock.getElapsedTime();
      rings.forEach((ring) => {
        const data = ring.userData as { speed: number; phase: number; originalY: number; index: number };
        if (!reduce) {
          ring.rotation.x += 0.003 * data.speed;
          ring.rotation.y += 0.006 * data.speed;
        }
        ring.position.y = data.originalY + Math.sin(time * data.speed + data.phase) * 0.16;
        ring.position.z = -Math.abs(data.index - 3.5) * 0.12 + Math.cos(time * 0.5 + data.phase) * 0.12;
      });
      composer.render();
      if (!reduce) raf = requestAnimationFrame(animate);
    };
    animate();

    const onResize = () => {
      const { w, h } = size();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
    };
    const observer = new ResizeObserver(onResize);
    observer.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
      composer.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={ref} className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true" />;
}
