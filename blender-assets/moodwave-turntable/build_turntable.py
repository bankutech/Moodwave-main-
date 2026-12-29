import bpy, math, os
from mathutils import Vector
from math import sin, cos, pi
OUT=os.path.dirname(os.path.abspath(__file__))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
def mat(name,c,metal=0,rough=.4):
    m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;s=m.node_tree.nodes.get('Principled BSDF');s.inputs['Base Color'].default_value=(*c,1);s.inputs['Metallic'].default_value=metal;s.inputs['Roughness'].default_value=rough;return m
ink=mat('Satin graphite',(.025,.03,.04),.38,.27); edge=mat('Brushed anodized aluminum',(.19,.21,.24),.8,.24); steel=mat('Polished steel',(.37,.39,.43),.92,.18); rubber=mat('Rubber isolation',(.012,.012,.014),0,.72); vinyl=mat('Black vinyl',(.012,.014,.021),.32,.23); groove=mat('Groove sheen',(.065,.066,.084),.55,.32); label=mat('Label periwinkle',(.20,.18,.40),.15,.55); cream=mat('Ivory ink',(.82,.81,.73),.07,.38); accent=mat('Cobalt glass',(.075,.15,.48),.35,.18); leather=mat('Headphone leather',(.024,.024,.031),.02,.82); meshmat=mat('Acoustic mesh',(.055,.059,.075),.55,.62); led=mat('Status LED',(.20,.37,.9),.2,.22); s=led.node_tree.nodes.get('Principled BSDF');s.inputs['Emission Color'].default_value=(.15,.30,1,1);s.inputs['Emission Strength'].default_value=2.2
assets=bpy.data.collections.new('MoodWave audio deck');bpy.context.scene.collection.children.link(assets)
def register(o,name,m=None):
    o.name=name
    for c in list(o.users_collection): c.objects.unlink(o)
    assets.objects.link(o)
    if m:o.data.materials.append(m)
    return o
def bevel(o,w=.025,seg=3):
    b=o.modifiers.new('Machined edge','BEVEL');b.width=w;b.segments=seg
    n=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL');return o
def box(name,loc,size,m,w=.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);register(o,name,m);bevel(o,w);return o
def cyl(name,loc,r,depth,m,verts=96,rot=None,w=.006):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=depth,location=loc,rotation=rot or (0,0,0));o=register(bpy.context.object,name,m);bevel(o,w,2)
    for p in o.data.polygons:p.use_smooth=True
    return o
def torus(name,loc,maj,minor,m,rot=None):
    bpy.ops.mesh.primitive_torus_add(major_segments=96,minor_segments=12,location=loc,rotation=rot or (0,0,0),major_radius=maj,minor_radius=minor);o=register(bpy.context.object,name,m)
    for p in o.data.polygons:p.use_smooth=True
    return o
def bar(name,a,b,r,m):
    a,b=Vector(a),Vector(b);d=b-a;o=cyl(name,(a+b)/2,r,d.length,m,32,w=.003);o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o
def tube(name,pts,r,m,res=4):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.resolution_u=12;c.bevel_depth=r;c.bevel_resolution=res;s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1)
    for p,v in zip(s.bezier_points,pts):p.co=v;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,c);assets.objects.link(o);c.materials.append(m);return o
def text(name,body,loc,size,m):
    c=bpy.data.curves.new(name,'FONT');c.body=body;c.size=size;c.align_x='CENTER';c.align_y='CENTER';c.extrude=.0003;c.materials.append(m);o=bpy.data.objects.new(name,c);assets.objects.link(o);o.location=loc;return o
# Plinth with layered materials and four shock absorbing feet
box('Deck lower isolation chassis',(0,0,.13),(2.72,2.15,.20),ink,.065)
box('Deck brushed perimeter',(0,0,.247),(2.74,2.17,.064),edge,.026)
box('Machined graphite top',(0,0,.292),(2.68,2.11,.05),ink,.035)
for x in [-1.06,1.06]:
    for y in [-.80,.80]:cyl('Isolation foot',(x,y,.035),.13,.07,rubber,48,w=.012)
# Platter and record: record assembly rotates about named spindle pivot
rx,ry=-.38,.06
cyl('Die-cast platter',(rx,ry,.366),.91,.10,edge);torus('Platter perimeter',(rx,ry,.39),.899,.014,steel)
for i in range(4):torus('Platter fine rim',(rx,ry,.333+i*.016),.907,.004,groove)
cyl('Platter mat',(rx,ry,.426),.865,.036,rubber)
bpy.ops.object.empty_add(type='PLAIN_AXES',location=(rx,ry,.449));pivot=register(bpy.context.object,'MW_Record');pivot.empty_display_size=.08
record=cyl('Vinyl disc',(rx,ry,.453),.855,.019,vinyl,128,w=.003)
parts=[record]
# concentric tracked grooves as one lightweight mesh
vertices=[];faces=[];segments=128
for j in range(72):
    rr=.284+j*.00765
    for radius in [rr,rr+.0016]:
        vertices.extend([(rx+radius*cos(2*pi*i/segments),ry+radius*sin(2*pi*i/segments),.463) for i in range(segments)])
    off=j*2*segments
    faces.extend([(off+i,off+(i+1)%segments,off+segments+(i+1)%segments,off+segments+i) for i in range(segments)])
me=bpy.data.meshes.new('Fine vinyl groove mesh');me.from_pydata(vertices,[],faces);me.update();o=bpy.data.objects.new('Pressed microgrooves',me);assets.objects.link(o);me.materials.append(groove);parts.append(o)
parts.append(cyl('Record center label',(rx,ry,.466),.253,.0035,label,96,w=.001));parts.append(torus('Label fine ring',(rx,ry,.469),.231,.003,cream));parts.append(text('MoodWave label','MOODWAVE',(rx,ry+.056,.47),.058,cream));parts.append(text('Record side','SIDE A  /  33⅓ RPM',(rx,ry-.060,.47),.026,cream))
for o in parts:
    mw=o.matrix_world.copy();o.parent=pivot;o.matrix_world=mw
cyl('Center spindle',(rx,ry,.500),.026,.082,steel,48,w=.003)
# Tonearm has a true pivot, counterweight, bent metal arm, headshell and needle
px,py=1.035,.73
cyl('Tonearm mount',(px,py,.361),.157,.105,edge);cyl('Tonearm swivel',(px,py,.438),.091,.089,steel);cyl('Pivot cap',(px,py,.49),.067,.032,ink)
bar('Counterweight axle',(px,py,.545),(1.19,.94,.545),.027,steel);bar('Counterweight body',(1.145,.884,.545),(1.255,1.036,.545),.075,edge)
path=[(px,py,.545),(.96,.46,.558),(.83,.12,.562),(.69,-.23,.558),(.50,-.49,.535)]
tube('S-shaped tonearm',path,.032,steel,4);bar('Headshell joint',(.50,-.49,.535),(.44,-.61,.526),.032,edge)
head=box('Black headshell',(.438,-.608,.526),(.17,.23,.067),ink,.022);head.rotation_euler.z=-.43
cart=box('Stylus cartridge',(.40,-.675,.486),(.11,.13,.049),accent,.011);cart.rotation_euler.z=-.43;bar('Diamond stylus',(.40,-.68,.47),(.375,-.709,.464),.009,steel)
# tactile controls, speed selector and status
cyl('Start stop button',(-1.10,-.83,.339),.108,.038,edge,64);cyl('Inset start pad',(-1.10,-.83,.361),.087,.012,ink,64);text('Start label','START',(-1.10,-.83,.369),.038,cream)
box('Speed control inset',(1.03,-.69,.326),(.26,.55,.019),rubber,.027)
box('Pitch rail',(1.03,-.69,.34),(.016,.44,.012),steel,.004);box('Pitch fader slider',(1.03,-.59,.366),(.18,.082,.046),edge,.014)
cyl('Indicator LED',(1.18,-.22,.33),.025,.018,led,32);text('Deck wordmark','MOODWAVE',(0.78,-.93,.327),.071,cream)
# Over-ear headphones beside deck, separately modeled; earcups, acoustic rings, yokes, cushioned headband
hx,hy=2.10,.24
# cups sit on a slightly elevated surface, outward faces aligned on X axis
for side in [-1,1]:
    x=hx+side*.38
    c=cyl('Headphone cup '+str(side),(x,hy,.32),.305,.145,ink,64,(0,pi/2,0),.026)
    torus('Cup trim '+str(side),(x+side*.078,hy,.32),.263,.021,edge,(0,pi/2,0));cyl('Cup outer face '+str(side),(x+side*.091,hy,.32),.241,.019,edge,64,(0,pi/2,0),.008)
    torus('Memory foam ear pad '+str(side),(x-side*.095,hy,.32),.237,.062,leather,(0,pi/2,0));cyl('Recessed driver mesh '+str(side),(x-side*.082,hy,.32),.172,.013,meshmat,64,(0,pi/2,0))
    tube('Cup suspension yoke '+str(side),[(x,hy-.28,.36),(x+side*.065,hy-.27,.61),(x,hy,.72),(x+side*.065,hy+.27,.61),(x,hy+.28,.36)],.022,steel,3)
# arch across x-z plane at center y, elegant double skin and padded inner shape
pts=[(hx+.46*cos(t),hy,.70+.52*sin(t)) for t in [i*pi/10 for i in range(11)]]
tube('Spring steel headband',pts,.046,edge,4)
tube('Padded headband',[(hx+.422*cos(t),hy,.69+.474*sin(t)) for t in [i*pi/10 for i in range(11)]],.064,leather,4)
# Cable draped on desk
curve=[(hx-.46,hy-.12,.20),(1.78,-.07,.06),(1.97,-.61,.025),(2.39,-.65,.025),(2.48,-.96,.025)]
tube('Detachable headphone cable',curve,.013,rubber,2)
# GLB only the authored product, not photography rig. Apply modifiers and convert font/curves.
bpy.ops.object.select_all(action='DESELECT')
for o in list(assets.objects):o.select_set(True)
bpy.context.view_layer.objects.active=record
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'moodwave-turntable.glb'),export_format='GLB',use_selection=True,export_apply=True)
# Studio photography rig (not exported)
world=bpy.context.scene.world;world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.035,.031,.066,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.45
floor=mat('Studio charcoal floor',(.023,.024,.031),.32,.36);bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.01));bpy.context.object.name='Photography floor';bpy.context.object.data.materials.append(floor)
def area(name,loc,power,col,size,target):
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name=name;o.data.energy=power;o.data.color=col;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('Warm softbox',(-3,-4,5),650,(1,.78,.58),4,(.2,0,.2));area('Cool rim',(2,3,3.8),1050,(.36,.44,1),3,(.3,0,.2));area('Blue fill',(4,-3,2.5),470,(.24,.48,1),3,(1,0,.5));area('Overhead softbox',(-.4,.5,5),380,(.9,.91,1),3,(0,0,0))
bpy.ops.object.camera_add(location=(4.0,-6.8,4.65));cam=bpy.context.object;cam.rotation_euler=(Vector((.55,0,.42))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=5.15;bpy.context.scene.camera=cam
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True;scene.render.resolution_x=1050;scene.render.resolution_y=720;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.filepath=os.path.join(OUT,'moodwave-turntable-preview.png');scene.view_settings.view_transform='AgX';bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'moodwave-turntable.blend'));bpy.ops.render.render(write_still=True)
