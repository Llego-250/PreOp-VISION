# Cutting and Tissue Rendering for a Browser-Based (three.js / R3F) Open-Appendectomy Simulator

Scope: the ways to show a cut and tissue response on 3D organs in three.js/WebGL2 (WebGPU optional) on integrated-GPU laptops. Covers realism, performance and effort, and ends with a per-step recommendation for a small student team. Research date: 2026-12-16. Where a source is older than 2025, the note says so. Sources marked "example exists" are three.js example pages cited as proof that the technique exists; they were not benchmarked here.

---

## 1. Which techniques can show a cut on a 3D organ in three.js/WebGL, and how good does each look and perform?

### Takeaway
On integrated GPUs the best realism for the effort comes from authored or "faked" cuts: incision lines painted into a mask texture or decal, dissolve/clip shaders that reveal tissue underneath, and pre-authored cut states (morph targets, skinned flaps, or a swap to a pre-split mesh). Runtime CSG (three-bvh-csg, Manifold WASM) works, but it is slow on organ-sized meshes and needs watertight two-manifold input, which BodyParts3D surface meshes are not guaranteed to be. Run it offline or at load time, not every frame.

### Cited Findings

**Runtime CSG / mesh splitting**
- three-bvh-csg (MIT) is a CSG library for three.js built on three-mesh-bvh. It is "experimental, in progress". It supports ADDITION, SUBTRACTION, REVERSE_SUBTRACTION, DIFFERENCE and INTERSECTION, plus HOLLOW_SUBTRACTION and HOLLOW_INTERSECTION, which "remove geometry within brush B without producing a solid" — [three-bvh-csg README](https://github.com/gkjohnson/three-bvh-csg)
- Input requirement: "All brush geometry must be two-manifold - or water tight with no triangle interpenetration." For the hollow operations, brush A may be non-manifold, but brush B must be watertight and two-manifold — [three-bvh-csg README](https://github.com/gkjohnson/three-bvh-csg)
- Known failure modes: numerical precision and corner cases can leave results that are not fully two-manifold. There are open issues about triangle splitting, missing triangles and triangulation (#73, #68, #51). Worker support is still on the roadmap (#14). Results use `drawRange`, which can break three.js exporters. `useCDTClipping` is experimental and trades speed for robustness — [three-bvh-csg README](https://github.com/gkjohnson/three-bvh-csg)
- The README says it is ">100x faster than other BSP-based three.js CSG libraries in complex cases" but gives no benchmark table. A third-party write-up notes this is the project's own claim — [three-bvh-csg README](https://github.com/gkjohnson/three-bvh-csg); [hysenlabs write-up](https://hysenlabs.com/projects/gkjohnson-three-bvh-csg)
- Author's forum timing: subtracting 100 spheres from the Stanford bunny took ~2130 ms (down from ~3000 ms) after a release optimization. A dual operation (e.g. SUBTRACTION + INTERSECTION in one call) gives the second result ~80% faster. Later releases claim up to 25% faster dynamic operations once the BVH and half-edge structure exist — [three.js forum thread, post #37/#38](https://discourse.threejs.org/t/three-bvh-csg-a-library-for-performing-fast-csg-operations/42713/37); [releases](https://github.com/gkjohnson/three-bvh-csg/releases)
- 2026 browser boolean benchmark (Thingi10K, 200K–1.5M polygons per operand): median three-bvh-csg 0.0.17 = 978 ms, Manifold 3.5 WASM = 303 ms, trueform 0.9.8 = 21.9 ms. Manifold produced a valid result on all 1000 pairs, three-bvh-csg on only 22. **Caveat: the benchmark is published by trueform's own developer (an interested party)** — [Polydera browser boolean benchmark 2026](https://polydera.com/algorithms/browser-mesh-boolean-libraries-2026)
- Manifold (elalish/manifold) aims for "guaranteed manifold output without caveats or edge cases". The published WASM build is serial. WASM objects must be freed with `delete()` by hand. There are examples for three.js/glTF interop and an `EXT_mesh_manifold` glTF extension — [Manifold GitHub](https://github.com/elalish/manifold); [npm package](https://www.npmjs.com/package/@cadit-app/manifold-3d)
- A single high-poly Manifold union can "completely halt the event loop", so the recommended pattern is a dedicated Web Worker — [RapidMade article](https://rapidmade.com/high-performance-geometric-computation-in-electron-and-react/)

**Shader clipping / cross-section capping**
- three.js `webgl_clipping_stencil` technique: render back faces (stencil increment) and front faces (stencil decrement), then draw a cap plane where the stencil is non-zero. Since r163 the renderer needs `new WebGLRenderer({ stencil: true })` because stencil is now off by default. renderOrder matters (stencil groups, then cap, then model) — [three.js forum: stencil capping](https://discourse.threejs.org/t/clipping-plane-stencil-capping/74018); [forum: render caps like webgl_clipping_stencil](https://discourse.threejs.org/t/how-to-render-caps-like-webgl-clipping-stencil/36727)
- Limits of stencil capping: it breaks with several planes (camera-facing plane issue; fixed in daign/clipping-with-caps), costs "two extra full-geometry draws per mesh per plane every frame", uses one shared cap colour, and **requires closed meshes** — [daign/clipping-with-caps](https://github.com/daign/clipping-with-caps); [threejs-viewer issue #259](https://github.com/CEAD-group/threejs-viewer/issues/259)
- R3F: `@r3f-cutter/r3f-cutter` provides a `<Cutter>` component that clips and caps all descendant meshes against one plane, with caps in the meshes' own materials. Only a single plane is supported — [r3f-cutter](https://github.com/r3f-cutter/r3f-cutter)

**Pre-authored states, decals and displacement (existence references)**
- three.js ships official examples for DecalGeometry (projected decals on a mesh), morph targets and skinned-mesh animation — [webgl_decals (example exists)](https://threejs.org/examples/#webgl_decals); [webgl_morphtargets (example exists)](https://threejs.org/examples/#webgl_morphtargets); [webgl_animation_skinning_blending (example exists)](https://threejs.org/examples/#webgl_animation_skinning_blending)
- A Unity 6 / URP open-source incision package shows the commercial-style layered approach, with no physics cut: an exposed-tissue blood overlay, skin-painted RenderTexture blood rivulets, wound-bed cut measurement and flipbook decal trails — [unity-surgical-blood](https://github.com/ramalingamthangamani/unity-surgical-blood)
- Touch Surgery (a widely used surgical cognitive-training app) works through pre-authored 3D animations. The user drags a finger to trigger the next step's animation, with ~10–20 steps per procedure. Reviewers described it as "more like an interactive movie" (sources 2013–2017) — [iMedicalApps review](https://www.imedicalapps.com/2013/01/touch-surgery-app-surgeons-operations-virtual-patients/); [RCS Bulletin 2015](https://publishing.rcseng.ac.uk/doi/10.1308/rcsbull.2015.353)

**Plane slicing of soft bodies (browser examples)**
- BLISS (MICCAI 2026 workshop) "Free Cut": a 3D cutter plane slices liver, portal and vein, then lets the user select a fragment. When a cut splits the mesh in VR, the larger piece is kept — [LiverSurgerySimWeb](https://github.com/meimeimei1223/LiverSurgerySimWeb)
- melon-jelly-webgpu (MIT, AI-assisted single file): the knife stroke is projected to a plane, each piece's rest shape is clipped into two polygons, and each is extruded into a **new** tet mesh. The halves inherit velocity and strain, and embedded objects are re-bound by barycentric coordinates — [melon-jelly-webgpu](https://github.com/jojin1709/melon-jelly-webgpu)

### Inferences
- **Realism / performance / effort ranking for this project (judgement, not measured):**
  | Technique | Visual result | Runtime cost (integrated GPU) | Effort | Watertight needed? |
  |---|---|---|---|---|
  | Incision line by painting into a mask render-target (UV space) or DecalGeometry along the tool path | Good for skin incisions; no depth on its own | Very low | Low (2–4 days) | No |
  | Dissolve/discard shader driven by that mask (reveal a layer beneath) | Good; "opens" a layer convincingly when paired with an authored under-layer | Low (one texture lookup) | Low | No |
  | Morph target / shape key "opened" state, blended by tool progress | Very good if authored well in Blender | Very low (GPU vertex blend) | Medium (art time) | No |
  | Skinned flap (bones on wound edges driven by retractor) | Very good for retraction and flaps | Low | Medium | No |
  | Swap to pre-split mesh at a scripted cut point (with an authored cap) | Very good, deterministic | Zero after load | Medium (Blender work per cut) | No for swap (yes if the split is generated by CSG) |
  | Clipping plane + stencil cap | Clean "cross-section"; looks CAD-like unless the cap is textured | 2 extra draws/mesh/plane/frame | Low–medium | **Yes** |
  | Runtime CSG (three-bvh-csg / Manifold) | Real geometric cut | 100s of ms to seconds on high-poly meshes; needs a Worker | Medium–high | **Yes** (except HOLLOW ops on brush A) |
  | Tet-mesh soft-body cutting (XPBD) | Most "real" | High CPU/GPU; see §2 | Very high | Yes (to tetrahedralize) |
- BodyParts3D meshes come from a voxel model and may not be watertight. That rules out stencil capping and normal CSG unless the meshes are repaired first (e.g. Blender voxel remesh or Manifold's mesh repair). HOLLOW_SUBTRACTION (non-manifold A minus watertight B) could cut an open organ surface without a cap. The cut edge would then be open and need an authored "cut face" mesh or shader.
- The robust, cheap pattern is to do any CSG **offline in Blender or once at load time in a Web Worker**, store the resulting pieces, and swap them in at runtime. Per-frame CSG is not viable on student laptops given ~300–1000 ms medians on high-poly operands.
- Retraction via vertex displacement: a vertex-shader offset weighted by distance from the retractor blade (or a few bones on the wound edge) gives a convincing tissue pull at almost no cost. This is the same idea as Ten Minute Physics' embedding of a high-res visual mesh in a coarse control structure (§2).

### Gaps
- No published three-bvh-csg or Manifold timings specifically on organ-sized meshes (BodyParts3D appendix/cecum are likely ~5k–50k triangles). Time a sample mesh to measure this directly.
- I found no three.js-specific tutorial or library for "incision line painting + dissolve reveal" on organs. This is general practice, assembled from decal/render-target techniques.
- Did not verify whether BodyParts3D 4.0 appendix/cecum OBJs are actually watertight. Check this locally (e.g. Blender 3D-Print Toolbox or Manifold's `status()`).

---

## 2. Can soft, deformable tissue run in the browser at 60 fps on integrated GPUs? Is cutting of tet/soft meshes in the browser demonstrated?

### Takeaway
Yes for small, local soft bodies. A few thousand tets with XPBD, plus a high-res visual mesh skinned to a coarse sim mesh, is shown at 60 fps in JS/WASM. Whole-abdomen tissue simulation on an integrated GPU is not realistic. Browser soft-body cutting has been shown (BLISS, MICCAI 2026, plus hobby WebGPU demos), but no open-source, maintained library provides it. Off-the-shelf engines (Jolt, Ammo) have soft bodies but no runtime cutting.

### Cited Findings

**XPBD / Ten Minute Physics (Matthias Müller)**
- Tutorials with live browser demos: #10 "Simple and unbreakable simulation of soft bodies" (tet soft bodies), #12 "100x speedup for soft body simulations", which embeds a detailed visual mesh in a low-res tet sim mesh ([demo](https://matthias-research.github.io/pages/tenMinutePhysics/12-softBodySkinning.html)), #13 a Blender tetrahedralizer plugin, #14 cloth ([demo](https://matthias-research.github.io/pages/tenMinutePhysics/14-cloth.html)), #15 self-collisions, #09 XPBD intro. #16 GPU simulation uses Python + NVIDIA Warp, not WebGPU. **No tutorial covers cutting/tearing or WebGPU** — [Ten Minute Physics index](https://matthias-research.github.io/pages/tenMinutePhysics/index.html)

**Jolt Physics (JoltPhysics.js WASM)**
- The demo site has soft-body demos (cloth, soft cube with volume constraints, friction, gravity, sphere pressure, bend constraint, LRA constraint) and single- and multi-threaded stress tests. The npm package `jolt-physics` ships several builds, including multithreaded+SIMD builds marked "High performance" — [JoltPhysics.js demos](https://jrouwe.github.io/JoltPhysics.js/); [deepwiki summary](https://deepwiki.com/jrouwe/JoltPhysics.js)
- Official limits: soft bodies collide only with rigid bodies (no soft–soft). Constraints cannot act on soft bodies (workaround: set a particle's inverse mass to 0 and drive it by velocity). `SoftBodySharedSettings` "should stay constant" during the body's lifetime. The docs say nothing about runtime tearing, cutting or topology change — [Jolt Physics architecture docs](https://jrouwe.github.io/JoltPhysics/)
- The WASM bindings need manual memory cleanup. Leaks grow the native heap and slow performance over time — [JoltPhysics.js embind PR review](https://github.com/nilo-technologies/JoltPhysics.js/pull/1)
- A web physics comparison recommends Jolt or Ammo for soft bodies, cloth and ropes, and calls Jolt's WASM port more actively maintained than Ammo — [Cinevva web physics guide](https://app.cinevva.com/tutorials/game-physics-libraries)

**Ammo.js (Bullet)**
- The official three.js example `physics_ammo_volume` builds btSoftBody volumes from a merged-vertex BufferGeometry: a 40×25-segment sphere with pressure 250, plus a box, using `btSoftRigidDynamicsWorld` — [three.js source](https://github.com/mrdoob/three.js/blob/dev/examples/physics_ammo_volume.html)
- A 2025/26 comparison lists Ammo.js as the only one of Ammo/Cannon-es/Rapier/Oimo with soft bodies — [mysimulator physics engines comparison](https://www.mysimulator.uk/content/references/physics-engines-comparison.html). No soft-body performance figures were found.

**WebGPU compute soft bodies**
- NeDO playground: a WebGPU compute solver (FP16 GNN, element elasticity, BVH). It falls back to three.js + XPBD when WebGPU is unavailable. Scenes go up to 2,528 verts / 8,424 tets — [nedo-playground](https://github.com/zlyfunction/nedo-playground) ([live](https://zlyfunction.github.io/nedo-playground/))
- threers: a Rust/wgpu "drop-in three.js replacement" with XPBD tet soft bodies on CPU or as WebGPU compute (`web/examples/jelly.html`) — [threers](https://github.com/eugenehp/threers)
- Several WebGPU XPBD tet "jelly" demos exist (melon-jelly, XPBD octopus). **Many are AI-generated single-file demos and are not reviewed code** — [melon-jelly](https://github.com/stozo04/melon-jelly); [XPBD-Soft-Body-Study](https://github.com/violetzyl/XPBD-Soft-Body-Study)
- melon-jelly-webgpu: tet XPBD at a fixed 60 Hz with 10 substeps, plus plane cutting that regenerates tet meshes. It needs Chrome/Edge 113+, Safari 26+, or Chrome Android 12+, and Firefox needs a flag. No FPS figures are given. MIT; built from a prompt to an AI assistant — [melon-jelly-webgpu](https://github.com/jojin1709/melon-jelly-webgpu)

**Browser soft-tissue cutting: the strongest data point**
- BLISS / LiverSurgerySimWeb (2026): an XPBD solver in C++ compiled to WASM (Emscripten) with WebGL 2 rendering and in-browser tetrahedralization. It runs on desktop browsers, Android (AR) and Quest 3 (VR), with Free Cut (plane) and Couinaud segment cut — [LiverSurgerySimWeb](https://github.com/meimeimei1223/LiverSurgerySimWeb) ([live demo](https://meimeimei1223.github.io/LiverSurgerySimWeb/))
  - Presets: Low ≈ 3,665 sim tets / 22,975 visual tets; Mid ≈ 6,485 / 42,070; High ≈ 42,070 / 300,780.
  - Idle FPS: RTX 4070 Chrome 58 / 60 / 28 (Low/Mid/High). Android Adreno 710 browser 34 / 32 / 9. Quest 3 browser 2D 26 / 23 / 17.
  - **License: proprietary, "all rights reserved"; the solver ships as WASM only, and forking, derivative works and reverse engineering are forbidden.** It is a reference and demo, not a usable dependency.
- Old precedent (pre-WebGL, ~2004): "SurfaceChainMail" simulated cutting two tissue layers and pulling them apart in a web browser (VRML/Java) — [PubMed 15458099](https://pubmed.ncbi.nlm.nih.gov/15458099)
- Hobby WebGL2 "Surgery-Simulator" game: a burr removes real bone geometry, plus "localized damped tissue deformation" — [LostTNT/Surgery-Simulator](https://github.com/LostTNT/Surgery-Simulator)

**Peer-reviewed cutting algorithms (desktop, for background)**
- Tet cutting state machine (Bielser et al., Pacific Graphics 2003, older): processes arbitrary intersections in tet meshes in real time — [PDF](https://cg.informatik.uni-freiburg.de/publications/2003_PG_cuttingStateMachine.pdf)
- PBD with topology modification by tet subdivision (CAVW 2015) — [Stony Brook PDF](https://www3.cs.stonybrook.edu/~qin/research/2015-cavw-real-time-haptic-manipulation.pdf). Hybrid optimization progressive PBD cutting keeping rest and sim configurations (CAD 2023) — [ScienceDirect](https://www.sciencedirect.com/science/article/abs/pii/S0010448523000933). XPBD real-time liver simulator (Scientific Reports 2025) — [PMC12283924](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12283924/)
- iMSTK's practical approach: cut by **removing tetrahedral elements**. This avoids buffer reallocation, since vertices are never added or removed, and tracks surface changes locally — [Kitware VESS blog](https://www.kitware.com/virtual-endoscopic-surgical-simulator-aims-to-improve-surgical-training/)

### Inferences
- Calibrating from BLISS: an RTX 4070 holds ~58–60 fps at ~3.7k–6.5k sim tets with ~23k–42k visual tets, and a mobile Adreno 710 manages ~32–34 fps. A typical Intel Iris Xe / AMD Radeon integrated laptop GPU will likely fall between those two. The XPBD solve is CPU/WASM, so CPU speed matters as much as the GPU. **Budget ≤ ~2–4k tets for any live soft body** and skin the high-res BodyParts3D mesh to it (Ten Minute Physics #12 pattern).
- For this procedure, only a few structures benefit from real dynamics: the appendix being delivered and dangling, and the mesoappendix sheet. A small hand-written JS XPBD solver is ~200–400 lines following Ten Minute Physics #10/#12/#14. A particle chain or rope for the appendix and a cloth patch for the mesoappendix are cheaper and more controllable than bringing in Jolt.
- Jolt/Ammo add WASM size, manual memory management, and no cutting. Their main value would be rigid collisions between tools and tissue, which hand tracking does not really need.
- "Cutting" a cloth-like mesoappendix in XPBD can be done by deleting distance constraints along the cut path (tearing). This is a far smaller job than tet remeshing. Ten Minute Physics does not cover it, so treat it as team R&D.

### Gaps
- No measured FPS for JoltPhysics.js or Ammo.js soft bodies on integrated GPUs was found.
- No open-source (permissively licensed) browser library that does tet cutting was found. BLISS is proprietary, and the WebGPU jelly demos are unreviewed AI-generated code.
- WebGPU availability on the team's target laptops/browsers (Linux Chrome, Firefox) was not checked. Firefox needs a flag per melon-jelly's README, which may be out of date.
- The Berndt/Torchelsen/Maciel "Efficient Surgical Cutting with Position-Based Dynamics" paper only showed up as a citation. Its venue and PDF were not retrieved.

---

## 3. Open-source surgical simulation engines (SOFA, iMSTK, others): licences, cutting/suturing, browser support

### Takeaway
SOFA (LGPL core) and iMSTK (Apache-2.0) are capable C++ desktop engines. iMSTK is now **archived/discontinued**. Neither has an official or known WebAssembly/browser build. Using them would mean a desktop app or a server streaming results, which does not fit "ordinary student laptops in a browser". Use them as algorithm references, not dependencies.

### Cited Findings
- SOFA core is LGPL ("permissive and non-contaminating"). Topology containers (points … tetrahedra/hexahedra) support topological changes. Plugins add "cutting, suturing, etc., using possibly haptics" — [SOFA features](https://www.sofa-framework.org/about/features/)
- SOFA's topology-change design propagates topological events (cutting, refinement) to other components. The original application was cataract-surgery simulation (~2008, older) — [Springer chapter](https://link.springer.com/chapter/10.1007/978-3-540-70521-5_16)
- In practice the SofaCarving plugin cuts by **deleting elements** that collide with the instrument (used in LapGym/sofa_env) — [LapGym arXiv 2302.09606](https://arxiv.org/html/2302.09606v1)
- The Filasofia authors state that "rupture and cutting simulation are not available in SOFA" and built separate plugins for cut-path registration and online remeshing. **This conflicts with SOFA's own marketing.** Most likely element removal exists but true cut-path remeshing is not built in — [Filasofia arXiv 2311.14508](https://arxiv.org/html/2311.14508)
- I found no SOFA WebAssembly/Emscripten port, demo or discussion. Searches returned only generic Emscripten material — [search result context: Emscripten](https://github.com/emscripten-core/emscripten)
- iMSTK: Apache-2.0, C++, with XPBD as the main method, continuous collision detection, SPH, haptics and Unity/Unreal compatibility. Suturing covers needle–tissue, needle–thread and thread–thread interactions — [Frontiers in VR 2023 paper](https://www.frontiersin.org/journals/virtual-reality/articles/10.3389/frvir.2023.1130156/full); [LICENSE](https://gitlab.kitware.com/iMSTK/iMSTK/-/blob/master/LICENSE)
- **iMSTK is archived:** "support and development of iMSTK has been discontinued. This project is archived. Its data is read-only." A mirror exists at github.com/Kitware/iMSTK — [GitLab (archived)](https://gitlab.kitware.com/iMSTK/iMSTK); [GitHub mirror](https://github.com/Kitware/iMSTK)
- iMSTK cutting is "discrete mesh based" (`PbdObjectCutting`): it "can only cut once in an instance, so it is not suitable for continuous cutting". Example scenes are PBDThinTissueCut and PBDTissueCut. There are also `PbdObjectTearing` and `PbdObjectBurning` — [iMSTK Cutting docs](https://imstk.gitlab.io/Cutting.html)
- iMSTK tet tissue can use volume+distance constraints, or FEM constraints, which are "more accurate … but much slower" — [PbdModel.md](https://gitlab.kitware.com/iMSTK/iMSTK/-/blob/master/Docs/Dynamical_Models/PbdModel.md)
- Other open engines (not browser): CRESSim-MPM, a Material Point Method library in Unity with scalpel cutting and suturing — [arXiv 2502.18437](https://arxiv.org/pdf/2502.18437)

### Inferences
- A browser port of SOFA or iMSTK would be a large Emscripten project (Qt/OpenGL/filesystem dependencies) far beyond a student team's scope. A server-side SOFA instance streaming meshes to the browser is possible but adds latency, hosting cost and one sim instance per user.
- iMSTK's "remove tets instead of remeshing" and "one discrete cut" designs fit a scripted educational procedure well. A team can copy the idea (hide or remove faces or elements in a pre-authored region) without the engine.

### Gaps
- Licences of individual SOFA plugins (SofaCarving etc.) were not confirmed. Only the core is confirmed LGPL.
- The archive date for iMSTK was not retrieved.
- Not checked: other open engines such as Vega FEM, PhysX 5 FEM soft bodies, or the BLISS solver's commercial availability.

---

## 4. Realistic wet-tissue rendering in three.js: materials, SSS, textures, blood

### Takeaway
MeshPhysicalMaterial with clearcoat (wet film), sheen or specular tweaks, and good normal/roughness maps plus an environment map gets most of the "wet organ" look for an affordable per-pixel cost. Use true SSS (three.js SubsurfaceScatteringShader or screen-space SSS) or transmission sparingly on a laptop GPU. Blood that looks good and costs little comes from layered textures: an animated mask or flow texture, a few sprite or particle drips, and decals. Commercial simulators use the same layered approach. Fluid simulation is not needed.

### Cited Findings

**Materials**
- MeshPhysicalMaterial adds clearcoat (+ roughness, normal maps), sheen (+ colour/roughness), transmission, thickness, attenuationColor/Distance, iridescence, anisotropy, specularIntensity/Color and dispersion. `iridescenceThicknessRange` is deprecated since r187 (use min/max). With transmission, keep `opacity = 1` — [three.js docs: MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)
- Cost guidance from the docs: "MeshPhysicalMaterial has a higher performance cost, per pixel, than other three.js materials. Most effects are disabled by default, and add cost as they are enabled." "For best results, always specify an environment map." No per-feature costs are given — [three.js docs](https://threejs.org/docs/pages/MeshPhysicalMaterial.html)
- three.js includes `SubsurfaceScatteringShader` (addon). It is a fast Blinn-Phong SSS ShaderMaterial, **not** an extension of MeshPhysicalMaterial — [example source](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_materials_subsurface_scattering.html). Reasonable starting uniforms (from the TroisJS wrapper): thicknessDistortion 0.4, thicknessAmbient 0.01, thicknessAttenuation 0.7, thicknessPower 2, thicknessScale 4 — [TroisJS SubSurfaceMaterial](https://troisjs.github.io/guide/materials/sub-surface-material)
- Screen-space SSS skin demo in three.js (with variance shadow maps, DoF, filmic tonemapping; older) — [derschmale skin SSS](https://www.derschmale.com/lab/doodles/skinsss/build/)
- In skin, ~94% of reflectance is subsurface. Red scatters most widely and blue least, which argues for a reddish attenuation/thickness colour — [Wikipedia: Subsurface scattering](https://en.wikipedia.org/wiki/Subsurface_scattering)

**Free textures**
- CC0: TextureCan "Bloody Organ, Intestine or Flesh" (Substance-based, 1K/2K/4K + SBSAR) — [TextureCan Flesh tag](https://www.texturecan.com/tag/Flesh/); the same asset is mirrored as CC0 at [RawCatalog](https://rawcatalog.com/en/asset/2365/). 3DTextures.me "Meat Raw 001" and "Organic Matter 001" (diffuse/normal/roughness/AO/displacement), tagged CC0 — [3dtextures.me animal tag](https://3dtextures.me/tag/animal/)
- Free but royalty-free (not CC0): BlendKit "Meat Muscle Tissue", "Flesh" etc. — [BlendKit](https://www.blendkit.com/asset-gallery-detail/94894191-9c0e-4954-a87f-a421b0bc3442/); RenderHub Flesh PBR 4K — [RenderHub](https://www.renderhub.com/nudelkopf/flesh-pbr-material). Check each licence before use.

**Blood and bleeding**
- Unity reference architecture (open source, Unity 6/URP 17): TissueBlood overlay on exposed tissue, RenderTexture "rivulets" painted onto skin, wound-bed blood sized to the cut, and flipbook decal trails — [unity-surgical-blood](https://github.com/ramalingamthangamani/unity-surgical-blood)
- A research VR bleeding simulator (Quest 2, Unity 2022.3) used a GNN to predict bleeding. Visuals came from a **custom HDRP unlit shader graph**, i.e. shader-based and not a fluid sim — [PMC13230400](https://pmc.ncbi.nlm.nih.gov/articles/PMC13230400/)
- Older paper: a low-cost GPU method for bleeding and smoke in VR surgical simulators. It notes earlier simulators "ignored or simulated bleeding using highly simplified techniques" because of CPU competition — [ResearchGate](https://www.researchgate.net/publication/266632120_Real-Time_Simulation_of_Bleeding_and_Smoke_Effects_in_Virtual_Reality_Environment)
- A GPU texture-based fluid method from a patent for "simulating fluid movement" for medical training games: fluid volume is stored in textures over vertex columns and moved between neighbours until level, settling into pools, with vertex positions sampled from a position texture. **The assignee was not confirmed (possibly Level Ex)** — [US 11928404](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11928404)

### Inferences
- Suggested starting material for organs (judgement; tune by eye): MeshPhysicalMaterial with a CC0 flesh albedo and normal map, roughness ~0.35–0.5, clearcoat 0.6–1.0 with clearcoatRoughness 0.05–0.15 for the wet film, a slight warm sheen (sheenColor pinkish, sheen 0.2–0.4), and a reddish attenuationColor only if transmission is used. Add a small HDRI environment map (PMREM). Peritoneum and mesentery can use a thinner, more glossy and slightly translucent variant (opacity/alphaHash rather than transmission).
- Transmission in three.js WebGLRenderer adds an extra render of opaque objects into a transmission render target. This is from general knowledge of the renderer and **was not confirmed by the docs page fetched here**. On integrated GPUs, avoid transmission on large organ surfaces and prefer a cheap wrap-lighting/SSS term via `onBeforeCompile` or TSL.
- Blood budget for a laptop: (1) a UV-space "blood mask" render target painted along the incision, which the organ shader reads to darken, tint and raise clearcoat. (2) 50–200 instanced sprite droplets with simple gravity, collected into the mask when they land. (3) A scrolling or flipbook "ooze" texture on the wound bed. (4) Gauze action reduces the mask value (a "blot" mechanic). Together these cost a few draw calls and one render-target update per frame.
- Screen-space fluid or SPH blood is unnecessary for an educational simulator and expensive on integrated GPUs. Commercial and research simulators fake bleeding with shaders too (above).

### Gaps
- I found no measured per-feature cost of clearcoat, sheen or transmission on integrated GPUs, and no three.js tutorial that combines MeshPhysicalMaterial with SSS for organs.
- Did not find open, real-tissue photogrammetry textures for appendix/cecum specifically. All found textures are generic "flesh/meat".
- No three.js-native screen-space fluid demo was verified.

---

## 5. Real browser-based surgical/dissection simulators with cutting, and what commercial simulators do visually

### Takeaway
Linkable browser simulators that show real cutting are rare. BLISS (2026, proprietary, live demo) is the clear state of the art, plus a few hobby and AI-generated WebGL/WebGPU demos. Commercial leaders rely on authored content and shader effects (Touch Surgery, Osso VR) or on proprietary in-house fluid and soft-body tech (Level Ex, FundamentalVR with haptics), not on open, general cutting physics.

### Cited Findings
- **BLISS** (browser liver surgery simulator, MICCAI 2026 workshop, Strasbourg, 27 Sep 2026): XPBD in WASM with plane and segment cutting. Live demo at https://meimeimei1223.github.io/LiverSurgerySimWeb/. Proprietary licence — [GitHub](https://github.com/meimeimei1223/LiverSurgerySimWeb)
- **WebGL teaching tools without cutting** (2012, older): a WebGL/X3D "Real-Time Web3D Surgical Teaching Tool" and the LiverAnatomyExplorer viewer — [Springer](https://link.springer.com/chapter/10.1007/978-3-642-28502-8_70); [ResearchGate](https://www.researchgate.net/publication/256846853_The_LiverAnatomyExplorer_A_WebGL-based_Surgical_Teaching_Tool)
- **Hobby/demo**: Surgery-Simulator web game (bone burr removes geometry) — [GitHub](https://github.com/LostTNT/Surgery-Simulator); melon-jelly-webgpu plane slicing of a tet soft body — [GitHub](https://github.com/jojin1709/melon-jelly-webgpu)
- **Touch Surgery**: an iOS/Android app with "realistic 3D animation graphics" and a "cognitive task algorithm". The user drags a finger to perform each step, which plays a 3D animation. ~10–20 steps per procedure, Learn and Test modes. An RCT with medical students found it effective for cognitive training in laparoscopic cholecystectomy (sources 2013–2017) — [iMedicalApps 2013](https://www.imedicalapps.com/2013/01/touch-surgery-app-surgeons-operations-virtual-patients/); [iMedicalApps 2014](https://www.imedicalapps.com/2014/01/touch-surgery-app-android-simulation-education/); [RCS Bulletin](https://publishing.rcseng.ac.uk/doi/10.1308/rcsbull.2015.353)
- **Osso VR**: built in Unity, and **intentionally stylized, not photorealistic**, partly to avoid the uncanny valley. The goal is sequence-of-events and tool familiarity rather than "minute precision" (2017 source, older) — [Medgadget 2017](https://www.medgadget.com/2017/09/beyond-gaming-osso-vr-already-transforming-surgical-training.html)
- **FundamentalVR / Fundamental XR**: soft-tissue capability (≈2021) built on its "Haptic Intelligence Engine" with kinesthetic force feedback. Its metrics include "respect for tissue" and economy of movement. One article notes haptics still cannot reproduce the subtle give of soft tissue layers — [IVRHA](https://ivrha.org/fundamentalvr-unveils-soft-tissue-capabilities/); [OPNews 2021](https://www.opnews.com/2021/09/fundamentalvr-unveils-soft-tissue-capabilities-that-will-kill-off-the-cadaver-in-surgical-training/17126); [Reality Atlas 2026](https://www.reality-atlas.com/blog/best-vr-platforms-surgical-training)
- **Level Ex**: GDC 2019 talk "Bloody Design: Gameplay, Fluid Physics and Rendering From the Inside-Out". Its 3D fluid and soft-body tech won at SIGGRAPH 2018 Real-Time Live — [GDC 2019 session](https://schedule2019.gdconf.com/session/bloody-design-gameplay-fluid-physics-and-rendering-from-the-inside-out-presented-by-level-ex-inc/865416). The CEO describes real-time fluids and soft tissue across visible light, ultrasound and X-ray, mostly on **mobile GPUs**, with ray-marched mucus (2020) — [ACM SIGGRAPH Blog](https://blog.siggraph.org/2020/03/real-time-ray-tracing-and-level-ex.html/)
- **VirtaMed LaparoS**: VirtaMed's physics engine integrated into Unity, with realistic bleeding — [Unity blog](https://unity.com/blog/industry/mixed-reality-surgical-training-with-the-virtamed-laparos-simulator)

### Inferences
- The products with the most users for cognitive and procedural training (Touch Surgery, Osso VR) put **correct step sequence, tool choice and recognisable anatomy** ahead of physically exact cutting. That matches the goals of an educational appendectomy trainer with webcam or mouse input and no haptics.
- Level Ex shows that convincing blood on low-power (mobile) GPUs is possible with GPU texture and shader techniques. This supports the texture-based blood approach in §4.

### Gaps
- No primary-source video breakdown of how Osso VR or FundamentalVR render incisions or bleeding today (2025–26). The available sources are old or marketing.
- No Level Ex technical paper describing the actual algorithms. The patent assignee is unconfirmed.
- I found no browser-based **appendectomy** simulator with cutting.

---

## 6. Recommendation: best realism per unit of effort for each appendectomy step (small student team)

### Takeaway
Build a **scripted, state-machine-driven procedure on authored geometry**, with cheap GPU tricks: mask-painted incisions with a dissolve reveal, morph or skinned openings, vertex-shader retraction, pre-split meshes swapped at cut moments, and texture-based blood on MeshPhysicalMaterial wet tissue. Add one small hand-written XPBD element (an appendix rope/chain and optionally a mesoappendix cloth patch) for "live" feel. Do any CSG offline or at load time in a Worker. Skip SOFA/iMSTK, runtime tet cutting and fluid simulation. Rough total: **~6–9 person-weeks** on top of the existing OR scene and tool-picking UI.

### Cited Findings (evidence the recommendation rests on)
- Authored-animation step training is effective for cognitive procedural learning (Touch Surgery RCT), and leading VR trainers deliberately avoid photorealism — [RCS Bulletin](https://publishing.rcseng.ac.uk/doi/10.1308/rcsbull.2015.353); [Medgadget](https://www.medgadget.com/2017/09/beyond-gaming-osso-vr-already-transforming-surgical-training.html)
- Runtime CSG is too slow and fragile for per-frame use on high-poly meshes (median 0.3–1 s; three-bvh-csg valid on 22/1000 hard pairs per an interested-party benchmark), and it needs watertight input — [Polydera 2026](https://polydera.com/algorithms/browser-mesh-boolean-libraries-2026); [three-bvh-csg](https://github.com/gkjohnson/three-bvh-csg)
- Live tet soft bodies hold ~60 fps only at a few thousand tets even on a desktop RTX 4070 in the best browser cutting simulator, and its code cannot be reused — [LiverSurgerySimWeb](https://github.com/meimeimei1223/LiverSurgerySimWeb)
- The Ten Minute Physics demos give small, readable JS references for XPBD soft bodies, skinning a high-res mesh to a coarse sim, and cloth — [Ten Minute Physics](https://matthias-research.github.io/pages/tenMinutePhysics/index.html)
- Stencil capping needs closed meshes. r3f-cutter offers single-plane clip and cap in R3F — [threejs-viewer #259](https://github.com/CEAD-group/threejs-viewer/issues/259); [r3f-cutter](https://github.com/r3f-cutter/r3f-cutter)
- Shader- or texture-based bleeding is the norm even in research and commercial simulators — [unity-surgical-blood](https://github.com/ramalingamthangamani/unity-surgical-blood); [PMC13230400](https://pmc.ncbi.nlm.nih.gov/articles/PMC13230400/)

### Inferences (per-step plan; effort in person-days for 1 developer, plus Blender art time where noted)

**Foundation (do first)**
- *Asset prep* (3–5 d): in Blender, repair or voxel-remesh BodyParts3D appendix, cecum, ileum, mesoappendix and artery to watertight, reduce to ~5–20k tris each, and unwrap UVs, because painting masks need clean UVs. Author an abdominal-wall layer stack (skin → subcutaneous fat → external oblique aponeurosis → internal oblique/transversus → peritoneum) as separate thin shells around McBurney's point, since BodyParts3D does not give a surgical-window layer stack. Export glTF with morph targets.
- *Wet-tissue material kit* (2–3 d): a shared MeshPhysicalMaterial preset (clearcoat wet film, sheen, CC0 flesh normal/roughness, HDRI env) plus an `onBeforeCompile` or TSL hook reading a per-mesh "cut/blood mask" texture.
- *Mask painting system* (3–4 d): raycast the tool tip (from the MediaPipe or mouse ray) against a three-mesh-bvh-accelerated mesh, take the UV, and stamp into a per-organ R8/RGBA render target. One stamp shader serves incision, blood and gauze-blot.
- *Blood system* (3–5 d): mask-driven tint and gloss, an instanced droplet pool (≤200), an ooze flipbook on the wound bed, and a gauze "blot" that lowers the mask.

**Steps**
1. **Skin incision at McBurney's point** (3–4 d): show a guide line, and score the tool path against it as an assessment metric. The scalpel paints the incision mask, and a thin dark line plus blood bead appear along the painted path. When the stroke is complete, blend a morph target that parts the skin edges and dissolve-discard the skin inside the mask to reveal the yellow fat shell. *Realism: high for little effort.*
2. **Opening abdominal wall layers** (5–8 d incl. art): the same mask, dissolve and morph pattern per layer. The aponeurosis is cut along its fibres, the muscle is split with a "spread" gesture (morph), and the peritoneum is lifted with forceps (a small vertex "tent" displacement around the grasp point) and then incised. Each layer is a state in the Zustand step machine.
3. **Retracting** (2–4 d): a few bones on each wound edge (skinned shells), or a vertex-shader displacement field centred on the retractor blade, follow the retractor (clamped to limits). Reuse it for every layer, since all shells share the edge bones.
4. **Delivering the appendix** (5–7 d): a hand-written XPBD particle chain (~20–40 particles) along the appendix centreline, with the high-res appendix mesh skinned to it (Ten Minute Physics #12 idea, simplified to a rope). The base is pinned to the cecum, and forceps grab the tip particle. The cecum and ileum stay kinematic with a slight vertex "jiggle". *This is where live physics pays off most.*
5. **Clamping and dividing the mesoappendix** (4–6 d): clamps snap to authored anchor points (validation zones). Division means scissors trigger a swap from the intact mesoappendix to a pre-split pair (authored in Blender, or produced once at load by three-bvh-csg or Manifold in a Worker). Dissolve the split edge in over ~0.3 s and add a blood ooze decal. Optional stretch goal: a mesoappendix XPBD cloth patch, torn by deleting constraints along the scissor path (+5–8 d, R&D risk).
6. **Ligating the appendicular artery** (3–4 d): the ligature is a TubeGeometry along a CatmullRom curve that tightens. A morph or vertex-shader "pinch" narrows the artery under the tie. The artery colour darkens distally. If the artery is cut before ligation, show a bleeding event (pulsing droplet emitter + mask growth) as feedback on the error.
7. **Ligating and cutting the appendix base** (3–5 d): the same pinch-and-tie for the base ligature(s). The cut is a swap to a pre-split appendix, a stump plus a free appendix that becomes a detached rigid or XPBD body the user removes. Cap the cut faces with authored "mucosa" caps, or r3f-cutter stencil caps if the meshes are watertight. Add a small blood or mucosa tint on the stump. Optional: stump inversion as a morph.
8. **Closing** (4–6 d): reverse the layer morphs in order, each layer closing when the user "sutures" it. Each stitch places an instanced stitch mesh and a short tube segment along the incision path. Skin closure uses staple or suture decals along the painted incision line, with the incision mask faded to a healed line.

**Totals (rough):** foundation ~11–17 d plus steps ~29–44 d, about **40–60 person-days (≈6–9 person-weeks)**. That is ~3–4 calendar weeks for a 2–3 person team working in parallel (art/Blender, shader/material, interaction/XPBD). Expect 60 fps on integrated GPUs if: total visible tris stay ≤ ~300k, MeshPhysicalMaterial features are limited to clearcoat + sheen (no transmission on large surfaces), there is at most one live XPBD chain plus one small cloth, mask render targets are ≤1024², and shadows are limited to one light.

**Explicitly not recommended for this project:** runtime per-frame CSG; general tet-mesh cutting; SOFA or iMSTK (desktop-only, and iMSTK is archived); Jolt/Ammo soft bodies (no cutting, extra WASM and memory complexity for little gain); SPH or screen-space fluid blood; heavy SSS or transmission on large organ surfaces.

### Gaps
- Effort estimates are judgements, not sourced. Validate them with a 1-week spike on step 1 (incision mask, dissolve, morph, blood) and step 4 (XPBD appendix chain) on a target laptop.
- Integrated-GPU frame budgets above are extrapolated from BLISS desktop/mobile numbers and three.js doc guidance, not measured on Intel Iris Xe or AMD integrated GPUs.
- Whether MediaPipe hand tracking at webcam rates (~30 Hz) plus XPBD plus PBR rendering fits in one main thread was not researched. Running hand tracking or CSG in Web Workers is likely needed.
