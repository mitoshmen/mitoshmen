# сборка моделей almaty-3d (MIT) на своих контурах: run.py папка файлы…
import sys,os,io,glob,time,pickle,contextlib,traceback,runpy
from multiprocessing import Pool
S=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,S+'/shim');sys.path.append('/home/user/tokkozhin/almaty-3d');sys.path.append('/home/user/tokkozhin/almaty-3d/pipeline')
import numpy as np
import zoneinfo as Z
B=pickle.load(open(S+'/b2.pkl','rb'));P0=np.array([(b[0],b[1]) for b in B])
def buildings(box,margin=0):
    x0,y0,x1,y1=box;k=(P0[:,0]>x0-margin)&(P0[:,0]<x1+margin)&(P0[:,1]>y0-margin)&(P0[:,1]<y1+margin)
    for i in np.flatnonzero(k):b=B[i];yield b[2],b[3],dict(b[4])
Z.buildings=buildings
OUT=sys.argv[1]
# чужие марки на вывесках меняем на обычные слова, знаки убираем
WORDS={'Coca-Cola':'ALMATY','BEELINE':'ALMATY','TIROL':'QALA','PRADA':'MODA','STARBUCKS COFFEE':'COFFEE','STARBUCKS':'COFFEE','SFA&':'QALA','Saks':'Moda','Fifth':'Style','Avenue':'Almaty','THE RITZ-CARLTON':'HOTEL','IMAX':'CINE','KINOPARK':'CINEMA',
'HALYK BANK':'BANK','JUSAN':'QALA','magnum':'gamma','MECHTA':'TECHNO','MonAmie':'Beauty','NAVAT':'ASHANA','ДАРЕДЖАНИ':'РЕСТОРАН','FITNATION':'FITNESS','CHAMPION':'SPORT','NOVOTEL':'HOTEL','УЮТ':'ДОМ'}
def plain(f):
    import re
    t=open(f,encoding='utf8').read()
    for a,b in WORDS.items():
        for q in '\'"':t=t.replace(q+a+q,q+b+q)
    t='noemblem=lambda *a,**k:None\n'+re.sub(r'(?<!def )\bemblem\(','noemblem(',t) if 'def emblem' in t else t
    t=re.sub(r'(?m)^(\w+)=-\d+\.?\d*-gz\(\*?\w+\)',r'\1=0.0',t)   # высота земли была записана числом
    os.makedirs(S+'/plain',exist_ok=True);p=S+'/plain/'+os.path.basename(f);open(p,'w',encoding='utf8').write(t);return p
def job(f):
    os.chdir('/home/user/tokkozhin/almaty-3d');t=time.time();e=io.StringIO()
    try:
        with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(e):
            import builtins,json as J
            ro=builtins.open
            def op(p,*a,**k):   # контуры известных зданий — из своей карты
                if str(p).endswith('lmfoot.json'):return io.StringIO(ro(S+'/lmfoot.json').read())
                if str(p).endswith('buildings.geojsonl'):
                    import zoneinfo as Z2;k_=1/Z2.KX,1/Z2.KY
                    return iter([J.dumps({'id':b[2],'geometry':{'type':'Polygon','coordinates':[[[76.892+x*k_[0],43.2016+y*k_[1]] for x,y in c] for c in b[3]]}},separators=(',',':')) for b in B if 2500<b[0]<3400 and 1500<b[1]<2500])
                return ro(p,*a,**k)
            builtins.open=op
            import meshkit as M;M.RES.clear();import shapely
            def whole(f0):
                def g(a,b,z0,z1,holes=(),*r,**k):return f0(a,b,z0,z1,[shapely.set_precision(h.buffer(0),1e-4) for h in holes],*r,**k)
                return g
            M.wall=whole(M.wall);import districts.kits.alfarabi_west as W;W.star=lambda *a:shapely.Polygon();runpy.run_path(plain(f))
        for i,n,cx,cy,A,more in M.RES:np.savez(f'{OUT}/{i}.npz',A=A.astype('f4'),c=[cx,cy],name=n,also=list(more.get('also',[])),src=f)
        return f,len(M.RES),sum(len(r[4])//3 for r in M.RES),round(time.time()-t,1),''
    except BaseException as x:return f,-1,0,round(time.time()-t,1),''.join(traceback.format_exc().strip().splitlines()[-3:])[-330:]
if __name__=='__main__':
    with Pool(4,maxtasksperchild=1) as p:
        for r in p.imap_unordered(job,sys.argv[2:],chunksize=1):
            print(*r,flush=True)
