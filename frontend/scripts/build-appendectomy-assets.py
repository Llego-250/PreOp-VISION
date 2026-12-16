"""
Headless Blender 5.x asset generator for the PreOp Vision Open Appendectomy Simulator.

Builds a single co-registered, supine-oriented (anterior = +Y, head = -Z, right = -X) GLB containing:
  1. Remeshed, watertight, UV-unwrapped BodyParts3D 4.0 deep anatomy:
     - Vermiform appendix (intact + pre-split stump & excised specimen with mucosa caps)
     - Mesoappendix (intact + pre-split proximal/distal halves)
     - Appendicular artery (fused from 39 fragments into 1 clean vessel)
     - Ileocolic artery, cecum/ICJ, terminal ileum, ascending colon
  2. Curved 5-layer McBurney abdominal wall incision stack (hand-authored procedural slabs):
     - wall_skin (2 mm), wall_camper_fat (8 mm), wall_eo_aponeurosis (2 mm),
       wall_io_ta_muscle (5 mm), wall_peritoneum (1 mm)
     Each layer has clean UVs and a Blender shape key ("open") that parts the McBurney incision lips.
  3. Exact anchor coordinates JSON (appendix base/tip, mesoappendix clamp, artery tie, base cut)
     for deterministic XPBD rope pinning and surgical validation zones.

Run via:
  bash frontend/scripts/run-blender.sh --python frontend/scripts/build-appendectomy-assets.py -- \
    --zip asset-intake/bodyparts3d/isa_BP3D_4.0_obj_99.zip \
    --out /tmp/appendectomy-field-raw.glb \
    --meta frontend/src/features/simulator/appendectomyAnchors.json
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
from mathutils import Matrix, Vector

DEEP_STRUCTURES = [
    {
        "fj": "FJ2565",
        "name": "FMA14542_vermiform_appendix",
        "voxel": 0.0004,
        "solidify": 0.0,
        "target_tris": 2800,
        "color": (0.76, 0.31, 0.32, 1.0),
        "roughness": 0.36,
    },
    {
        "fj": "FJ3397",
        "name": "FMA14546_mesoappendix_intact",
        "voxel": 0.0004,
        "solidify": 0.001,
        "target_tris": 1800,
        "color": (0.88, 0.70, 0.31, 1.0),
        "roughness": 0.42,
    },
    {
        "fj": "FJ3410",
        "name": "FMA14811_appendicular_artery",
        "voxel": 0.00025,
        "solidify": 0.0,
        "target_tris": 2600,
        "color": (0.76, 0.09, 0.10, 1.0),
        "roughness": 0.30,
    },
    {
        "fj": "FJ3439",
        "name": "FMA14810_ileocolic_artery",
        "voxel": 0.00035,
        "solidify": 0.0,
        "target_tris": 1400,
        "color": (0.72, 0.10, 0.11, 1.0),
        "roughness": 0.32,
    },
    {
        "fj": "FJ2599",
        "name": "FMA14541_cecum_icj",
        "voxel": 0.0006,
        "solidify": 0.0,
        "target_tris": 4500,
        "color": (0.79, 0.42, 0.41, 1.0),
        "roughness": 0.40,
    },
    {
        "fj": "FJ2598",
        "name": "FMA7208_terminal_ileum",
        "voxel": 0.0006,
        "solidify": 0.0,
        "target_tris": 2200,
        "color": (0.82, 0.47, 0.45, 1.0),
        "roughness": 0.40,
    },
    {
        "fj": "FJ2566",
        "name": "FMA14545_ascending_colon",
        "voxel": 0.0008,
        "solidify": 0.0,
        "target_tris": 3800,
        "color": (0.77, 0.40, 0.39, 1.0),
        "roughness": 0.42,
    },
]

# 5 curved abdominal wall layers stacked anterior (+Z in Blender supine = +Y in glTF) to deep organs
WALL_LAYERS = [
    {
        "name": "wall_skin",
        "z_offset": 0.022,
        "width": 0.175,
        "height": 0.155,
        "color": (0.85, 0.67, 0.58, 1.0),
        "roughness": 0.52,
        "coat": 0.20,
        "open_pull": 0.022,
    },
    {
        "name": "wall_camper_fat",
        "z_offset": 0.017,
        "width": 0.168,
        "height": 0.148,
        "color": (0.91, 0.75, 0.34, 1.0),
        "roughness": 0.44,
        "coat": 0.65,
        "open_pull": 0.020,
    },
    {
        "name": "wall_eo_aponeurosis",
        "z_offset": 0.012,
        "width": 0.162,
        "height": 0.142,
        "color": (0.90, 0.87, 0.84, 1.0),
        "roughness": 0.36,
        "coat": 0.72,
        "open_pull": 0.019,
    },
    {
        "name": "wall_io_ta_muscle",
        "z_offset": 0.007,
        "width": 0.156,
        "height": 0.136,
        "color": (0.64, 0.21, 0.22, 1.0),
        "roughness": 0.42,
        "coat": 0.75,
        "open_pull": 0.018,
    },
    {
        "name": "wall_peritoneum",
        "z_offset": 0.002,
        "width": 0.150,
        "height": 0.130,
        "color": (0.86, 0.76, 0.74, 1.0),
        "roughness": 0.26,
        "coat": 0.90,
        "open_pull": 0.017,
    },
]


def parse_args():
    argv = sys.argv
    argv = argv[argv.index("--") + 1 :] if "--" in argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--zip", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--meta", required=True)
    return parser.parse_args(argv)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness, coat=0.75):
    mat = bpy.data.materials.new(name=name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF") if mat.node_tree else None
    if bsdf:
        bsdf.inputs["Base Color"].default_value = color
        bsdf.inputs["Roughness"].default_value = roughness
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
        if "Coat Roughness" in bsdf.inputs:
            bsdf.inputs["Coat Roughness"].default_value = 0.10
    return mat


def world_bbox(obj):
    lo = Vector((float("inf"), float("inf"), float("inf")))
    hi = Vector((float("-inf"), float("-inf"), float("-inf")))
    for c in obj.bound_box:
        wc = obj.matrix_world @ Vector(c)
        for i in range(3):
            lo[i] = min(lo[i], wc[i])
            hi[i] = max(hi[i], wc[i])
    return lo, hi


def unwrap_and_smooth(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()


def process_bp3d_structure(zf, spec, tmpdir):
    member = f"isa_BP3D_4.0_obj_99/{spec['fj']}.obj"
    obj_path = zf.extract(member, tmpdir)

    before = set(bpy.data.objects)
    # BP3D OBJs: mm, Z=superior, -Y=anterior, +X=left (patient left).
    # Import with standard axes then rotate -90 deg around X so anterior becomes +Z in Blender
    # (which glTF export_yup=True maps to +Y = facing straight UP on the operating table!).
    bpy.ops.wm.obj_import(filepath=obj_path, forward_axis="Y", up_axis="Z")
    imported = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    obj = imported[0]
    if len(imported) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in imported:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.join()

    obj.name = spec["name"]
    obj.data.name = f"{spec['name']}_mesh"

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.scale = (0.001, 0.001, 0.001)
    # Rotate +90 deg around X: BP3D -Y (anterior) -> +Z (Blender up -> glTF +Y supine up!)
    # and BP3D +Z (superior/head) -> -Y (Blender -Y -> glTF -Z head).
    obj.rotation_euler = (math.radians(90.0), 0.0, 0.0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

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

    tri = obj.modifiers.new("Triangulate", "TRIANGULATE")
    bpy.ops.object.modifier_apply(modifier=tri.name)

    cur_tris = len(obj.data.polygons)
    if cur_tris > spec["target_tris"]:
        dec = obj.modifiers.new("Decimate", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = max(0.02, min(1.0, spec["target_tris"] / float(cur_tris)))
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)

    unwrap_and_smooth(obj)
    mat = make_material(f"mat_{spec['name']}", spec["color"], spec["roughness"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    return obj


def bisect_into_pair(src_obj, name_a, name_b, plane_co, plane_no, cap_color):
    """Create two clean watertight halves of src_obj along (plane_co, plane_no) with capped faces."""
    halves = []
    cap_mat = make_material(f"mat_{name_a}_cap", cap_color, 0.32, coat=0.85)
    for half_name, keep_outer in [(name_a, False), (name_b, True)]:
        dup = src_obj.copy()
        dup.data = src_obj.data.copy()
        dup.name = half_name
        dup.data.name = f"{half_name}_mesh"
        bpy.context.collection.objects.link(dup)

        bm = bmesh.new()
        bm.from_mesh(dup.data)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        ret = bmesh.ops.bisect_plane(
            bm,
            geom=geom,
            dist=1e-5,
            plane_co=plane_co,
            plane_no=plane_no,
            use_snap_center=False,
            clear_outer=not keep_outer,
            clear_inner=keep_outer,
        )
        cut_edges = [e for e in ret["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if cut_edges:
            filled = bmesh.ops.contextual_create(bm, geom=cut_edges)
            for f in filled.get("faces", []):
                f.material_index = 1
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.to_mesh(dup.data)
        bm.free()

        dup.data.materials.append(cap_mat)
        unwrap_and_smooth(dup)
        halves.append(dup)
    return halves[0], halves[1]


def build_wall_layer(spec, z_base):
    """Build a curved supine abdominal wall layer with UVs and an 'open' shape key."""
    nx, ny = 36, 32
    w, h = spec["width"], spec["height"]
    mesh = bpy.data.meshes.new(f"{spec['name']}_mesh")
    obj = bpy.data.objects.new(spec["name"], mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    verts_grid = []
    for iy in range(ny + 1):
        row = []
        v_coord = iy / ny
        y = (v_coord - 0.5) * h
        for ix in range(nx + 1):
            u_coord = ix / nx
            x = (u_coord - 0.5) * w
            # Gentle convex abdominal dome peaking above McBurney's point
            z = z_base + spec["z_offset"] - (x * x * 1.15 + y * y * 0.95)
            v = bm.verts.new((x, y, z))
            row.append(v)
        verts_grid.append(row)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for iy in range(ny):
        for ix in range(nx):
            v00 = verts_grid[iy][ix]
            v10 = verts_grid[iy][ix + 1]
            v11 = verts_grid[iy + 1][ix + 1]
            v01 = verts_grid[iy + 1][ix]
            f = bm.faces.new((v00, v10, v11, v01))
            u0, u1 = ix / nx, (ix + 1) / nx
            vv0, vv1 = iy / ny, (iy + 1) / ny
            uvs = [(u0, vv0), (u1, vv0), (u1, vv1), (u0, vv1)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()

    # Add Basis + 'open' shape key parting along the oblique McBurney incision axis
    obj.shape_key_add(name="Basis", from_mix=False)
    sk_open = obj.shape_key_add(name="open", from_mix=False)
    pull_amp = spec["open_pull"]
    for i, v in enumerate(mesh.vertices):
        x, y, z = v.co.x, v.co.y, v.co.z
        # Oblique gridiron incision line (superolateral to inferomedial)
        along = x * 0.78 + y * 0.62
        across = -x * 0.62 + y * 0.78
        in_window = math.exp(-along * along * 620.0) * math.exp(-across * across * 1400.0)
        sign = 1.0 if across >= 0 else -1.0
        pull = sign * pull_amp * in_window
        sk_open.data[i].co = Vector(
            (
                x + (-0.62) * pull,
                y + 0.78 * pull,
                z + 0.004 * in_window,
            )
        )

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()

    mat = make_material(f"mat_{spec['name']}", spec["color"], spec["roughness"], coat=spec["coat"])
    mesh.materials.append(mat)
    return obj


def blender_to_gltf(vec):
    """Blender (X, Y, Z_up) -> glTF +Y Up (X, Z, -Y)."""
    return [round(vec.x, 5), round(vec.z, 5), round(-vec.y, 5)]


def main():
    args = parse_args()
    t0 = time.perf_counter()
    clear_scene()
    objs_by_name = {}

    with tempfile.TemporaryDirectory(prefix="bp3d_app_") as tmpdir:
        with zipfile.ZipFile(args.zip, "r") as zf:
            for spec in DEEP_STRUCTURES:
                obj = process_bp3d_structure(zf, spec, tmpdir)
                objs_by_name[spec["name"]] = obj

    # Centre the entire deep field around the appendix + cecum centroid
    app_obj = objs_by_name["FMA14542_vermiform_appendix"]
    cecum_obj = objs_by_name["FMA14541_cecum_icj"]
    meso_obj = objs_by_name["FMA14546_mesoappendix_intact"]
    art_obj = objs_by_name["FMA14811_appendicular_artery"]
    ileum_obj = objs_by_name["FMA7208_terminal_ileum"]

    app_lo, app_hi = world_bbox(app_obj)
    cecum_lo, cecum_hi = world_bbox(cecum_obj)
    anchor_center = ((app_lo + app_hi) * 0.5 + (cecum_lo + cecum_hi) * 0.5) * 0.5

    for obj in objs_by_name.values():
        obj.location -= anchor_center
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    # Compute exact appendix base (closest vertex to cecum centroid) and tip (farthest from base)
    c_lo, c_hi = world_bbox(cecum_obj)
    cecum_center = (c_lo + c_hi) * 0.5
    app_verts = [v.co.copy() for v in app_obj.data.vertices]
    app_base = min(app_verts, key=lambda v: (v - cecum_center).length)
    app_tip = max(app_verts, key=lambda v: (v - app_base).length)
    app_axis = (app_tip - app_base).normalized()
    cut_plane_co = app_base.lerp(app_tip, 0.22)

    # Pre-split appendix into stump + excised specimen with mucosa cross-section cap
    stump_obj, excised_obj = bisect_into_pair(
        app_obj,
        "FMA14542_appendix_stump",
        "FMA14542_appendix_excised",
        cut_plane_co,
        app_axis,
        (0.66, 0.19, 0.21, 1.0),
    )

    # Pre-split mesoappendix along its midline
    m_lo, m_hi = world_bbox(meso_obj)
    meso_center = (m_lo + m_hi) * 0.5
    meso_normal = (app_tip - cecum_center).normalized()
    meso_a, meso_b = bisect_into_pair(
        meso_obj,
        "FMA14546_mesoappendix_proximal",
        "FMA14546_mesoappendix_distal",
        meso_center,
        meso_normal,
        (0.75, 0.45, 0.22, 1.0),
    )

    # Find highest anterior Z of all deep structures so the curved 5-layer wall sits cleanly above them
    deep_max_z = max(world_bbox(o)[1].z for o in objs_by_name.values())
    wall_z_base = deep_max_z + 0.004
    wall_objs = [build_wall_layer(layer, wall_z_base) for layer in WALL_LAYERS]

    # Collect exact glTF-space (+Y Up) anchor coordinates for Three.js interaction & XPBD pinning
    art_lo, art_hi = world_bbox(art_obj)
    art_center = (art_lo + art_hi) * 0.5
    ileum_lo, ileum_hi = world_bbox(ileum_obj)
    ileum_center = (ileum_lo + ileum_hi) * 0.5
    skin_top = Vector((0.0, 0.0, wall_z_base + WALL_LAYERS[0]["z_offset"]))

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=args.out,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_morph=True,
        export_morph_normal=True,
    )

    all_objs = list(objs_by_name.values()) + [stump_obj, excised_obj, meso_a, meso_b] + wall_objs
    total_tris = sum(len(o.data.polygons) for o in all_objs)

    meta = {
        "version": "1.0.0",
        "blenderVersion": bpy.app.version_string,
        "buildSeconds": round(time.perf_counter() - t0, 2),
        "totalTriangles": total_tris,
        "rawGlbBytes": os.path.getsize(args.out),
        "anchors": {
            "skinCenter": blender_to_gltf(skin_top),
            "appendixBase": blender_to_gltf(app_base),
            "appendixTip": blender_to_gltf(app_tip),
            "appendixCutPlane": blender_to_gltf(cut_plane_co),
            "appendixLengthM": round((app_tip - app_base).length, 4),
            "mesoappendixClamp": blender_to_gltf(meso_center),
            "arteryLigation": blender_to_gltf(art_center),
            "cecumCenter": blender_to_gltf(cecum_center),
            "ileumCenter": blender_to_gltf(ileum_center),
        },
        "wallLayers": [l["name"] for l in WALL_LAYERS],
        "deepOrgans": [s["name"] for s in DEEP_STRUCTURES]
        + [
            "FMA14542_appendix_stump",
            "FMA14542_appendix_excised",
            "FMA14546_mesoappendix_proximal",
            "FMA14546_mesoappendix_distal",
        ],
    }

    os.makedirs(os.path.dirname(os.path.abspath(args.meta)), exist_ok=True)
    with open(args.meta, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
        f.write("\n")

    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
