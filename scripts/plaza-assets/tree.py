"""Original broadleaf miniature tree for the approved plaza, Blender 4.3.2.
Run: blender -b -t 4 --python scripts/plaza-assets/tree.py
Bakes canopy occlusion/tone variations into vertex colors; no external assets.
"""
import math, random, bpy
from mathutils import Vector
from pathlib import Path
R=random.Random(2194)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
verts=[]; faces=[]; colors=[]; matids=[]
def V(p, c):
    verts.append(tuple(p)); colors.append((*c,1)); return len(verts)-1
def F(vs, m): faces.append(vs); matids.append(m)
def tube(path, radii, sides=8):
    rings=[]
    for i,(p,r) in enumerate(zip(path,radii)):
        axis=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        left=axis.cross(Vector((0,1,0)))
        if left.length<.01:left=axis.cross(Vector((1,0,0)))
        left.normalize(); up=axis.cross(left).normalized()
        ring=[]
        for j in range(sides):
            a=j*math.tau/sides; f=1+.11*math.sin(j*5.3+i*.5)
            n=.75+.23*math.sin(a+1.2)+R.random()*.10
            ring.append(V(p+(left*math.cos(a)+up*math.sin(a))*r*f,(.27*n,.145*n,.067*n)))
        rings.append(ring)
    for k in range(len(rings)-1):
        for j in range(sides):F((rings[k][j],rings[k][(j+1)%sides],rings[k+1][(j+1)%sides],rings[k+1][j]),0)
    F(tuple(reversed(rings[0])),0);F(tuple(rings[-1]),0)
def leaf(center,normal,length,width,tone):
    normal=normal.normalized(); axis=normal.cross(Vector((0,0,1)))
    if axis.length<.01:axis=normal.cross(Vector((1,0,0)))
    axis.normalize(); side=normal.cross(axis).normalized()
    n=R.uniform(.82,1.13)*tone; c=(.34*n,.49*n,.10*n)
    # Curved six-point leaf with central ridge. Vertex color gives soft canopy AO.
    pts=[center-axis*length*.5,center-axis*length*.18+side*width*.44,center+axis*length*.22+side*width*.45,center+axis*length*.5,center+axis*length*.22-side*width*.45,center-axis*length*.18-side*width*.44,center+normal*length*.08]
    ids=[V(p,(min(c[0]*(1.13 if i==6 else 1),.6),min(c[1]*(1.1 if i==6 else 1),.75),c[2])) for i,p in enumerate(pts)]
    for i in range(6):F((ids[i],ids[(i+1)%6],ids[6]),1)
def branch(base, angle, length, dz, radius):
    d=Vector((math.cos(angle),math.sin(angle),0))
    return [base,base+d*length*.3+Vector((0,0,dz*.24)),base+d*length*.7+Vector((0,0,dz*.69)),base+d*length+Vector((0,0,dz))]
trunk=[Vector(p) for p in [(0,0,0),(.02,0,.7),(-.04,.03,1.6),(.03,0,2.4),(.10,-.03,3.15),(.06,0,3.8)]]
tube(trunk,[.26,.20,.15,.12,.075,.025],12)
# Flared, individually tapered roots anchor the trunk in the planting bed.
for i in range(7):
    a=i*math.tau/7+.17
    root=[Vector((math.cos(a)*.72,math.sin(a)*.72,.02)),Vector((math.cos(a)*.37,math.sin(a)*.37,.11)),Vector((0,0,.52))]
    tube(root,[.025,.075,.145],8)
clusters=[]
for i in range(12):
    a=i*2.399963; h=1.9+(i%5)*.32; base=Vector((0,0,h))
    path=branch(base,a,R.uniform(1.15,1.95),R.uniform(.9,1.55),.1)
    tube(path,[.095,.063,.036,.009],8)
    for j in range(3):
        b=path[1+j%2]; p=branch(b,a+R.uniform(-1.1,1.1),R.uniform(.57,1.1),R.uniform(.45,.95),.03)
        tube(p,[.035,.022,.012,.004],6)
        clusters.append((p[-1],R.uniform(.48,.78)))
    clusters.append((path[-1],.66))
clusters.append((Vector((.1,0,4.15)),.75))
for i in range(7):
    a=i*2.399963
    clusters.append((Vector((math.cos(a)*.78,math.sin(a)*.78,3.7+R.uniform(-.25,.42))),.61))
for center, spread in clusters:
    for i in range(55):
        a=R.uniform(0,math.tau); z=R.uniform(-1,1); r=R.uniform(.25,1)**.33*spread; radial=math.sqrt(1-z*z)
        offset=Vector((math.cos(a)*radial,math.sin(a)*radial,z))*r
        p=center+offset
        normal=Vector((R.uniform(-1,1),R.uniform(-1,1),R.uniform(.15,1)))
        leaf(p,normal,R.uniform(.16,.28),R.uniform(.08,.15),.68+.28*(z+1)/2+.13*max(0,p.z-3.3))
me=bpy.data.meshes.new('Canopy');me.from_pydata(verts,[],faces);me.update()
obj=bpy.data.objects.new('Plaza broadleaf',me);bpy.context.collection.objects.link(obj)
for name in ['Bark','Leaves']:
    m=bpy.data.materials.new(name);m.use_nodes=True;m.use_backface_culling=False
    nodes=m.node_tree.nodes; bs=nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.82
    vc=nodes.new('ShaderNodeVertexColor');vc.layer_name='Color';m.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
    obj.data.materials.append(m)
attr=me.color_attributes.new(name='Color', type='BYTE_COLOR', domain='POINT')
for i,c in enumerate(colors):attr.data[i].color=c
for i,f in enumerate(me.polygons):f.material_index=matids[i];f.use_smooth=(matids[i]==0)
bpy.context.view_layer.objects.active=obj;obj.select_set(True)
out=Path('public/design/plaza/tree.glb');out.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(out.resolve()),export_format='GLB',export_yup=True,export_materials='EXPORT')
print('tree',len(verts),len(faces),out.stat().st_size)
