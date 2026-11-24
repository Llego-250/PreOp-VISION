# Anatomy asset intake: SRS Appendix A candidates

Downloaded on 24 Nov 2026 for the Phase 0 asset audit (SRS §7.4–7.6, Feasibility Gate A, decision D-02).

**Status:** Open Anatomy 3D (male) is integrated as the only viewer model `open-anatomy-3d-male` v0.1.0-pv2 (see `frontend/README.md`); the earlier generated placeholder was removed. The other packages are candidate inputs only. Nothing here is approved for production. Each package still has to pass the SRS §7.6 workflow (review terms → inspect → map → validate → optimise → publish), and the product owner still has to decide D-02.

**Layout:** one folder per library. Each holds the model payload, the upstream license and attribution files, a `SHA256SUMS` file, and a `PROVENANCE.md` record (ASSET-001/002).

**What git tracks:** only `README.md`, each `PROVENANCE.md` and each `SHA256SUMS`. The payloads are git-ignored because they are large binaries, and GitHub rejects files over 100 MB.

**Safety:** downloads are untrusted data. Do not run scripts that came with them, and do not install the Z-Anatomy Blender template.

## Register

| Library | Folder | Payload | Format | License | Web-ready? |
|---|---|---|---|---|---|
| Open Anatomy 3D | `open-anatomy-3d/` | Male + female bodies, 147 named structures, `catalog.json` | GLB (meshopt) | **CC BY 4.0** | **Yes:** drops into the current viewer pipeline |
| Anatomy Atlas | `anatomy-atlas/` | Male muscle / tendon / bone model (126 muscles), `manifest.json` | GLB | **CC BY-SA 4.0** (share-alike) | Yes, but muscles only |
| Human Atlas | `human-atlas/` | BodyParts3D male, 2,234 meshes, 3,432 FMA concepts, `atlas.json` | Custom binary chunks (`.bin.gz`) | Data **CC BY 4.0**; code MIT | No: needs a converter to GLB |
| Z-Anatomy | `z-anatomy/` | Blender app template (`Startup.blend`, 307 MB), Z-Biomechanics, TA2 terminology CSV | `.blend` inside `.zip`/`.7z` | **CC BY-SA 4.0** (share-alike) | No: export from Blender |
| BodyParts3D 4.0 | `bodyparts3d/` | IS-A and PART-OF trees (≈2,200 + 1,258 meshes), part lists, relations | OBJ (mm, Z-up) | **CC BY 4.0** (README of 27 Feb 2025; OBJ headers still say CC BY-SA 2.1 JP) | No: convert, simplify, GLB |
| NIH 3D | not downloaded | Individual entries, licensed per model | various | varies per entry | Pick specific entries first |
| Layered Human | not downloaded | A desktop app; its repo is about 3.4 GB of application code | — | content CC BY-SA, code MIT (per SRS) | Reference for interaction patterns only (SRS) |

## Audit notes (for Gate A)

- **Fastest path:** use **Open Anatomy 3D** as the full-body reference model. It has one named glTF node per structure, is in metres with Y up and feet at y = 0, and is meshopt-compressed, which the viewer already decodes. Licensing is CC BY 4.0, with attribution covering BodyParts3D, HuBMAP and MakeHuman.
  - **Coverage gap:** organs are whole meshes only. There are no liver lobes, no portal vein or hepatic arteries, no biliary tree and no nerves or plexuses. The liver study profile's 3D links (layers, presets, tour steps) need finer segmentation.
- **Finer segmentation:** BodyParts3D 4.0 (raw OBJ, or the Human Atlas repackaging) has separate meshes for vessels and organ parts. It needs a conversion step (mm/Z-up → m/Y-up, simplification, GLB, manifest). That is ASSET-008/009 work, which is best done in Blender or with gltf-transform.
- **Share-alike sources (Z-Anatomy, Anatomy Atlas):** any derivative model must also be CC BY-SA 4.0. The product owner should confirm that is acceptable before using them.
- **Attribution:** whichever packages are chosen, the attribution text must be shown in the app (§7.6 "Publish") and recorded in the manifest's `license_and_provenance`.
