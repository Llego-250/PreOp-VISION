# Free 3D assets for a browser surgical simulator: instruments, operating room, lighting/materials, gloved hands

Method note: Sketchfab numbers (licence label, face count, GLB download size, texture count and max resolution, publish date, likes) come from the public Sketchfab Data API v3, queried live on 2026-12-16 with `downloadable=true`. A model showing up there means its page was live and downloadable on that date. "GLB size" is the size of Sketchfab's auto-converted GLB, before any optimisation. Example query: [Sketchfab API search](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=surgical%20instruments). I did not open the models visually, so quality judgements rest on polycount, texture set, the creator's description and community likes, not on inspecting the meshes.

## Q1. Surgical instruments for an open appendectomy (and the licence rules that apply to every item)

### Takeaway
No single free CC BY set covers the whole appendectomy tray at web-friendly quality. The best route is to mix CC BY Sketchfab models: a light VR-oriented set for scissors and forceps, separate scalpel, forceps, retractor and needle-holder models, and the heavy but complete "Surgical instruments" set by Wenschel for clamps and needles, after decimation. The most accurate instrument set found, made by Charité and NMY, is CC BY-NC: usable only while the app stays non-commercial. Fab/Sketchfab "Free Standard", CGTrader Royalty-Free and Blendkit Royalty-Free licences all require you to stop end users extracting the asset, which a plain three.js GLB cannot do. Avoid them.

### Cited Findings

**Licence rules that apply to all items**
- Sketchfab's licence list maps "CC Attribution" to CC BY 4.0 ("Author must be credited. Commercial use is allowed."), CC BY-SA 4.0 ("Modified versions must have the same license"), CC BY-ND 4.0 ("Modified versions can not be distributed"), CC BY-NC 4.0 ("No commercial use") and CC0 1.0 ("Credit is not mandatory"). "Free Standard" and "Standard" point to sketchfab.com/licenses and are not Creative Commons licences. — [Sketchfab API /v3/licenses](https://api.sketchfab.com/v3/licenses)
- CC BY 4.0 requires: "You must give appropriate credit, provide a link to the license, and indicate if changes were made." It also says: "You may not apply legal terms or technological measures that legally restrict others from doing anything the license permits." — [CC BY 4.0 deed](https://creativecommons.org/licenses/by/4.0/deed.en)
- Fab Standard License (which now covers Sketchfab "Standard" and "Free Standard" content): when you distribute a Project to end users you "must restrict end users from extracting or otherwise using Content outside of the Project", and you "may not Distribute Content on a standalone basis to third parties". The Fab summary page itself only says you may not "Resell or redistribute the asset for free on a standalone basis". — [Fab EULA (clauses as quoted in search results)](https://www.fab.com/eula?lang=en); [Licenseware wiki summary of Fab EULA s.5(a), effective 2024-10-01](https://wiki.licenseware.io/wiki/fab-and-epic-content-licensing/)
- Sketchfab added "Free Standard" so creators can attach a NoAI tag. Sketchfab CC BY content moved to Fab under its CC licence, and Sketchfab Standard content moved to the Fab Standard licence. Epic has said Sketchfab will eventually become "view-only". — [Sketchfab announcement (mirrored)](https://milled.com/sketchfab/expanded-standard-license-and-upcoming-changes-to-sketchfabs-terms-of-use-35J-LfFwYxg9yqAH); [Epic forum thread](https://forums.unrealengine.com/t/what-will-happen-to-free-downloadable-sketchfab-assets/2039791)
- A three.js resources guide warns: "Read its redistribution terms before using a Fab asset in a web viewer where the GLB is downloadable from the page". It also says CC BY-ND should be avoided because "optimising the mesh can count as modifying it", and that CC BY-NC is for "Personal and non-commercial projects only". — [threejsresources.com](https://threejsresources.com/3d-software/find-and-generate-3d-assets)
- CGTrader Royalty-Free: models "may not be sold, given, or assigned to any other person or entity in the form it is downloaded". Games are allowed "when its in proprietary format and measures are in place to prevent the end users from gaining access to the work". An older forum post says many CGTrader freebies are actually CC, so each page's licence has to be checked. — [CGTrader forum: commercial use of free RF model](https://www.cgtrader.com/forum/general-discussions/can-i-commercial-use-a-free-model-with-royally-free-license); [CGTrader forum: License](https://www.cgtrader.com/forum/selling-buying-3d-models/license); [CLO guide on RF licences (2026)](https://connect.clo-set.com/explore/guides/sourcing-commercial-3d-clothing-assets-indie-games)
- BlenderKit was renamed Blendkit on 23 June 2026. It offers only "Royalty-free licence" or "CC0 licence". Royalty-free allows use in games and apps only where users cannot extract the files as-is, while CC0 allows redistribution. — [Blendkit creator terms 2026](https://www.blendkit.com/terms-and-conditions-for-creators-2026/); [Blendkit review (secondary)](https://blendedboris.com/our-blog/tpost/blenderkit-addon-asset-library)
- The Sketchfab search results contain spam uploads labelled CC BY (e.g. "Download Angel Engine Build…", "Buy Oxycodone…"). Licence labels on uploads by unknown users are not proof of authorship. — [Sketchfab API search "surgery room"/"patient monitor"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=surgery%20room)

**Complete sets / trays**
- "Surgical instruments" by Wenschel. CC BY 4.0, 1,202,202 faces, GLB 59.6 MB, 2 textures @1024, published 2024-07-08, 90 likes. The creator lists "a scalpel for soft tissues, a scalpel for hard tissues, surgical scissors, clamps, clamps for needles, surgical needles, a kidney-shaped tray, a hook for holding tissues". — [Sketchfab page](https://sketchfab.com/3d-models/surgical-instruments-bd0ad0180f5148f1b3b331b8ebe6e494)
- "VR Surgical Tool Set" by vaulted.dev. CC BY 4.0, 15,460 faces, GLB 4.6 MB, 14 textures @1024, 2023-09-17, 117 likes. Contains "three scissors, one pincette, a paper towel, and a bonus syringe". The creator calls it "performance-optimized" and suited to "Medical Simulations". — [Sketchfab page](https://sketchfab.com/3d-models/vr-surgical-tool-set-c61f5a8aa3c14ec192428de4b1ad9c42)
- "SURGICAL INSTRUMENT" by ferofluid. CC BY 4.0, 11,726 faces, GLB 1.7 MB, 1 texture @2048, 2018-03-09, 717 likes (the most-liked result). The description says only "surgical instrusment or medical tools. only displacement and normal map", so the included instruments are not listed. — [Sketchfab page](https://sketchfab.com/3d-models/surgical-instrument-2971a44d334b45ff926792e92a6bcee7)
- "Surgery Tools Height Rez" by Hijazi.Abed. CC BY 4.0, 164,590 faces, GLB 11.0 MB, 6 textures @2048, 2022-11-27, 370 likes, "Designed In blender Texturing In Substance Painter". Contents not listed. — [Sketchfab page](https://sketchfab.com/3d-models/surgery-tools-height-rez-bb50a69f7d4b4e37b83b89af8a210e4a)
- "Basic surgical instruments" by lsirabella. CC BY 4.0, 38,652 faces, GLB 2.9 MB, no textures, 2026-08-30. Contains "Molt periostal elevator, arterial forceps, tilley forceps, tissue forceps, lane tissue forceps". — [Sketchfab page](https://sketchfab.com/3d-models/basic-surgical-instruments-fde4da61ef8041688ae6a7a792260d15)
- **Flag, CC BY-NC:** "Surgical Instruments collection" by Digital Surgery (Charité). 614,712 faces, GLB 18.2 MB, no textures, 2024-08-20. The instruments "have been accurately modelled and recreated by NMY Mixed-Reality Communication GmbH". The required credit text is "Christopher Remde, Moritz Queisner, 2024, Experimental Surgery, Charité Universitätsmedizin Berlin & NMY Mixed-Reality Communication GmbH". — [Sketchfab page](https://sketchfab.com/3d-models/surgical-instruments-collection-46f5799ca36240efae3abec6e61d4c8a)
- **Flag, CC BY-NC:** "Surgical / Instrument table collection" by Digital Surgery. A photogrammetric reconstruction of Charité sterile instrument tables: 36,181 faces, GLB 15.3 MB, 3 textures @8192, 2024-08-09. — [Sketchfab page](https://sketchfab.com/3d-models/surgical-instrument-table-collection-a1fcfeab1ad646638089655e8b6f0e2b)
- **Flag, CC BY-NC-SA and unsuitable:** "Surgery Set" by Matt LeMoine. "An old set of rusty surgical tools… Victorian-era". — [Sketchfab page](https://sketchfab.com/3d-models/surgery-set-264a4565116d45abbd5131d9b91a537f)
- "Medical Props" by coa white (a three-tier instrument trolley). CC BY 4.0, 102,126 faces, GLB 23.9 MB, 6 textures @2048, published 2026-08-23, 107 likes. Trays are filled with "bottles, metal containers, surgical trays, bowls, scissors, and other small instruments", with a "worn metal" finish. — [Sketchfab page](https://sketchfab.com/3d-models/medical-props-4b2e1a4c3f13432b9a0bc15355b27632)
- "Medical Supplies Collection" by Miguel Adão. CC BY 4.0, 87,456 faces, GLB 44.6 MB, 47 textures @2048, 669 likes. Includes "A tray; Needles; … A Pack of Gloves; … Bandages; … A Mask". — [Sketchfab page](https://sketchfab.com/3d-models/medical-supplies-collection-eae9fc470e674c458791cf00b892340f)

**Individual instruments**
- Scalpel, "Scalpel" by Medicz. CC BY 4.0, 1,870 faces, GLB 3.6 MB, 3 textures @2048, 2024-07-27, 76 likes. — [Sketchfab page](https://sketchfab.com/3d-models/scalpel-e932802ea2144a0ea8f4d694c0eaf21d)
- Scalpel, "Pair of Scalpels" by Sousinho. CC BY 4.0, 2,696 faces, GLB 16.7 MB, 6 textures @2048, 2022-11-23, 160 likes. "one clean and the other bloody… PBR texures @2k". — [Sketchfab page](https://sketchfab.com/3d-models/pair-of-scalpels-219198b5a6a34f87bdc417e2706f9482)
- Scalpel, "Scalpel" by miraclejudy3. CC BY 4.0, 27,016 faces, GLB 0.9 MB, no textures, 2023-05-03. — [Sketchfab API search "scalpel"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=scalpel)
- Tissue forceps, "Medical Forceps" by Fhay.Alonso. CC BY 4.0, 31,850 faces, GLB 5.3 MB, 3 textures @1024, 2024-08-22. Described as "High poly… Textured with Substance Painter. Realistic PBR textures". — [Sketchfab page](https://sketchfab.com/3d-models/medical-forceps-46e4d6704bcb42d0a0ea907275e3c780)
- Retractor, "Retractor V1" by Judith Solomon. CC BY 4.0, 38,438 faces, GLB 3.3 MB, 3 textures @4096, 2025-03-21. "created for a C-Section VR Simulation… optimized for Unity". The retractor type is not named. — [Sketchfab page](https://sketchfab.com/3d-models/retractor-v1-39b64baa59fd4acfb8adf68fec0186de)
- Needle holder, "Surgical_needle Holder" by Mmmighty_Atom. CC BY 4.0, 9,668 faces, GLB 1.9 MB, 1 texture @2048, 2026-03-14, no description, 0 likes. — [Sketchfab page](https://sketchfab.com/3d-models/surgical-needle-holder-24864e4443df42f5b1439eea4631f136)
- Scissors, "Medical Scissors 1" by 2301253. CC BY 4.0, 7,286 faces, GLB 0.2 MB, no textures, 2021-05-08. — [Sketchfab page](https://sketchfab.com/3d-models/medical-scissors-1-38885408402e4a368053de6961fe59a1)
- Gauze, "Gauze" by erikbaender. CC BY 4.0, 1,292 faces, GLB 20.1 MB (4 textures @2048), 2026-06-11. "Gauze and plaster" by centronina3d: CC BY 4.0, 45,412 faces, 13.4 MB, 1 texture @8192. "Gauze 10x10cm" by guardiano is **CC BY-NC**. — [Sketchfab API search "gauze"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=gauze)
- Suture: the search for "suture" found no suture-and-curved-needle model, only skull "sutures" and a rough "Suture Pad" (CC BY 4.0, 114,688 faces, no textures, "Rough model of a suture pad"). — [Sketchfab page (Suture Pad)](https://sketchfab.com/3d-models/suture-pad-731e3b6b61484bc6a970f78fc96e1f4c)
- Searches for "hemostat", "mosquito forceps" and "metzenbaum" returned 0 downloadable results. "army navy", "kelly" and "mayo scissors" returned only unrelated models. — [Sketchfab API search "hemostat"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=hemostat)
- Sketchfab's CC0 results for "medical"/"surgical" are museum scans of historical objects, e.g. a Science Museum "Amputation Saw" (CC0, 32,054 faces, 3.8 MB). There are no modern instruments. — [Sketchfab API search medical@cc0](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=medical&license=cc0)
- NIH 3D is a portal of "over 12,000 digital 3D assets" with a "Hardware & Devices" category. The surgery-related hits were COVID-era surgical-mask straps (e.g. 3DPX-013765, CC-BY), not instruments. — [NIH 3D](https://3d.nih.gov/); [NIH 3D entry 3DPX-013765](https://3d.nih.gov/entries/3dpx-013765)
- Poly Haven (CC0) has no surgical instruments. Its relevant models are "Medical Tape", "Medical Box", "Wheelchair 01", "Metal Stool 01–03" and "Tool Cart". — [Poly Haven API models list](https://api.polyhaven.com/assets?t=models)

### Inferences
- For a student educational app that is never monetised, the CC BY-NC Charité/NMY collection is probably the highest-fidelity instrument geometry available and is legally usable with the exact credit text. If the app might ever be commercialised, hosted by a company or used in paid courses, it has to be swapped out. Untextured geometry plus an ambientCG brushed-steel material would look consistent.
- Hinged instruments (scissors, haemostats, needle holder, forceps) need two separately pivoting parts so the hand can open and close them. Check that each downloaded model has separate blade meshes. If a model is a single fused mesh, splitting it in Blender is a small job.
- Army-Navy, Langenbeck and Richardson retractors are geometrically simple (a bent flat blade with a handle). Modelling them in Blender (about 1–2k triangles each), or in code with an ExtrudeGeometry along a path, is likely faster and more accurate than any free download found. The same goes for a curved suture needle (a 3/8-circle torus arc) and the thread (a TubeGeometry along a dynamic curve), which also needs to deform at runtime anyway.
- Gauze swabs are best made procedurally: a slightly displaced plane with an ambientCG woven-fabric texture, at a few hundred triangles and well under 1 MB, rather than the 20 MB Sketchfab GLB.
- Licence-safe rule of thumb for this app: CC0 > CC BY > CC BY-SA (a modified model must stay BY-SA) > CC BY-NC (non-commercial only). Never use "Free Standard", "Standard", CGTrader RF or Blendkit RF, because a browser-served GLB can be extracted through devtools.

### Gaps
- I could not inspect meshes visually. Real-world accuracy (correct instrument patterns, separate blades, scale in metres) still needs checking in a glTF viewer before committing.
- No free CC-licensed Army-Navy, Langenbeck or Richardson retractor, Kelly or mosquito haemostat, Metzenbaum or Mayo scissors, or curved suture needle was found as a standalone model. Fab.com, Poly Pizza, Smithsonian Open Access and Printables/Thingiverse could not be searched within this session's budget. Smithsonian and other museum CC0 collections tend to hold historical instruments.
- The full Fab EULA text could not be fetched (the page is JS-rendered). The "restrict end users from extracting" wording comes from search-result quotations of fab.com/eula and the Licenseware wiki.

## Q2. Operating room environment (table, lights, anaesthesia machine, monitor, trolley/Mayo stand, drapes, or a full scene)

### Takeaway
The most realistic free OR, a photogrammetry scan of a Charité operating room, is CC BY-NC and 46.6 MB with 8K textures. The best CC BY alternatives are a full "Hospital operating room" scene (823k faces, 30.7 MB, very heavy) and a set of individual CC BY props: an operating table, a lights-plus-table-plus-console set, ceiling monitors, a patient monitor and an instrument trolley. No free CC Mayo stand, surgical drape, or human-made anaesthesia machine was found. Build the room shell, Mayo stand and drapes procedurally with CC0 materials.

### Cited Findings
- **Flag, CC BY-NC:** "Charité University Hospital – Operating Room" by ChrisRE (also on the Digital Surgery account). Photogrammetric, 334,808 faces, GLB 46.6 MB, 4 textures @8192, 1,440 likes. Users are asked to cite Queisner M. et al., "VolumetricOR…", Surg Innov 2022. — [Sketchfab page](https://sketchfab.com/3d-models/charite-university-hospital-operating-room-9ec46c4d615a4581a235eebfb162f574)
- "Hospital operating room" by Chenchanchong. CC BY 4.0, 823,652 faces, GLB 30.7 MB, 16 textures @2048, published 2025-10-10, 86 likes, no description. — [Sketchfab page](https://sketchfab.com/3d-models/hospital-operating-room-a27400a73f4a43fbb1dda30031cb91c2)
- "Operating Theatre" by James Norling. CC BY 4.0, 153,068 faces, GLB 4.9 MB, no textures, 2019-03-12, 174 likes. "A small scene made from a series of old projects". — [Sketchfab page](https://sketchfab.com/3d-models/operating-theatre-8cc8f47e444944bc9c17582e00618056)
- **Flag, CC BY-NC:** "Operating Theatre" by Matt LeMoine (48,213 faces, 66.6 MB). — [Sketchfab API search "operating theatre"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=operating%20theatre)
- Operating table, "Operating Table" by shashkinv1ad. CC BY 4.0, 46,400 faces, GLB 71.7 MB (11 textures @4096), 2021-01-29, 812 likes (the most-liked OR prop). A separate "Operating Table, High Poly" has 1,157,494 faces and no textures. — [Sketchfab page](https://sketchfab.com/3d-models/operating-table-e3a4512227d34b098e2ef0d11c8a80fd); [High-poly page](https://sketchfab.com/3d-models/operating-table-high-poly-dddfd66649b74288a4e538b19931586b)
- "Realistic Medical Equipment and Accessories Set" by daonware. CC BY 4.0, 70,937 faces, GLB 4.2 MB, 4 textures @2048, 2024-12-02. Includes a "Surgical Bed with Adjustable Parts", "dual-arm surgical lights" and a "Medical Equipment Console" with screens and cables. — [Sketchfab page](https://sketchfab.com/3d-models/realistic-medical-equipment-and-accessories-set-5460fb2767c6468eb88466d2555d273b)
- "Hospital Operating Room/Examination Bed" by Chenchanchong. CC BY 4.0, 72,381 faces, GLB 2.6 MB, 8 textures @512, 2025-07-29. — [Sketchfab page](https://sketchfab.com/3d-models/hospital-operating-roomexamination-bed-e3d748837ab14ef3aab1348faa20991d)
- Surgical lights: "Surgery Lights" by JakeBradley is CC BY 4.0, 1,808 faces, 0.1 MB, no textures (low detail). **Flag, CC BY-NC:** "Surgical Light" by barbodoji (39,516 faces, 9.9 MB, 4 textures @2048, "clean and optimized topology"). — [Surgery Lights](https://sketchfab.com/3d-models/surgery-lights-cd1a94129c6b40e1839bdf7a69832bf9); [Surgical Light (NC)](https://sketchfab.com/3d-models/surgical-light-53a5881441f94e4d8c7b6464d6f13c72)
- Ceiling monitors, "Operating Room Roof Monitors" by kareem.elgayyar. CC BY 4.0, 91,218 faces, GLB 2.8 MB, no textures, 2026-09-21. — [Sketchfab page](https://sketchfab.com/3d-models/operating-room-roof-monitors-359aea63962d467cb81b42d942870644)
- Patient monitor, "Patient Monitor" by Ram-je. CC BY 4.0, 156,478 faces, GLB 4.7 MB, no textures, 2026-03-09. "VitaCore-X" by Brian Trepanier is CC BY 4.0 (95,747 faces, 5.0 MB), but it is a fictional futuristic device with a "holographic projection interface". "patient monitor" by inth04 is **Free Standard (avoid)**. — [Patient Monitor](https://sketchfab.com/3d-models/patient-monitor-80db1fb4584d4feea54936ea640d00db); [VitaCore-X](https://sketchfab.com/3d-models/vitacore-x-medical-equipment-137fab1732d04990b896aca769cd39fe)
- Anaesthesia machine: "Anesthesia Machine on a Medical Cart" by kkso199 is CC BY 4.0, 793,091 faces, GLB 27.2 MB, and "was generated using Meshy". "anesthesia machine" by aman7830 is **Free Standard (avoid)**. — [Sketchfab page (Meshy-generated)](https://sketchfab.com/3d-models/anesthesia-machine-on-a-medical-cart-6b28fafc23244ef9a47e84dbde09b5a4); [Sketchfab API search "anesthesia machine"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=anesthesia%20machine)
- Scrub sink, "Scrubbing Sink" by Judith Solomon. CC BY 4.0, 76,964 faces, GLB 9.2 MB, 3 textures @4096, 2023-10-04. — [Sketchfab page](https://sketchfab.com/3d-models/scrubbing-sink-482c7f05a1544620ae78cc702b763101)
- Instrument trolley: "Medical Props" by coa white (CC BY 4.0, a three-tier cart with trays; see Q1). — [Sketchfab page](https://sketchfab.com/3d-models/medical-props-4b2e1a4c3f13432b9a0bc15355b27632)
- Searches for "mayo stand" and "surgical drape" returned no relevant downloadable models. — [Sketchfab API search "mayo stand"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=mayo%20stand)
- **Flag, CC BY-NC:** "The entire set of hospital furniture" by KotovV.04 (1,998,000 faces, 71.4 MB). — [Sketchfab API search "surgery room"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=surgery%20room)

### Inferences
- For integrated laptop GPUs, a full-room scan or scene (30–47 MB, 300k–820k faces) is a poor fit. A lighter, more controllable approach: a simple box room built in code (walls, floor, ceiling) with CC0 tile and paint materials, plus 4–6 decimated CC BY props. Camera focus stays on the patient and instrument area, so background props can be decimated hard (10–30k triangles each).
- The daonware set is the best value-for-size OR prop: table, dual surgical lights and console for 4.2 MB raw. The shashkinv1ad table looks more detailed but ships 11 × 4K textures (71.7 MB), which need resizing to 1K and KTX2 compression.
- The Meshy-generated anaesthesia machine (793k faces for a background prop) shows what AI output usually looks like: dense triangles and a single baked texture. Use it only after heavy decimation, or leave the anaesthesia machine out or keep it simple.
- A Mayo stand is a tray on a single telescoping post with a U-base, a few hundred triangles to model. Drapes are best as planes or simple cloth meshes with a tinted ambientCG fabric texture and an opening (fenestration) over the right lower quadrant.

### Gaps
- None of the CC BY OR scenes were inspected visually. The content of Chenchanchong's "Hospital operating room" is not described by the creator.
- Fab.com free assets, Poly Pizza, CGTrader/TurboSquid freebies and Blendkit CC0 assets were not individually searched for OR equipment. Even when found, their RF/Standard licences would be unsuitable unless explicitly CC0 or CC BY.

## Q3. Lighting and materials (HDRIs, stainless steel, drapes, tiles)

### Takeaway
Poly Haven has three CC0 hospital HDRIs ("Hospital Room", "Hospital Room 2", "Children's Hospital"), plus many studio HDRIs that suit polished metal reflections. ambientCG (CC0) has brushed-steel materials (Metal009–012), white wall and floor tiles, white plastics and woven fabrics. That covers every material the OR needs, free and without attribution.

### Cited Findings
- Poly Haven and ambientCG assets are CC0. Poly Haven's FAQ adds "you cannot claim to be the author or re-license the assets as they are", and for ambientCG "credit is appreciated but not required". The same guide recommends 1K or 2K ambientCG downloads for the web. — [threejsresources.com summary of the licence pages](https://threejsresources.com/3d-software/find-and-generate-3d-assets) (primary pages: polyhaven.com/license, ambientcg.com/license)
- Poly Haven indoor HDRIs relevant to a clinical interior:
  - `hospital_room` ("Hospital Room", by Oliksiy Yakovlyev, tags bed/table/hospital/lamp/medical/operation, max 17000×8500). File sizes: 1K .hdr 1.3 MB / .exr 1.0 MB; 2K .hdr 5.3 MB; 4K .hdr 21.8 MB.
  - `hospital_room_2` ("Hospital Room 2", photography Dimitrios Savva, processing Jarod Guest, tags medical/healthcare/clean/clinical, max 20480×10240, published 2024).
  - `childrens_hospital` (Oliksiy Yakovlyev, high contrast, artificial light).
  - Neutral studio options: `cyclorama_hard_light`, `monochrome_studio_01–04`, `photo_studio_01`.
  — [Poly Haven API indoor HDRIs](https://api.polyhaven.com/assets?t=hdris&c=indoor); [hospital_room info](https://api.polyhaven.com/info/hospital_room); [hospital_room files](https://api.polyhaven.com/files/hospital_room)
- Poly Haven CC0 textures relevant to an OR: `floor_tiles_02/04/06/08`, `long_white_tiles`, `interior_tiles`, `rubber_tiles`, `linoleum_brown`, `old_linoleum_flooring_01`, `metal_plate`, `metal_plate_02`, `leather_white`, and cotton/jersey fabrics (`cotton_jersey`, `bi_stretch`). — [Poly Haven API textures list](https://api.polyhaven.com/assets?t=textures)
- ambientCG CC0 materials:
  - Brushed steel: `Metal009`, `Metal010`, `Metal011`, `Metal012` (tags brushed, scratches, silver, steel); `MetalPlates001–003`; brushed circular aluminium `Metal051A–C`.
  - White tiles: `Tiles107`, `Tiles105`, `Tiles133A` (clean, modern), `Tiles136A`, `Tiles036` (subway); white terrazzo `Tiles040`.
  - Fabric: `Fabric036` (clean, smooth, woven), `Fabric082A` (fine, grey, woven), `Fabric030`.
  - Plastics: `Plastic010` (smooth white), `Plastic013A` (white).
  - Rubber: only black gym-floor rubbers (`Rubber001–004`).
  — [ambientCG API brushed metal](https://ambientcg.com/api/v2/full_json?type=Material&q=brushed%20metal); [ambientCG API tiles white](https://ambientcg.com/api/v2/full_json?type=Material&q=tiles%20white); [ambientCG API fabric](https://ambientcg.com/api/v2/full_json?type=Material&q=fabric)

### Inferences
- Polished instrument steel looks convincing mainly because of what it reflects. Use `hospital_room` (or `hospital_room_2`) at 1K–2K as `scene.environment` (PMREM), not as a visible background. The 1K .hdr is 1.3 MB. Add one strong key light from the surgical-light position. Instrument material: MeshStandardMaterial with metalness 1, roughness about 0.15–0.3, plus an ambientCG Metal011/012 roughness and normal map at 1K for the brushed grain.
- Surgical drapes: tint a woven ambientCG fabric (Fabric036) the usual blue-green and give it high roughness. Floors and walls: Tiles133A or Tiles107 at 1K with texture repeat.
- No attribution is needed for Poly Haven or ambientCG, but crediting them in the credits screen is good practice.

### Gaps
- I did not verify whether any Poly Haven HDRI was shot inside an actual operating theatre. `hospital_room` is tagged "operation", but its description was not retrieved.
- ambientCG download sizes at 1K were not retrieved. Typically a few MB per material zip, but unverified.

## Q4. Hands driven by MediaPipe landmarks, and surgical gloves

### Takeaway
The clear first choice is the WebXR Input Profiles "generic-hand" (left.glb/right.glb). It is MIT-licensed, about 94 KB each, 2,314 triangles, one untextured material, and skinned with exactly the 25 WebXR joint names that three.js's XRHandMeshModel already uses. That makes it tiny, legally redistributable and easy to drive from MediaPipe's 21 landmarks after a simple mapping. Give it a glove look with a physical material. Realistic textured CC BY Sketchfab rigged hands exist, but they use unknown bone naming and are heavier.

### Cited Findings
- three.js `XRHandMeshModel` loads by default from `https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/` + `${handedness}.glb`. It accepts a custom `path`/`loader`, has no material parameter, and drives a skinned mesh through 25 joints (`wrist`, `thumb-metacarpal`…`thumb-tip`, and `index/middle/ring/pinky-finger-metacarpal`, `-phalanx-proximal`, `-phalanx-intermediate`, `-phalanx-distal`, `-tip`). — [three.js XRHandMeshModel.js](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/webxr/XRHandMeshModel.js)
- The `@webxr-input-profiles/assets` package (npm latest 1.0.20) ships an MIT LICENSE ("Copyright (c) 2019 Amazon"). The repo README says "Assets are available under MIT license", with a trademark caveat that applies to manufacturer controller models. — [webxr-input-profiles assets (GitHub)](https://github.com/immersive-web/webxr-input-profiles/tree/main/packages/assets); [LICENSE.md via jsDelivr](https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/LICENSE.md)
- I downloaded and inspected the generic-hand GLB in this session. left.glb is 94,572 bytes and right.glb 94,004 bytes. Each has 1 skinned mesh, 2,314 triangles, 1 material ("Default_Material"), 0 textures and 1 skin with 25 joints in WebXR naming. It was exported with "Khronos glTF Blender I/O v3.3.32". — [generic-hand left.glb](https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/left.glb)
- MediaPipe Hand Landmarker returns 21 landmarks per hand: 0 WRIST; 1–4 THUMB_CMC/MCP/IP/TIP; 5–8 INDEX_FINGER_MCP/PIP/DIP/TIP; 9–12 MIDDLE; 13–16 RING; 17–20 PINKY_MCP/PIP/DIP/TIP. It gives normalised image landmarks, "21 3D keypoints per hand in real-world meters" (world landmarks), and a Left/Right handedness label that refers to the subject's hand, so a mirrored image flips it. Web package: `@mediapipe/tasks-vision`. — [MediaPipe Hand Landmarker guide](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker)
- The Ultraleap Unity Plugin is Apache-2.0 ("Copyright 2025 Ultraleap Limited") and includes sample hand assets such as "LoPoly Rigged Hand Left/Right". No separate licence for the hand meshes was found. — [ultraleap/UnityPlugin](https://github.com/ultraleap/UnityPlugin); [LICENSE.md](https://github.com/ultraleap/UnityPlugin/blob/develop/LICENSE.md); [Ultraleap upgrade guide](https://docs.ultraleap.com/xr-and-tabletop/xr/unity/further-guidance/upgrading-plugin-version.html)
- Mixamo: usable "royalty-free in personal, commercial and non-profit projects", but per Adobe staff you may not "sell or redistribute the raw character or animation files on their own". — [threejsresources.com (quoting Adobe FAQ/forum)](https://threejsresources.com/3d-software/find-and-generate-3d-assets)
- Sketchfab rigged-hand options:
  - "Rigged hand" by Elena FF: **CC BY-SA 4.0**, 28,994 faces, GLB 3.8 MB, 3 textures @2048, 1 animation, "realistic texturing".
  - "First Person hands rigged" by David Fischer: CC BY 4.0, 8,152 faces, GLB 0.4 MB, no textures, "for shooters or VR applications".
  - "Hand" by Zulkhan: CC BY 4.0, 27,758 faces, GLB 1.0 MB, no textures, rigged.
  - "FPS-Arms" by dennish2010 is **CC BY-NC**. "hands animation" by hugocolauto is **Free Standard (avoid)**.
  — [Rigged hand](https://sketchfab.com/3d-models/rigged-hand-eae97cc2a742413cb5338ab942b12c1e); [First Person hands rigged](https://sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db); [Hand](https://sketchfab.com/3d-models/hand-2357fc26996545b99db0bff16d87efa6); [Sketchfab API search "rigged hand"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=rigged%20hand)
- Glove props and textures (static, not rigged):
  - "Realistic Surgical Glove with Folds Texture" by Jingfu Chen: CC BY 4.0, 13,232 faces, GLB 11.3 MB, 3 textures @4096, made for a medical animation.
  - "Rubber Med Gloves" by KOMODOZ: CC BY 4.0, 37,440 faces, 3.2 MB, 3 textures @2048, 153 likes.
  - "Latex Gloves Fallen" by abdillaamy: CC BY 4.0, 13,392 faces, 1.0 MB.
  - "Medical glove" by artem.gavrylin: CC BY 4.0, 8,016 faces, 3.6 MB.
  — [Surgical glove with folds](https://sketchfab.com/3d-models/realistic-surgical-glove-with-folds-texture-38ab320219b647b19c77dfbc66c6e43a); [Rubber Med Gloves](https://sketchfab.com/3d-models/rubber-med-gloves-free-to-download-ef128b0efbb1461c8c0f37b83b5f17af); [Latex Gloves Fallen](https://sketchfab.com/3d-models/latex-gloves-fallen-bd695b3f7ecf48dab7898c0a8b9a9840); [Medical glove](https://sketchfab.com/3d-models/medical-glove-aad80b48516f46f585daecb3cb7fce61)
- Full gloved characters: "Nurse Surgical Rigged" (CC BY 4.0, 35,512 faces, 22.6 MB, "face maks, gloves and shoes") and "FREE DOWNLOAD: Male surgical doctor…" by deep3dstudio (CC BY 4.0, 99,998 faces, 45.4 MB, 8K textures). — [Nurse Surgical Rigged](https://sketchfab.com/3d-models/nurse-surgical-rigged-0abc982946cf445fa6c0b68a20e1514f); [Sketchfab API search "surgical glove"](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=surgical%20glove)

### Inferences
- **Mapping MediaPipe to the WebXR joints (my derivation from the two naming schemes, not from a cited mapping):**
  - WebXR joints sit at the base of the named bone, so MediaPipe `*_MCP` maps to `*-phalanx-proximal`, `*_PIP` to `-intermediate`, `*_DIP` to `-distal` and `*_TIP` to `-tip`.
  - Thumb: CMC maps to `thumb-metacarpal`, MCP to `thumb-phalanx-proximal`, IP to `thumb-phalanx-distal`, TIP to `thumb-tip`.
  - MediaPipe has no points for the four finger-metacarpal bases. Interpolate them, e.g. about 15–25% of the way from WRIST to each MCP.
  - Drive bone rotations by aiming each bone at its child landmark (look-at / quaternion from the rest direction), not by setting positions. Use world landmarks (in metres) for hand shape and the image landmarks plus a depth heuristic for placing the hand in the scene. Mirror handedness when the webcam image is mirrored.
- Glove look on the generic hand: replace `Default_Material` in the `onLoad` callback with a `MeshPhysicalMaterial`. Nitrile blue or latex cream, roughness about 0.4–0.55, a small `sheen` and low `clearcoat` for the rubber sheen. Optionally add a tiling fold normal map (e.g. baked from the CC BY Jingfu Chen glove, with attribution) via triplanar or the model's UVs. The generic hand has 0 textures and its UVs were not checked, so a normal map may need UVs to be added in Blender.
- The generic hand's 2,314 triangles look slightly smooth and toy-like up close. For more realism, retarget the CC BY "Hand" (Zulkhan, 27.7k faces) or the CC BY "First Person hands" to the WebXR joint names in Blender, rename the bones and export GLB. The CC BY-SA "Rigged hand" is the most realistic textured one, but modified versions must stay CC BY-SA.
- The Ultraleap hands are Apache-2.0, so redistribution is fine with the licence included, but they are Unity assets and would need FBX-to-GLB conversion and rig renaming. That is more work than the generic hand for little gain.

### Gaps
- UV layout of the generic-hand GLB was not inspected, so it is unknown whether a glove normal map can be applied without re-UVing.
- I found no published, cited MediaPipe-to-WebXR joint mapping. The mapping above is derived and should be tested.
- Ultraleap hand-mesh polycounts and formats were not verified.

## Q5. AI 3D generation as a fallback (quality on thin metal instruments; licence and ownership)

### Takeaway
AI generators are a weak fit for thin, reflective, hinged instruments. Outputs are single fused, dense meshes with baked textures, so blades cannot open and close. They also add licence complications. TRELLIS.2 (MIT, self-hosted, about 24 GB of GPU memory) is the cleanest licence. Hunyuan3D 2.x does not license use or display of outputs in the EU, UK or South Korea. Meshy's and Tripo's free tiers give CC BY 4.0 outputs that must credit the tool. Use AI only for background props, if at all.

### Cited Findings
- Hunyuan3D 2.1 Community License (release date June 13, 2025):
  - "THIS LICENSE AGREEMENT DOES NOT APPLY IN THE EUROPEAN UNION, UNITED KINGDOM AND SOUTH KOREA". Territory is "the worldwide territory, excluding the territory of the European Union, United Kingdom and South Korea".
  - Section 5(c) covers "Output or results… outside the Territory" as "unlicensed and unauthorized". Section 6(d): "Tencent claims no rights in Outputs You generate".
  - A separate licence is needed above "1 million monthly active users".
  — [Hunyuan3D-2.1 LICENSE (GitHub)](https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2.1/main/LICENSE)
- Third-party summaries say the Hunyuan3D-2 (2.0) licence has the same territory exclusion, and that outputs may not be used to improve other AI models. — [respawnstack.com](https://respawnstack.com/tools/hunyuan3d); [deepwiki Hunyuan3D-2.1 licensing](https://deepwiki.com/Tencent-Hunyuan/Hunyuan3D-2.1/7-licensing-and-usage)
- TRELLIS.2-4B (Microsoft):
  - "This model is released under the MIT License". It takes one image and outputs a mesh with PBR materials, at up to 1536³ resolution, and was released December 16, 2025 (arXiv:2512.14692).
  - Its "O-Voxel" representation is claimed to preserve thin structures. A third-party site counters that "thin structures, transparent materials and reflective surfaces are the classic failure cases and remain so here".
  - Self-hosting needs about 24 GB of GPU memory (third-party figure).
  — [Hugging Face model card](https://huggingface.co/microsoft/TRELLIS.2-4B); [freeapihub.com](https://freeapihub.com/ai-models/trellis-2); [2dto3d.app](https://2dto3d.app/open-source-image-to-3d/trellis)
- Meshy:
  - "If you are on a free plan, we grant you a CC BY 4.0 license instead" of ownership. Paid plans are "Private & Customer owned". Suggested credit: "Model created with Meshy – CC BY 4.0 License". Models published to the community page are CC0.
  - The free plan allows downloading up to 10 untextured Meshy 6 Lite models per month. Textured models need a paid plan, per the help-centre summary.
  - The terms prohibit using outputs to train AI.
  — [Meshy help: commercial use/licence](https://help.meshy.ai/en/articles/9992001-can-i-use-meshy-assets-commercially-license-copyright-explained); [Meshy help: free plan](https://help.meshy.ai/en/articles/15696428-what-is-included-on-the-free-plan); [Meshy pricing](https://www.meshy.ai/pricing)
- Tripo: free-tier models are public under CC BY 4.0. One Tripo blog post says commercial use with attribution is allowed. Another Tripo post says the pricing page and the Terms "are not fully aligned" and advises against assuming attribution alone clears commercial use. A December 2026 comparison says free output is non-commercial. — [Tripo blog: commercial use](https://www.tripo3d.ai/blog/commercial-use-ai-3d-models); [Tripo blog: clearest licence](https://www.tripo3d.ai/blog/ai-3d-commercial-use-license); [metacreations Meshy vs Tripo](https://metacreations.com/3d/meshy-vs-tripo/)
- A real example on Sketchfab: the Meshy-generated "Anesthesia Machine on a Medical Cart" is 793,091 faces and 27.2 MB with a single 2K texture. — [Sketchfab page](https://sketchfab.com/3d-models/anesthesia-machine-on-a-medical-cart-6b28fafc23244ef9a47e84dbde09b5a4)

### Inferences
- For a project that may be shown or hosted to users in the EU or UK, Hunyuan3D outputs should be avoided altogether. This matters only if the audience includes those territories, but a public web app cannot easily geofence.
- Fine instruments (scissor blades about 1–2 mm thick, ratchets on haemostats, needle-holder jaws) are where image-to-3D is weakest. The outputs would also not be articulated. Parametric or Blender modelling of these simple shapes is more reliable and gives clean, light meshes.
- If AI is used, TRELLIS.2 output is the least encumbered (MIT). Meshy or Tripo free outputs are fine for a non-commercial student app with a CC BY credit line, but must be decimated (meshoptimizer simplify) before use on the web.

### Gaps
- I found no independent benchmark of AI generators on thin metal instruments specifically. Thin-structure claims come from vendors or resellers.
- Rodin (Hyper3D) free-tier licence terms were not checked within this session's budget.
- Tripo's actual Terms of Service text on "Free Outputs" was not read directly; the sources conflict.

## Q6. Recommendation: best pick per item, total download size, attribution block

### Takeaway
A fully licence-safe CC0/CC BY build is feasible:
- **Hands:** WebXR generic hand (MIT).
- **Lighting and materials:** Poly Haven `hospital_room` HDRI and ambientCG materials (CC0).
- **Instruments, CC BY Sketchfab:** Medicz scalpel, vaulted.dev VR tool set (scissors, forceps), Fhay.Alonso forceps, Solomon retractor, Mmmighty_Atom needle holder, Wenschel set for clamps and needles after decimation.
- **OR props, CC BY Sketchfab:** daonware OR set, coa white trolley, shashkinv1ad table, OR ceiling monitors, patient monitor.
- **Made procedurally:** retractor variants, suture, gauze, drapes, Mayo stand and room shell.

Raw downloads total about 150–210 MB. After decimation and 1K KTX2 textures, a realistic target is roughly 15–30 MB for the whole scene (my estimate, not a measured figure).

### Cited Findings
- Optimisation tooling: `gltf-transform optimize input.glb output.glb --compress draco --texture-compress webp` "Optimize model by all available methods". There are also standalone `meshopt`, `simplify` ("reducing number of vertices"), `weld`, `join` ("reduce draw calls"), `instance` and KTX+Basis `etc1s`/`uastc` commands. — [glTF Transform CLI](https://gltf-transform.dev/cli)
- One three.js guide suggests aiming for "under 2 MB downloaded" per GLB and notes Sketchfab conversions are "rarely web-sized". — [threejsresources.com](https://threejsresources.com/3d-software/find-and-generate-3d-assets)
- The CC BY 4.0 credit must give "appropriate credit, provide a link to the license, and indicate if changes were made". — [CC BY 4.0 deed](https://creativecommons.org/licenses/by/4.0/deed.en)
- Per-item picks, with raw GLB sizes from the Sketchfab API (all CC BY 4.0 unless noted):

| Item | Pick (primary) | Raw GLB | Alternative / note |
|---|---|---|---|
| Scalpel | [Scalpel – Medicz](https://sketchfab.com/3d-models/scalpel-e932802ea2144a0ea8f4d694c0eaf21d) (1,870 faces) | 3.6 MB | [Pair of Scalpels – Sousinho](https://sketchfab.com/3d-models/pair-of-scalpels-219198b5a6a34f87bdc417e2706f9482) (includes a bloody variant, 16.7 MB) |
| Tissue/Adson forceps | [Medical Forceps – Fhay.Alonso](https://sketchfab.com/3d-models/medical-forceps-46e4d6704bcb42d0a0ea907275e3c780) (31,850 faces) | 5.3 MB | "pincette" in the VR Surgical Tool Set |
| Metzenbaum/Mayo scissors | [VR Surgical Tool Set – vaulted.dev](https://sketchfab.com/3d-models/vr-surgical-tool-set-c61f5a8aa3c14ec192428de4b1ad9c42) (3 scissors + forceps, 15,460 faces) | 4.6 MB | Wenschel set |
| Haemostat/Kelly/mosquito | [Surgical instruments – Wenschel](https://sketchfab.com/3d-models/surgical-instruments-bd0ad0180f5148f1b3b331b8ebe6e494) ("clamps"; 1.2M faces, must decimate) | 59.6 MB | [Basic surgical instruments – lsirabella](https://sketchfab.com/3d-models/basic-surgical-instruments-fde4da61ef8041688ae6a7a792260d15) ("arterial forceps", 2.9 MB); Charité/NMY collection is **NC** |
| Needle holder | [Surgical_needle Holder – Mmmighty_Atom](https://sketchfab.com/3d-models/surgical-needle-holder-24864e4443df42f5b1439eea4631f136) (9,668 faces) | 1.9 MB | Wenschel "clamps for needles" |
| Retractors | [Retractor V1 – Judith Solomon](https://sketchfab.com/3d-models/retractor-v1-39b64baa59fd4acfb8adf68fec0186de) | 3.3 MB | Army-Navy/Langenbeck/Richardson: model them yourself (none found) |
| Suture + curved needle | Procedural (TubeGeometry thread + torus-arc needle) | <0.1 MB | Wenschel "surgical needles" |
| Gauze swabs | Procedural plane + ambientCG Fabric036 | <1 MB | [Gauze – erikbaender](https://api.sketchfab.com/v3/search?type=models&downloadable=true&q=gauze) (20.1 MB raw) |
| Instrument trolley/tray | [Medical Props – coa white](https://sketchfab.com/3d-models/medical-props-4b2e1a4c3f13432b9a0bc15355b27632) | 23.9 MB | Charité instrument tables are **NC** |
| Mayo stand, drapes | Procedural + ambientCG fabric/metal | <1 MB | none found |
| Operating table + lights + console | [Realistic Medical Equipment and Accessories Set – daonware](https://sketchfab.com/3d-models/realistic-medical-equipment-and-accessories-set-5460fb2767c6468eb88466d2555d273b) | 4.2 MB | [Operating Table – shashkinv1ad](https://sketchfab.com/3d-models/operating-table-e3a4512227d34b098e2ef0d11c8a80fd) (71.7 MB, 4K textures) |
| Ceiling monitors | [Operating Room Roof Monitors – kareem.elgayyar](https://sketchfab.com/3d-models/operating-room-roof-monitors-359aea63962d467cb81b42d942870644) | 2.8 MB | – |
| Patient monitor | [Patient Monitor – Ram-je](https://sketchfab.com/3d-models/patient-monitor-80db1fb4584d4feea54936ea640d00db) | 4.7 MB | – |
| Anaesthesia machine | Omit, or the Meshy-generated [CC BY model](https://sketchfab.com/3d-models/anesthesia-machine-on-a-medical-cart-6b28fafc23244ef9a47e84dbde09b5a4) after heavy decimation | 27.2 MB | the Free Standard alternative is unsuitable |
| Room shell | Procedural box + ambientCG Tiles133A/Tiles107 + Plastic010 | ~2–6 MB textures (estimate) | full CC BY scene: [Hospital operating room – Chenchanchong](https://sketchfab.com/3d-models/hospital-operating-room-a27400a73f4a43fbb1dda30031cb91c2) (30.7 MB); best realism is Charité scan (**NC**, 46.6 MB) |
| HDRI | Poly Haven [`hospital_room`](https://api.polyhaven.com/files/hospital_room) 1K .hdr (CC0) | 1.3 MB | `hospital_room_2` |
| Gloved hands | WebXR [generic-hand left/right.glb](https://cdn.jsdelivr.net/npm/@webxr-input-profiles/assets@1.0/dist/profiles/generic-hand/left.glb) (MIT) + physical "nitrile" material | 0.19 MB | CC BY [Hand – Zulkhan](https://sketchfab.com/3d-models/hand-2357fc26996545b99db0bff16d87efa6) retargeted |
| Glove texture reference | [Realistic Surgical Glove with Folds – Jingfu Chen](https://sketchfab.com/3d-models/realistic-surgical-glove-with-folds-texture-38ab320219b647b19c77dfbc66c6e43a) | 11.3 MB | only if baking its normal map |

### Inferences
- **Size arithmetic (from the raw GLB sizes above):**
  - Instruments: 3.6 + 5.3 + 4.6 + 1.9 + 3.3 = 18.7 MB without the Wenschel set, about 78 MB with it.
  - OR props: 23.9 + 4.2 + 2.8 + 4.7 = 35.6 MB, plus 71.7 MB if the shashkinv1ad table is used.
  - Hands 0.19 MB and HDRI 1.3 MB.
  - Raw total: roughly 56 MB in the minimal set, about 210 MB in the maximal set.
  - Most of the weight is 2K–4K PNG/JPEG textures and over-dense meshes. Resizing to 1K (512 px for small instruments), compressing to KTX2 (UASTC for normal maps, ETC1S for colour) and applying meshopt plus simplify should bring the scene down to an estimated 15–30 MB. Lazy-loading the instrument GLBs separately from the room would help first paint.
- Pipeline per asset: download the glTF/GLB from Sketchfab, check scale (convert to metres) and pivots in Blender, split hinged parts, then run `gltf-transform` with `weld`, `simplify`, `join`/`instance` and `meshopt`, and finally `etc1s`/`uastc` for KTX2 or `webp` for simplicity. Load in R3F with `useGLTF` plus a KTX2Loader and the Meshopt decoder.
- **Attribution block the app must show** (CC BY items; CC0 and MIT items listed as courtesy). Each modified CC BY item should say "modified":

```
3D assets
- "Scalpel" by Medicz — https://sketchfab.com/3d-models/scalpel-e932802ea2144a0ea8f4d694c0eaf21d — CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) — modified (optimised, textures resized)
- "VR Surgical Tool Set" by vaulted.dev — https://sketchfab.com/3d-models/vr-surgical-tool-set-c61f5a8aa3c14ec192428de4b1ad9c42 — CC BY 4.0 — modified
- "Medical Forceps" by Fhay.Alonso — https://sketchfab.com/3d-models/medical-forceps-46e4d6704bcb42d0a0ea907275e3c780 — CC BY 4.0 — modified
- "Surgical instruments" by Wenschel — https://sketchfab.com/3d-models/surgical-instruments-bd0ad0180f5148f1b3b331b8ebe6e494 — CC BY 4.0 — modified (decimated)
- "Surgical_needle Holder" by Mmmighty_Atom — https://sketchfab.com/3d-models/surgical-needle-holder-24864e4443df42f5b1439eea4631f136 — CC BY 4.0 — modified
- "Retractor V1" by Judith Solomon — https://sketchfab.com/3d-models/retractor-v1-39b64baa59fd4acfb8adf68fec0186de — CC BY 4.0 — modified
- "Medical Props" by coa white — https://sketchfab.com/3d-models/medical-props-4b2e1a4c3f13432b9a0bc15355b27632 — CC BY 4.0 — modified
- "Realistic Medical Equipment and Accessories Set" by daonware — https://sketchfab.com/3d-models/realistic-medical-equipment-and-accessories-set-5460fb2767c6468eb88466d2555d273b — CC BY 4.0 — modified
- "Operating Room Roof Monitors" by kareem.elgayyar — https://sketchfab.com/3d-models/operating-room-roof-monitors-359aea63962d467cb81b42d942870644 — CC BY 4.0 — modified
- "Patient Monitor" by Ram-je — https://sketchfab.com/3d-models/patient-monitor-80db1fb4584d4feea54936ea640d00db — CC BY 4.0 — modified
- (if used) "Operating Table" by shashkinv1ad — https://sketchfab.com/3d-models/operating-table-e3a4512227d34b098e2ef0d11c8a80fd — CC BY 4.0 — modified
- Hand models: WebXR Input Profiles "generic-hand" — https://github.com/immersive-web/webxr-input-profiles — MIT License, Copyright (c) 2019 Amazon (include MIT notice)
- HDRI "Hospital Room" by Oliksiy Yakovlyev, Poly Haven — https://polyhaven.com — CC0
- PBR materials from ambientCG — https://ambientcg.com — CC0
(If the NC Charité/NMY instruments are used: "Christopher Remde, Moritz Queisner, 2024, Experimental Surgery, Charité Universitätsmedizin Berlin & NMY Mixed-Reality Communication GmbH", CC BY-NC 4.0, non-commercial use only.)
```

- The MIT licence requires its copyright and permission notice to be included with copies. Shipping the LICENSE text (e.g. in a /licenses page) satisfies this. This is an inference from standard MIT terms; the notice text is in the cited LICENSE.md.

### Gaps
- The optimised total is an estimate. No asset was actually downloaded and run through gltf-transform in this session, except the generic hand, which was measured.
- Quality rankings between alternatives (e.g. Medicz vs Sousinho scalpel) rest on metadata, not visual review. A 30-minute visual check in a glTF viewer is recommended before locking picks.
- Fab.com free CC-licensed items, Poly Pizza, Smithsonian Open Access and Printables/Thingiverse CAD were not searched in depth, so better free instrument models may exist there.
