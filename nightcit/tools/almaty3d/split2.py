# объёмы домов, как их делит almaty-3d (build_all.split): номера частей p1, p2… идут по порядку линий OSM
import json,pickle,math,collections,re,glob,sys,os
import numpy as np,shapely
from shapely.geometry import Polygon,box
from shapely.strtree import STRtree
K=111320*math.cos(math.radians(43.2016));m_=lambda c:[((a-76.892)*K,(b-43.2016)*111100) for a,b in c]
B=pickle.load(open('b.pkl','rb'));P_=lambda g:[p for p in(g.geoms if hasattr(g,'geoms') else[g]) if p.geom_type=='Polygon']
def poly(C):
    try:
        g=Polygon(C[0],C[1:]);return g if g.is_valid else (max(P_(g.buffer(0)),key=lambda q:q.area) if P_(g.buffer(0)) else Polygon())
    except ValueError:return Polygon()
G=[poly(b[3]) for b in B];ids=[b[2] for b in B];H=[b[4]['height'] or (b[4]['levels'] or 0)*3+1.2 or 6 for b in B];fl=[b[4]['levels'] or 0 for b in B]
ht=lambda q:q['h'] if q['h'] else(q['n']*3+(2.5 if q['n']>=12 else 1.2 if q['n']>2 else .6) if q['n'] else None)
parts=[json.loads(l) for l in open('parts.jsonl')];parts=[q for q in parts if q['id'] and q['id'][0]=='w' and q['g']['type']=='Polygon'];parts.sort(key=lambda q:int(q['id'][1:]))
tr=STRtree(G);par=collections.defaultdict(list)
for q in parts:
    g=poly([m_(q['g']['coordinates'][0])]);h=ht(q)
    if h is None or g.area<4:continue
    for j in tr.query(g,predicate='intersects'):
        if G[j].intersection(g).area>.6*g.area:par[j].append((h,q['id'],g));break
out=[];own_=dict();n=0
for j,v in par.items():
    own=G[j];cov=shapely.union_all([a[2] for a in v]).area/own.area
    if cov<.12 or ids[j]=='w207798752' or len(v)<2 and cov>.9:continue
    v.sort(key=lambda a:-a[0]);done=Polygon();vol=[]
    for h,i,g in v:
        for q in P_(g.difference(done.buffer(.02,join_style=2))):
            if q.area>11:vol.append((h,i,q))
        done=done.union(g)
    if cov<.92:
        low=min(a[0] for a in v);rest=min(low,H[j]) if cov>.5 or H[j]>=.8*v[0][0] else H[j];rest=min(rest,12) if cov<.6 and fl[j]==0 and rest>12 else rest
        for q in P_(own.difference(done.buffer(.05,join_style=2))):
            if q.area>25:vol.append((rest,'',q))
    if not vol:continue
    big=max(a[2].area for a in vol);k=max(range(len(vol)),key=lambda a:(vol[a][2].area>=max(25,.08*big),vol[a][0],vol[a][2].area));own_[j]=(vol[k][2],vol[k][0])
    for a,(h,i,q) in enumerate(vol):
        if a==k:continue
        n+=1;out.append((n,ids[j],i,h,q))
print('частей',n)
pickle.dump((out,own_),open('split.pkl','wb'))
SH=json.load(open('/home/user/tokkozhin/almaty-3d/districts/sheets.json'));bb=lambda r:(1506+r[0]*352,476+r[1]*352,1506+(r[0]+r[2])*352,476+(r[1]+r[3])*352)
c={o[0]:o[4].representative_point() for o in out}
for f in sorted(glob.glob('/home/user/tokkozhin/almaty-3d/districts/*/models/*.py')):
    s=open(f).read();p=sorted({int(x) for x in re.findall(r"'p(\d+)'",s)}|{k for a,b in re.findall(r"f'p\{k\}'\) for k in range\((\d+),(\d+)\)",s) for k in range(int(a),int(b))})
    a=re.findall(r"footprints\((.+?)\)\n",s)or re.findall(r"footprints\((.+?)\)",s)
    if not p or not a:
        if p:print(os.path.basename(f),'нет листа',p[:5])
        continue
    try:x=eval(a[0]) if a[0][0]!='(' else eval(a[0]+(')' if a[0].count('(')>a[0].count(')') else ''))
    except Exception as e:print(f,a[0]);continue
    b=bb(SH[x]['rect']) if isinstance(x,str) else x;b=box(b[0]-60,b[1]-60,b[2]+60,b[3]+60)
    for lo,hi in ((0,140),(140,152),(152,400),(400,600),(600,838),(838,930),(930,1100)):
        q=[k for k in p if lo<=k<hi]
        if q:
            w=[d for d in range(-20,21) if all(k+d in c and b.contains(c[k+d]) for k in q)];print(os.path.basename(f),q[0],q[-1],len(q),'годны',w)
