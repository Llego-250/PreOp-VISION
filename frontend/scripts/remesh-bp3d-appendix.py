"""
Headless Blender 5.x script: extract BodyParts3D 4.0 appendix-region OBJs,
voxel-remesh to closed single-piece manifold meshes, smooth, decimate,
unwrap UVs (for runtime cut/blood mask painting), and export a Y-up GLB.

Run via:
  bash frontend/scripts/run-blender.sh --python frontend/scripts/remesh-bp3d-appendix.py -- \
    --zip asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip \
    --out /tmp/appendix-region-raw.glb \
    --report /tmp/appendix-region-report.json
"""
import argparse
import json
import math
import os
import sys
import tempfile
import time
import zipfile

import bmesh
import bpy
from mathutils import Vector

STRUCTURES = [
    {
        "fj": "FJ2565",
        "name": "FMA14542_vermiform_appendix",
        "voxel": 0.0004,
        "solidify": 0.0,
        "target_tris": 3000,
        "color": (0.76, 0.34, 0.34, 1.0),
        "roughness": 0.38,
    },
    {
        "fj": "FJ3397",
        "name": "FMA14546_mesoappendix",
        "voxel": 0.0004,
        "solidify": 0.001,
        "target_tris": 2000,
        "color": (0.86, 0.68, 0.32, 1.0),
        "roughness": 0.42,
    },
    {
        "fj": "FJ3410",
        "name": "FMA14811_appendicular_artery",
        "voxel": 0.00025,
        "solidify": 0.0,
        "target_tris": 3000,
        "color": (0.72, 0.11, 0.11, 1.0),
        "roughness": 0.32,
    },
    {
        "fj": "FJ2599",
        "name": "FMA14541_cecum_icj",
        "voxel": 0.0006,
        "solidify": 0.0,
        "target_tris": 5500,
        "color": (0.78, 0.41, 0.40, 1.0),
        "roughness": 0.40,
    },
    {
        "fj": "FJ2598",
        "name": "FMA7208_terminal_ileum",
        "voxel": 0.0006,
        "solidify": 0.0,
        "target_tris": 2500,
        "color": (0.80, 0.45, 0.44, 1.0),
        "roughness": 0.40,
    },
    {
        "fj": "FJ2566",
        "name": "FMA14545_ascending_colon",
        "voxel": 0.0008,
        "solidify": 0.0,
        "target_tris": 4500,
        "color": (0.77, 0.40, 0.39, 1.0),
        "roughness": 0.42,
    },
]


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser()
    parser.add_argument("--zip", required=True, help="Path to isa_BP3D_4.0_obj_99.zip")
    parser.add_argument("--out", required=True, help="Output raw GLB path")
    parser.add_argument("--report", required=False, help="Optional JSON metrics path")
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def measure_mesh(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.edges.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    tris = len(bm.faces)
    bnd = sum(1 for e in bm.edges if len(e.link_faces) == 1)
    non_manifold = sum(1 for e in bm.edges if len(e.link_faces) > 2)
    # Count connected components via BFS on vertices
    bm.verts.ensure_lookup_table()
    visited = set()
    components = 0
    for v in bm.verts:
        if v.index in visited:
            continue
        components += 1
        stack = [v]
        visited.add(v.index)
        while stack:
            cur = stack.pop()
            for e in cur.link_edges:
                nxt = e.other_vert(cur)
                if nxt.index not in visited:
                    visited.add(nxt.index)
                    stack.append(nxt)
    has_uv = len(obj.data.uv_layers) > 0
    bm.free()
    return {
        "triangles": tris,
        "boundary_edges": bnd,
        "non_manifold_edges": non_manifold,
        "components": components,
        "watertight": bnd == 0 and non_manifold == 0,
        "has_uv": has_uv,
    }


def make_wet_material(name, color, roughness):
    mat = bpy.data.materials.new(name=name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.75
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.10
    return mat


def process_structure(zf, spec, tmpdir):
    t0 = time.perf_counter()
    member = f"isa_BP3D_4.0_obj_99/{spec['fj']}.obj"
    obj_path = zf.extract(member, tmpdir)

    before = set(bpy.data.objects)
    # BodyParts3D OBJs are in millimetres, Z-up, Y-back; import raw axes so Z stays up
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    imported = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if not imported:
        raise RuntimeError(f"No mesh imported from {member}")

    obj = imported[0]
    if len(imported) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in imported:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.join()

    obj.name = spec["name"]
    obj.data.name = f"{spec['name']}_mesh"

    # Scale mm -> m and apply transform
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.scale = (0.001, 0.001, 0.001)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    raw_stats = measure_mesh(obj)

    if spec["solidify"] > 0:
        sol = obj.modifiers.new("Solidify", "SOLIDIFY")
        sol.thickness = spec["solidify"]
        sol.offset = 0.0
        bpy.ops.object.modifier_apply(modifier=sol.name)

    remesh = obj.modifiers.new("VoxelRemesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = spec["voxel"]
    remesh.adaptivity = 0.0
    remesh.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier=remesh.name)

    smooth = obj.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.5
    smooth.iterations = 5
    bpy.ops.object.modifier_apply(modifier=smooth.name)

    # Triangulate first so decimate ratio matches exact triangle count
    tri = obj.modifiers.new("Triangulate", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier=tri.name)

    cur_tris = len(obj.data.polygons)
    if cur_tris > spec["target_tris"]:
        dec = obj.modifiers.new("Decimate", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = max(0.02, min(1.0, spec["target_tris"] / float(cur_tris)))
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)

    # Clean normals & Smart UV Project for UV-space cut/blood masks
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()

    mat = make_wet_material(f"mat_{spec['name']}", spec["color"], spec["roughness"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)

    final_stats = measure_mesh(obj)
    elapsed = round(time.perf_counter() - t0, 3)
    return obj, {
        "fj": spec["fj"],
        "name": spec["name"],
        "raw": raw_stats,
        "final": final_stats,
        "seconds": elapsed,
    }


def main():
    args = parse_args()
    clear_scene()
    results = []
    objs = []

    with tempfile.TemporaryDirectory(prefix="bp3d_remesh_") as tmpdir:
        with zipfile.ZipFile(args.zip, "r") as zf:
            for spec in STRUCTURES:
                obj, info = process_structure(zf, spec, tmpdir)
                objs.append(obj)
                results.append(info)

    # Compute combined world bounding box and centre at origin (preserving relative co-registration)
    lo = Vector((float("inf"), float("inf"), float("inf")))
    hi = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            for i in range(3):
                lo[i] = min(lo[i], wc[i])
                hi[i] = max(hi[i], wc[i])
    centre = (lo + hi) * 0.5
    for obj in objs:
        obj.location -= centre
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    t_exp = time.perf_counter()
    bpy.ops.export_scene.gltf(
        filepath=args.out,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    export_sec = round(time.perf_counter() - t_exp, 3)

    summary = {
        "blender_version": bpy.app.version_string,
        "raw_center_offset_m": [round(centre.x, 5), round(centre.y, 5), round(centre.z, 5)],
        "export_seconds": export_sec,
        "raw_glb_bytes": os.path.getsize(args.out),
        "total_triangles": sum(r["final"]["triangles"] for r in results),
        "structures": results,
    }
    print(json.dumps(summary, indent=2))
    if args.report:
        with open(args.report, "w", encoding="utf-8") as f:
            json.dump(summary, f, indent=2)


if __name__ == "__main__":
    main()
