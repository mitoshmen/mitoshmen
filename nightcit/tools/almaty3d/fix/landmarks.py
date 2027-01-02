"""Знаковые здания города (раздел «Места» слоя «Детализировано»). План и размеры — по спутниковым съёмкам и контурам OSM, фасады — по фотографиям.
Esentai Tower и Esentai Mall строит districts/bostandyk/models/esentai_tower.py."""
import boot
from meshkit import *
def of(m,f):    # всё, что строит f, — из материала m
    def g(*a,**k):
        with made(m):return f(*a,**k)
    return g
# ==================== Мечеть Байкен
p=[np.array(a) for a in F['w51826333'][:-1]];c0=np.mean([p[3],p[5],p[8],p[9],p[13],p[14],p[18],p[19]],0);fp=orient(Polygon(p));c=np.array(fp.exterior.coords)
ext(fp.buffer(.9,join_style=2),-4,.9)
hb=13.6
for a,b in zip(c[:-1],c[1:]):
    L=np.hypot(*(b-a));H=[]
    if L>14:   # главные фасады: три большие арки и шесть малых окон, как на фото
        for q in(-1,0,1):H.append(arch(L/2+q*5.3,.9,4.3,7.6,.3))
        for q in range(6):H.append(arch(L/2+(q-2.5)*2.55+(.35 if q%2 else -.35),9.6,1.15,2.5,.35))
        wall(a,b,.9,hb,H,1.3)
        for q in(-1.5,-.5,.5,1.5):bar(a,b,L/2+q*5.3-.38,.9,9.,o=.35,u1=L/2+q*5.3+.38)
        a_,d,n,_=frame3(a,b)
        for q in(-1,0,1):  # внутренние окна в глубине арок с переплётом
            for v in(-1.2,0,1.2):o=a_+d*(L/2+q*5.3+v)-n*1.2;beam([*o,.9],[*o,7.6],.12)
            for zz in(3.2,5.4):beam([*(a_+d*(L/2+q*5.3-2)-n*1.2),zz],[*(a_+d*(L/2+q*5.3+2)-n*1.2),zz],.12)
    else:wall(a,b,.9,hb,[arch(L/2,2.2,1.5,5.2,.35),arch(L/2,9.4,1.2,2.6,.35)] if L>3.5 else [],.6)
for z,o in((8.7,.28),(13.0,.45)):ext(fp.buffer(o,join_style=2).difference(fp.buffer(-.1)),z,z+.45,True)
ext(fp.buffer(.25,join_style=2).difference(fp.buffer(-.35,join_style=2)),hb,hb+1.1);flat(fp,hb)
ang=np.degrees(np.arctan2(*(p[9]-p[8])[::-1]));R=lambda x,y:tuple(np.array(affinity.rotate(Point(x,y),ang,origin=(0,0)).coords[0])+c0)
up=orient(Polygon([R(*q) for q in((-10.5,-13.5),(10.5,-13.5),(10.5,-10.5),(13.5,-10.5),(13.5,10.5),(10.5,10.5),(10.5,13.5),(-10.5,13.5),(-10.5,10.5),(-13.5,10.5),(-13.5,-10.5),(-10.5,-10.5))]));cu=np.array(up.exterior.coords)
for a,b in zip(cu[:-1],cu[1:]):L=np.hypot(*(b-a));wall(a,b,hb,17.6,[arch(L/2+q*3,hb+.8,1.2,2.5,.35) for q in(-3,-2,-1,0,1,2,3) if abs(q*3)<L/2-1],.4)
flat(up,17.6);ext(up.buffer(.3,join_style=2).difference(up.buffer(-.4,join_style=2)),17.5,18.6,True)
x,y=c0;n8=16
for k in range(n8):   # барабан с арочной аркадой
    a0,a1=[2*np.pi*(k+q)/n8 for q in(0,1)];A,B_=[(x+10.4*np.cos(t),y+10.4*np.sin(t)) for t in(a0,a1)];L=np.hypot(B_[0]-A[0],B_[1]-A[1]);wall(A,B_,17.6,22.6,[arch(L/2,18.6,1.9,3.3,.35)],.7);beam([*A,17.6],[*A,22.6],.55)
lathe(x,y,[(10.9,22.4),(11.1,22.7),(11.1,23.2),(10.2,23.4),(9.75,23.4),(9.75,24.2)],48);of(GOLD,lathe)(x,y,dome(9.7,11.4,24.2,.7,18,1.035),56);lathe(x,y,[(10,24.1),(10,24.5),(9.6,24.5)],48);of(GOLD,finial)(x,y,35.4,1.25)
def minaret(x,y,H=48.):
    lathe(x,y,[(2.35,-3),(2.35,15.5),(2.6,15.9),(2.6,16.5),(2.05,16.9)],8,False,np.pi/8);lathe(x,y,[(2.0,16.6),(1.72,H-15)],8,False,np.pi/8)
    for k in range(8):t=k*np.pi/4+np.pi/8;beam([x+2.02*np.cos(t),y+2.02*np.sin(t),16.6],[x+1.75*np.cos(t),y+1.75*np.sin(t),H-15],.22)
    lathe(x,y,[(1.72,H-15),(2.0,H-14.4),(2.65,H-13.6),(2.75,H-13.2),(2.75,H-12.1),(2.6,H-12.1),(2.6,H-13)],16);z=H-13
    for k in range(8):
        a0,a1=[k*np.pi/4+np.pi/8+q*np.pi/4 for q in(0,1)];A,B_=[(x+1.6*np.cos(t),y+1.6*np.sin(t)) for t in(a0,a1)];L=np.hypot(B_[0]-A[0],B_[1]-A[1]);wall(A,B_,z,z+7,[arch(L/2,z+1,.62,3.2,.4)],.35)
    lathe(x,y,[(1.6,z+7),(2.05,z+7.4),(2.05,z+8),(1.3,z+8.2)],16)
    for k in range(8):t=k*np.pi/4;lathe(x+1.15*np.cos(t),y+1.15*np.sin(t),[(.14,z+8),(.14,z+10.1)],6)
    lathe(x,y,[(1.35,z+10),(1.5,z+10.2),(1.5,z+10.5),(1.2,z+10.6)],16);of(GOLD,lathe)(x,y,dome(1.25,2.1,z+10.5,.9,8,1.12),16);of(GOLD,finial)(x,y,z+12.4,.6)
for q in((-34.0,2868.3),(-10.8,2875.0),(-3.4,2852.0),(-29.0,2844.4)):minaret(*q)
for sx,sy in((1,0),(0,1),(-1,0),(0,-1)):   # малые купола на террасах
    for o in(-5.6,0,5.6):
        q=R(sx*17.2+sy*o,sy*17.2*1.12+sx*o) if sx==0 else R(sx*16.6,o);s=1.25 if o else 1.6;lathe(*q,[(s*1.05,hb),(s*1.05,hb+.7),(s,hb+.7)],20);of(GOLD,lathe)(*q,dome(s,s*1.15,hb+.7,.8,8,1.06),20);of(GOLD,finial)(*q,hb+.7+s*1.15,.4)
for sx in(-1,1):
    for sy in(-1,1):
        q=R(sx*11.9,sy*11.9)
        lathe(*q,[(.95,17.6),(.95,18.4),(.8,18.5)],12)
        for k in range(6):t=k*np.pi/3;lathe(q[0]+.65*np.cos(t),q[1]+.65*np.sin(t),[(.11,18.4),(.11,20.3)],6)
        lathe(*q,[(.95,20.3),(.95,20.7),(.8,20.8)],12);of(GOLD,lathe)(*q,dome(.85,1.2,20.7,.9,7,1.1),14);of(GOLD,finial)(*q,21.8,.35)
a,b=[c[k] for k in max(((k,k+1) for k in range(len(c)-1)),key=lambda k:np.hypot(*(c[k[1]]-c[k[0]])))]
for a,b in zip(c[:-1],c[1:]):   # ступени к порталам
    if np.hypot(*(b-a))>14:
        a_,d,n,L=frame3(a,b)
        for k in range(5):q=[a_+d*(1-.0)+n*(.9+.38*(4-k)+.4),a_+d*(L-1)+n*(.9+.38*(4-k)+.4),a_+d*(L-1),a_+d*1];ext(orient(poly(*q)),-4,.9-.17*(4-k)-.05)
done('w51826333','Мечеть Байкен',*np.round(c0,1))
# ==================== Almaty Towers
f=orient(Polygon(F['r19914587']));hp=17.5;c=np.array(f.exterior.coords)
for a,b in zip(c[:-1],c[1:]):
    L=np.hypot(*(b-a));m=max(1,int(L/5.6))
    wall(a,b,-5,hp,[box((k+.5)*L/m-1.9,1,(k+.5)*L/m+1.9,4.3) for k in range(m)]+[box((k+.5)*L/m-1.5,z,(k+.5)*L/m+1.5,z+1.9) for k in range(m) for z in(6.6,10.4,14.)] if L>5 else [],.5)
for z in(5.2,9.4,hp-.1):r=f.buffer(.35,join_style=2);ext(r.difference(f.buffer(-.1)),z,z+.45,True)
flat(f,hp);ext(f.difference(f.buffer(-.5,join_style=2)),hp,hp+1.2)
def hexa(P,H):   # грани по очереди: бирюзовый витраж к проспекту и к горам, на остальных белёсые вертикальные рёбра; верх чёрный
    pl=orient(Polygon(P));c=np.array(pl.exterior.coords);cap=H-6.;ce=np.array(pl.centroid.coords[0])
    for a,b in zip(c[:-1],c[1:]):
        a_,d,n,L=frame3(a,b);P_=lambda u,z,o=0.:[*(a_+d*u+n*o),z];sea=abs(n[1])>.9
        with made(TEAL if sea else PANE):quad(P_(0,hp),P_(L,hp),P_(L,cap),P_(0,cap))
        if sea:
            m=round(L/1.55);k=int(round((cap-hp)/1.85))
            with made(METAL):
                [bar(a,b,L*j/m,hp,cap,.09,.1) for j in range(1,m)]
                for j in range(1,k):z=hp+(cap-hp)*j/k;quad(P_(0,z,.07),P_(L,z,.07),P_(L,z+(.22 if j%2 else .08),.07),P_(0,z+(.22 if j%2 else .08),.07))
        else:
            m=round(L/1.5)
            with made(SILVER):[bar(a,b,L*(j+.5)/m,hp,cap,.82,.22) for j in range(m)]
            for j in range(1,int((cap-hp)/3.7)):
                z=hp+j*3.7
                with made(CONCRETE):quad(P_(0,z,.1),P_(L,z,.1),P_(L,z+.5,.1),P_(0,z+.5,.1))
    with made(SILVER):[beam([*q,hp],[*q,H-6],.7) for q in c[:-1]]
    r=pl.buffer(.7,join_style=2)
    with made(BLACK):ext(r.difference(pl.buffer(-.9,join_style=2)),cap,H,True)
    flat(pl,H-1.6)
    for dx,dy,w,l,h in((-3,2,7,5,2.6),(5,-3,4,4,1.8),(-6,-5,2,2,1.2)):ext(rect(ce[0]+dx,ce[1]+dy,w,l,12),H-1.6,H+h-1.6)
    lathe(ce[0]-4,ce[1]+6,[(.12,H-1.6),(.08,H+9)],6)
sh=np.array([-14,15.])*0
hexa([(1891,3986),(1900,3997.5),(1919,3999),(1931,3989),(1918,3974),(1904,3972.5)],98);hexa([(1897,3913),(1909,3928),(1923.5,3928.5),(1938,3916),(1926,3903),(1909,3901.5)],84)
def vault(x0,x1,y0,y1,z,r,ribs):     # волнистая стеклянная кровля атриума
    n=16;xs=np.linspace(x0,x1,n+1);zs=z+r*np.sin(np.linspace(0,np.pi,n+1))
    for i in range(n):quad([xs[i],y0,zs[i]],[xs[i+1],y0,zs[i+1]],[xs[i+1],y1,zs[i+1]],[xs[i],y1,zs[i]])
    for yy,s in((y0,1),(y1,-1)):
        for i in range(n):q=[[xs[i],yy,z-2],[xs[i+1],yy,z-2],[xs[i+1],yy,zs[i+1]],[xs[i],yy,zs[i]]];quad(*(q if s>0 else q[::-1]))
    for k in range(ribs+1):
        yy=y0+(y1-y0)*k/ribs
        for i in range(n):beam([xs[i],yy,zs[i]+.08],[xs[i+1],yy,zs[i+1]+.08],.28)
    for i in range(0,n+1,4):beam([xs[i],y0,zs[i]+.08],[xs[i],y1,zs[i]+.08],.2)
of(TEAL,vault)(1853,1868,3916,3977,hp+1.2,4.6,22);of(TEAL,vault)(1868,1882.5,3916,3977,hp+1.2,4.6,22)
a,b,c3=(1856,3915),(1884,3914),(1888,3890);T([[[*a,hp+3],[*c3,hp+1.4],[*b,hp+5.5]]]);
for u in np.linspace(0,1,12):p0=np.array([*a,hp+3.1])*(1-u)+np.array([*b,hp+5.6])*u;beam(p0,[*c3,hp+1.6],.2)
for q,w in(((a,b),(3,5.5)),((b,c3),(5.5,1.4)),((c3,a),(1.4,3))):quad([*q[1],hp],[*q[0],hp],[*q[0],hp+w[0]],[*q[1],hp+w[1]]);quad([*q[0],hp],[*q[1],hp],[*q[1],hp+w[1]],[*q[0],hp+w[0]])
done('r19914587','Almaty Towers',1895,3955)
# ==================== Театр Ауэзова
SW,SE,NE_,NW=map(np.array,((2074.2,4394.6),(2137.8,4400.1),(2127.8,4509.4),(2065.4,4504.4)));ht=19.5;b4=[SW,SE,NE_,NW];pl=orient(Polygon(b4));base=pl.buffer(-4.6,join_style=2);ext(pl.buffer(2.5,join_style=2),-4,.6);ext(pl.buffer(1.2,join_style=2),.6,1.2)
bc=np.array(base.exterior.coords)
for a,b in zip(bc[:-1],bc[1:]):
    L=np.hypot(*(b-a));m=int(L/3.1);wall(a,b,1.2,8.4,[box((k+.5)*L/m-1.25,1.6,(k+.5)*L/m+1.25,7.8) for k in range(m)],.45)
c=np.array(pl.exterior.coords);flat(pl.difference(base),8.4,False)
for a,b in zip(c[:-1],c[1:]):    # каменный фриз с рельефом нависает над стеклянным первым ярусом
    a_,d,n,L=frame3(a,b);wall(a,b,8.4,ht);m=int(round(L/6.4))
    for k in range(m+1):         # наклонные пилоны, расширяющиеся кверху
        q=a_+d*(L*k/m);w0,w1=.55,.95;lo=lambda s,o,z,w:[*(q+d*s*w+n*o),z]
        A=[lo(-1,-3.6,1.2,w0),lo(1,-3.6,1.2,w0),lo(1,-1.6,1.2,w0),lo(-1,-1.6,1.2,w0)];B_=[lo(-1,-.4,ht+.9,w1),lo(1,-.4,ht+.9,w1),lo(1,1.5,ht+.9,w1),lo(-1,1.5,ht+.9,w1)]
        M_=[lo(-1,-1.6,8.4,.7),lo(1,-1.6,8.4,.7),lo(1,.7,8.4,.7),lo(-1,.7,8.4,.7)]
        for X_,Y_ in((A,M_),(M_,B_)):
            for i in range(4):j=(i+1)%4;s=[X_[i],X_[j],Y_[j],Y_[i]];quad(*s[::-1])
        quad(*B_[::-1])
    rg=np.random.default_rng(int(L))
    for k in range(m):           # каменная кладка фриза и скульптурные вставки
        u0,u1=L*k/m+1.1,L*(k+1)/m-1.1
        for r in range(9):
            u=u0;zz=9.1+r*1.12
            while u<u1-.4:
                w=min(rg.uniform(.7,1.6),u1-u)
                if not(1<=r<=0) and rg.random()<.8:bar(a,b,u,zz,zz+1.02,o=float(rg.uniform(.04,.2)),u1=u+w-.08)
                u+=w
        if L<70:x=a_+d*(u0+u1)/2+n*.35;lathe(*x,[(.7,8.5),(.75,9.6),(.45,10.6),(.5,11.4),(.3,11.7),(.32,12.3),(0,12.6)],10)
flat(pl,ht);ext(pl.buffer(.4,join_style=2).difference(pl.buffer(-.9,join_style=2)),ht-.05,ht+.9,True)
sx=(SE-SW)/np.hypot(*(SE-SW));sy=(NW-SW)/np.hypot(*(NW-SW));Q=lambda u,v:SW+sx*u+sy*v;qd=lambda u0,u1,v0,v1:orient(poly(Q(u0,v0),Q(u1,v0),Q(u1,v1),Q(u0,v1)))
ft=qd(15.5,43.5,52,80);cf=np.array(ft.exterior.coords)     # сценическая коробка
for a,b in zip(cf[:-1],cf[1:]):
    wall(a,b,ht,ht+11);L=np.hypot(*(b-a))
    for k in range(1,9):bar(a,b,k*L/9,ht,ht+11,.35,.4)
flat(ft,ht+11);ext(ft.difference(ft.buffer(-.6,join_style=2)),ht+11,ht+12);ext(qd(26,34,59,73),ht+11,ht+11.8)
for i in range(6):
    for j in range(3):q=qd(13+i*6.1,17.8+i*6.1,86+j*6.4,91+j*6.4);ext(q.difference(q.buffer(-.45,join_style=2)),ht,ht+.9)
for s in(0,1):
    for i in range(3 if s else 2):
        for j in range(2):
            u,v=(46+i*5.6,53+j*5.4) if s else(4+i*5.4,53+j*5.4);q=qd(u,u+4.6,v,v+4.6);ext(q,ht,ht+.5);cq=np.array(q.exterior.coords)[:-1];t=q.centroid.coords[0]
            for k in range(4):T([[[*cq[k],ht+.5],[*cq[(k+1)%4],ht+.5],[*t,ht+1.9]]]);beam([*cq[k],ht+.55],[*t,ht+1.95],.16)
for k in range(9):ext(qd(12-k*.0,51.8,-3-(8-k)*.42,3),-4,.16*k-.1)
done('w42650899','Театр Ауэзова',2101,4452)
# ==================== Телебашня Кок-Тобе (371,5 м)
# Отметки площадок, чаш и рядов светодиодов — лист АЛ.2696.КМ проекта подсветки (Wikimedia Commons, «Башня Коктобе проектная документация»), диаметры сняты с того же чертежа.
# Грани, пояса, раскраска антенны и навеска — по фотографиям Commons 2008–2024. Здание у подножия — districts/medeu/models/kok_tobe_hill.py, прожекторы — districts/medeu/extra/kok_tobe.js.
cx,cy=6842,3012;H0=371.5;NS=16;W12=2*np.pi/12
P3=lambda r,t,z:[cx+r*math.cos(t),cy+r*math.sin(t),z]
RS=lambda z:float(np.interp(z,[0,8,39,44,161,171,181,240],[9.6,9.3,8.7,6.85,6.7,6.6,5.05,4.95]))   # радиус ствола
band=lambda r,z0,z1,n,r1=None:lathe(cx,cy,[(r,z0),(r if r1 is None else r1,z1)],n,False)
def shaft(z0,z1,step):   # шестнадцать граней из листов: рёбра по углам, горизонтальные швы
    m=max(1,round((z1-z0)/step));Z=np.linspace(z0,z1,m+1);lathe(cx,cy,[(RS(z),z) for z in Z],NS,False)
    with made(METAL):
        for k in range(NS):t=k*2*np.pi/NS;beam(P3(RS(z0)+.05,t,z0),P3(RS(z1)+.05,t,z1),.26,.3)
        for z in Z[1:-1]:lathe(cx,cy,[(RS(z),z-.07),(RS(z)+.07,z-.07),(RS(z)+.07,z+.07),(RS(z),z+.07)],NS,False)
def hoop(r,z,w,n=48):
    for k in range(n):beam(P3(r,k*2*np.pi/n,z),P3(r,(k+1)*2*np.pi/n,z),w)
def platform(z,R,heads=16):   # кольцевая площадка обслуживания: настил, подкосы, перила, прожекторы
    r=RS(z)
    with made(METAL):
        lathe(cx,cy,[(r,z-.25),(R,z-.25),(R,z),(r,z)],32,False)
        for k in range(16):t=(k+.5)*np.pi/8;beam(P3(R-.2,t,z-.2),P3(r,t,z-2.6),.16);beam(P3(R-.08,t,z),P3(R-.08,t,z+1.15),.08)
        hoop(R-.08,z+1.15,.08,32);hoop(R-.08,z+.6,.05,32)
    with made(BLACK):
        for k in range(heads):t=(k+.25)*2*np.pi/heads;beam(P3(R-.5,t,z+.15),P3(R-.75,t,z+.85),.62,.5)
def truss(r,z0,z1,n=12,bays=4):   # пояс окон за треугольной решёткой
    glass_=[(r-.55,z0),(r-.55,z1)]
    with made(GLASS):lathe(cx,cy,glass_,n,False)
    c=[np.array(P3(r-.12,k*2*np.pi/n,0)) for k in range(n+1)]
    with made(GRAPHITE):
        for a,b in zip(c[:-1],c[1:]):
            q=lambda t,z:[*(a+(b-a)*t)[:2],z]
            for i in range(bays):t0,tm,t1=i/bays,(i+.5)/bays,(i+1)/bays;beam(q(t0,z0),q(tm,z1),.17);beam(q(tm,z1),q(t1,z0),.17)
            beam(q(0,z0),q(0,z1),.3)
def under(r0,z0,r1,z1):   # днище чаши: двенадцать скосов с рёбрами и поясами
    with made(GRAPHITE):
        lathe(cx,cy,[(r0,z0),(r1,z1)],12,False)
        for k in range(24):t=k*np.pi/12;c=1 if k%2==0 else math.cos(W12/2);beam(P3(r0+.05,t,z0),P3(r1*c+.02,t,z1-.05),.2)
    with made(METAL):
        for f in(.35,.7):r,z=r0+(r1-r0)*f,z0+(z1-z0)*f;lathe(cx,cy,[(r,z-.12),(r+.16,z-.12),(r+.16,z+.12),(r,z+.12)],12,False)
def brim(r,z,w=.55):lathe(cx,cy,[(r-w,z),(r,z)][::-1],12,False)
def screen(R,z,h,n=48):   # ограда кровли чаши
    with made(METAL):
        for k in range(n):t=k*2*np.pi/n;c=math.cos(W12/2)/math.cos((t%W12)-W12/2);beam(P3(R*c,t,z),P3(R*c,t,z+h),.09)
        for q in(h,h*.5):
            for k in range(12):beam(P3(R,k*W12,z+q),P3(R,(k+1)*W12,z+q),.09)
# ствол: нижний ярус шире, выше 44 м — главный, над первой чашей — тонкий
shaft(8,39,5.2);shaft(44,171,4.9);shaft(181,240,4.6)
lathe(cx,cy,[(8.7,39),(9.1,39.1),(9.1,40.2),(7.6,40.4),(7.6,43.4),(6.85,44)],NS,False)
for z,R,h in((39.07,9.95,32),(43.99,9.9,16),(126.62,9.3,16),(161.34,9.3,16),(214.66,7.5,32),(230.67,7.5,16)):platform(z,R,h)
for z0,z1 in((127.2,129.8),(163.,165.4),(231.4,233.6)):   # окна технических этажей
    with made(GLASS):band(RS(z0)+.09,z0,z1,NS)
# нити светодиодных модулей: 112 по кругу, шаг 368 мм, ствол от 44 до 161 м. Светится по ним картинка web/src/ledtower.js, днём это тёмная сетка
with made(GRAPHITE):
    for z0,z1 in((45.6,126.),(130.2,160.8)):
        for k in range(NS):
            a0,a1=np.array(P3(RS(z0)+.22,k*2*np.pi/NS,z0)),np.array(P3(RS(z0)+.22,(k+1)*2*np.pi/NS,z0));b0,b1=np.array(P3(RS(z1)+.22,k*2*np.pi/NS,z1)),np.array(P3(RS(z1)+.22,(k+1)*2*np.pi/NS,z1))
            for i in range(7):
                u=(i+.5)/7;w=.028/2.6
                quad(a0+(a1-a0)*(u-w),a0+(a1-a0)*(u+w),b0+(b1-b0)*(u+w),b0+(b1-b0)*(u-w))
# первая чаша, 171–181 м
under(6.6,165.6,13.3,173.);band(13.6,173.,174.7,12);brim(13.6,174.7);truss(13.5,174.7,177.2);band(13.95,177.2,178.7,12);lathe(cx,cy,[(13.,177.2),(13.95,177.2)],12,False)
with made(TERRACOTTA):lathe(cx,cy,[(13.95,178.7),(5.1,179.7)],12,False)
screen(13.7,178.7,2.2);platform(181.08,8.6,32)
# вторая чаша, 240–253 м: два решётчатых пояса между белыми
under(5.,235.8,9.5,241.6);band(9.65,241.6,243.3,12);brim(9.65,243.3);truss(9.75,243.3,245.6);band(9.95,245.6,247.4,12);lathe(cx,cy,[(9.,245.6),(9.95,245.6)],12,False);brim(9.95,247.4);truss(9.95,247.4,249.7);band(10.15,249.7,252.,12);lathe(cx,cy,[(9.2,249.7),(10.15,249.7)],12,False)
with made(TERRACOTTA):lathe(cx,cy,[(10.15,252.),(2.2,253.)],12,False)
screen(9.9,252.,1.5)
# навеска связи: кабельная лестница, панельные антенны и тарелки на тонком стволе, балки у 126 м, стрела у верхней чаши
rg=np.random.default_rng(3)
with made(METAL):
    for t0 in(.35,2.6):
        for s in(-.09,.09):beam(P3(5.75,t0+s,182),P3(5.65,t0+s,236),.14)
        for z in np.arange(183,236,1.5):beam(P3(5.75,t0-.09,z),P3(5.75,t0+.09,z),.07)
    for z in np.arange(183,236,4.5):
        for t0 in(.35,2.6):beam(P3(5.,t0,z),P3(5.75,t0,z),.12)
    for s in(.1,3.24):
        for d in(-.16,.16):beam(P3(9.2,s+d,126.4),P3(11.6,s+d,126.4),.18);beam(P3(11.5,s+d,126.4),P3(11.5,s+d,129.4),.14);beam(P3(11.5,s+d,126.3),P3(7.,s+d,122.6),.14)
        beam(P3(11.5,s-.16,128.6),P3(11.5,s+.16,128.6),.12)
    for d in(-.05,.05):beam(P3(9.8,d,246.6),P3(14.2,d*.7,246.6),.16)
    beam(P3(14.1,-.05,246.6),P3(14.1,.05,246.6),.16);beam(P3(14.1,0,246.6),P3(14.1,0,245.3),.12)
    for t in(.6,2.2,3.9,5.3):beam(P3(9.2,t,252),P3(9.2,t,256.5),.1)
def drum(t,r,z,d):   # радиорелейная тарелка: барабан, развёрнутый наружу
    beam(P3(r-.9,t,z),P3(r,t,z),.14);u=np.array([math.cos(t),math.sin(t),0]);s=np.array([-u[1],u[0],0]);k=np.array([0,0,1.]);c=np.array(P3(r,t,z));q=[c+(s*math.cos(a)+k*math.sin(a))*d/2 for a in np.arange(12)*np.pi/6]
    for i in range(12):j=(i+1)%12;quad(q[i],q[j],q[j]+u*.45,q[i]+u*.45);T([[c+u*.45,q[i]+u*.45,q[j]+u*.45],[c,q[j],q[i]]])
with made(WHITE):
    for z,R in((215.6,7.7),(219.5,6.3),(224,6.3),(231.8,7.7),(227.5,6.3),(182.4,8.8)):
        for t in rg.uniform(0,2*np.pi,5):drum(t,R,z+rg.uniform(0,1.4),rg.choice([.9,1.2,1.8]))
    for z in(186,192,198,204,210,221,226):
        for t in(.35,2.6,4.6):
            for d in(-.17,.17):beam(P3(6.35,t+d,z),P3(6.35,t+d,z+2.3),.34,.18);beam(P3(5.,t+d,z+1.1),P3(6.3,t+d,z+1.1),.09)
# антенна: четыре ступени, красно-белые пояса, кольцевые площадки на стыках
A4=[(253,286.77,2.05),(286.77,313.3,1.6),(313.3,342.8,1.12),(342.8,364.6,.62)];red=True
for z0,z1,r in A4:
    m=max(3,round((z1-z0)/5.6))
    for k in range(m):
        with made(ACCENT if red else WHITE):lathe(cx,cy,[(r,z0+(z1-z0)*k/m),(r,z0+(z1-z0)*(k+1)/m)],20)
        red=not red
    with made(METAL):
        for t in(.9,4.04):   # лестница и ряды вибраторов
            for z in np.arange(z0+2.5,z1-2,1.7):beam(P3(r,t,z),P3(r+.95,t,z),.09);beam(P3(r+.95,t-.45/r*.6,z),P3(r+.95,t+.45/r*.6,z),.08)
            beam(P3(r+.45,t,z0+1.5),P3(r+.45,t,z1-1.5),.08)
        lathe(cx,cy,[(r,z0),(r+.35,z0+.05),(r+.35,z0+.35),(r,z0+.4)],20)
with made(ACCENT):lathe(cx,cy,[(.2,364.6),(.16,369.5),(.04,H0)],8)
for z,R,r in((286.77,3.75,1.6),(313.3,3.2,1.12),(342.8,2.2,.62),(364.6,1.9,.2)):   # кольцо-корзина со спицами
    with made(GRAPHITE):
        lathe(cx,cy,[(r,z-.12),(R,z-.12),(R,z+.05),(r,z+.05)],24,False);hoop(R,z+1.25,.1,24);hoop(R,z+.65,.06,24);hoop(R*.86,z-1.3,.12,24)
        for k in range(12):t=k*np.pi/6;beam(P3(R,t,z),P3(R,t,z+1.25),.08);beam(P3(R,t,z),P3(R*.86,t,z-1.3),.09);beam(P3(R*.86,t,z-1.3),P3(r,t,z-1.9),.1)
    with made(SIGN_R):   # заградительные огни
        for k in range(4):t=k*np.pi/2+.4;lathe(*P3(R,t,0)[:2],[(.17,z+1.25),(.2,z+1.45),(.14,z+1.7),(0,z+1.78)],8)
with made(SIGN_R):
    for z,R in((181.1,8.55),(252.,9.9)):
        for k in range(4):t=k*np.pi/2+.4;lathe(*P3(R,t,0)[:2],[(.2,z+1.3),(.24,z+1.55),(.16,z+1.85),(0,z+1.95)],8)
done('kok-tobe','Телебашня Кок-Тобе',cx,cy)
# ==================== Каток Медеу
o=[e for e in json.load(open('data/big/ovm.json')) if (e['rid'] or '').startswith('w171504550')][0]['g']['coordinates'];o=o[0] if isinstance(o[0][0][0],float) else o[0][0];f=orient(Polygon([loc(b,a) for a,b in o]));mr=np.array(f.minimum_rotated_rectangle.exterior.coords);e1,e2=mr[1]-mr[0],mr[2]-mr[1];ax=(e1 if np.hypot(*e1)>np.hypot(*e2) else e2);LL,WW=sorted((np.hypot(*e1),np.hypot(*e2)))[::-1];ax/=np.hypot(*ax);C=np.array(f.centroid.coords[0]);ay=np.array([-ax[1],ax[0]]);G=lambda u,v:C+ax*u+ay*v;print('Медеу габарит',LL.round(),WW.round())
def stad(L_,W_,n=28):r=W_/2;a=L_/2-r;p=[G(a+r*np.cos(t),r*np.sin(t)) for t in np.linspace(-np.pi/2,np.pi/2,n)]+[G(-a-r*np.cos(t),-r*np.sin(t)) for t in np.linspace(-np.pi/2,np.pi/2,n)];return orient(Polygon(p))
Li,Wi=min(200,LL*.8),min(84,WW*.62);ice=stad(Li,Wi);ext(stad(Li+16,Wi+16).difference(ice.buffer(-.1)),-14,1.1);side(ice,-14,.9)
with made(WHITE):flat(ice,.9)
ext(ice.buffer(.7).difference(ice.buffer(.45)),.8,2.3,True)
for k in range(11):       # ступени трибун: длинная западная сторона и чаша у торца
    q0,q1=Wi/2+9+k*1.75,Wi/2+9+(k+1)*1.75
    for s,a,b in((-1,-Li*.40,Li*.40),(1,-Li*.40,Li*.05)):ext(orient(poly(*[tuple(G(*q)) for q in((a,s*q0),(b,s*q0),(b,s*q1),(a,s*q1))])),-14,1.4+k*.95)
R0_=Wi/2+9;ca=Li/2-Wi/2
for k in range(9):
    r0,r1=R0_+k*2.,R0_+(k+1)*2.;ts=np.linspace(-1.25,1.25,40);ext(orient(Polygon([tuple(G(ca+r0*np.cos(t),r0*np.sin(t))) for t in ts]+[tuple(G(ca+r1*np.cos(t),r1*np.sin(t))) for t in ts[::-1]])),-14,1.4+k*1.05)
rr=R0_+18.2
for t in np.linspace(-1.25,1.25,26):p,q=G(ca+rr*np.cos(t),rr*np.sin(t)),G(ca+(rr+3.2)*np.cos(t),(rr+3.2)*np.sin(t));beam([*q,-14],[*p,12.5],1.1,1.4)     # наклонные пилоны фасада
ts=np.linspace(-1.27,1.27,40);ext(orient(Polygon([tuple(G(ca+(rr-.6)*np.cos(t),(rr-.6)*np.sin(t))) for t in ts]+[tuple(G(ca+(rr+1.)*np.cos(t),(rr+1.)*np.sin(t))) for t in ts[::-1]])),7,13.2,True)
s=-1;q0=Wi/2+9+11*1.75;ext(orient(poly(*[tuple(G(*q)) for q in((-Li*.40,s*q0),(Li*.40,s*q0),(Li*.40,s*(q0+9)),(-Li*.40,s*(q0+9)))])),-14,13);cn=orient(poly(*[tuple(G(*q)) for q in((-Li*.41,s*(q0-11)),(Li*.41,s*(q0-11)),(Li*.41,s*(q0+9.5)),(-Li*.41,s*(q0+9.5)))]));ext(cn,17.2,18.1,True)
for u in np.linspace(-Li*.39,Li*.39,19):beam([*G(u,s*(q0+8.5)),13],[*G(u,s*(q0+8.5)),17.3],.5);beam([*G(u,s*(q0+4)),13],[*G(u,s*(q0-10)),17.2],.4)
a,b=G(-ca-Wi/2-14,-13),G(-ca-Wi/2-14,13);nb=orient(poly(a,b,b-ax*1.6,a-ax*1.6));ext(nb,7,19,True)
with made(SHOP):ext(orient(poly(a+ax*.12+ay*1,b+ax*.12-ay*1,b-ay*1,a+ay*1)),8.2,18,True)
[beam([*(a+(b-a)*u-ax*.8),-14],[*(a+(b-a)*u-ax*.8),7.2],1.) for u in(.2,.8)]
for x,y in((13625,-4875),(13594,-4840),(13654,-4915),(13487,-4917),(13515,-4953),(13546,-4992),(13457,-4888),(13549,-4811)):      # осветительные мачты по координатам OSM
    NOW.append(METAL)
    for i,j in((-1.6,-1.6),(1.6,-1.6),(1.6,1.6),(-1.6,1.6)):beam([x+i,y+j,-14],[x+i*.6,y+j*.6,36],.4)
    for z in range(-10,36,5):
        k=1.6-(z+14)/50*.64
        for i in range(4):c4=[(-k,-k),(k,-k),(k,k),(-k,k)];p,q=c4[i],c4[(i+1)%4];beam([x+p[0],y+p[1],z],[x+q[0],y+q[1],z+5],.2)
    d=(C-[x,y])/np.hypot(*(C-[x,y]));n=np.array([-d[1],d[0]]);ext(orient(poly(*[tuple(np.array([x,y])+n*u+d*v) for u,v in((-3.6,1),(3.6,1),(3.6,1.6),(-3.6,1.6))])),30,38,True)
    NOW.pop()
    with made(LIGHT):
        for u in(-2.6,-.9,.9,2.6):
            for z in(31.2,33.2,35.2,37.):ext(orient(poly(*[tuple(np.array([x,y])+n*(u+k)+d*v) for k,v in((-.55,1.62),(.55,1.62),(.55,1.72),(-.55,1.72))])),z-.4,z+.4,True)
# белый пилон с вертикальной надписью у табло: видео с гондолы 2023 года, место — по фото 2005 года, оценка
e_=ay if ay[0]>0 else -ay;y_=ax if ax[1]>0 else -ax;q_=C+y_*(ca+Wi/2+17)+e_*21;v_=np.array([y_[1],-y_[0]])
with made(WHITE):ext(orient(poly(*[tuple(q_+v_*i+y_*j) for i,j in((-2.4,-1.3),(2.4,-1.3),(2.4,1.3),(-2.4,1.3))])),-14,33,True)
from zone_signs import sign
for k in(-1,1):
    n_=-e_ if k<0 else e_;d_=np.array([0,0,1.])
    sign(lambda u,z,o:[*(q_+n_*(2.4+o)+np.array([-n_[1],n_[0]])*-z),u],'JUSAN',9,-1.1,2.3,'bold',SIGN_O)
done('w171504550','Каток Медеу',*np.round(C))
# ==================== Вознесенский собор
# План — части здания в OSM, высоты ярусов — sobor_cal.py (положение камер по четырём фото). Строится в своих осях: x на восток вдоль собора, 0 — главный купол.
def pan(a,b,g,o0,o1):    # плоская фигура (u,z) на стене a-b, выдавленная от o0 до o1 наружу
    a,d,n,L=frame3(a,b);m=lambda q,o:np.dstack([a[0]+d[0]*q[...,0]+n[0]*o,a[1]+d[1]*q[...,0]+n[1]*o,q[...,1]])
    for p in pp(g):
        T(m(cut(p),o1));p=orient(p)
        for r in[p.exterior,*p.interiors]:
            c=np.array(r.coords)[:,:2];P=lambda s,o:[a[0]+d[0]*s[0]+n[0]*o,a[1]+d[1]*s[0]+n[1]*o,s[1]]
            for s,t in zip(c[:-1],c[1:]):
                with made(ACCENT if o1-o0>2 and abs(s[0]-t[0])>.05 else NOW[-1]):quad(P(s,o1),P(s,o0),P(t,o0),P(t,o1))    # глубокий щипец — это скат кровли
def seg(c):return list(zip(c[:-1],c[1:]))
def ringz(g,z0,z1,o,i=.3,no=Polygon()):ext(g.buffer(o,join_style=2).difference(g.buffer(-i,join_style=2)).difference(no),z0,z1,True)
ringz0=ringz
def cornice(g,z,o=.45,h=.8,dent=.42,no=Polygon()):    # карниз с сухариками, no — где он прерван
    ringz(g,z,z+h*.3,o*.35,no=no);of(TERRACOTTA,ringz0)(g,z+h*.3,z+h*.62,.06,no=no);ringz(g,z+h*.62,z+h,o,no=no)
    for a,b in seg(np.array(orient(g).exterior.coords)):
        L=np.hypot(*(b-a));m=int(L/dent)
        for k in range(m):
            u=(k+.5)*L/m
            if not no.contains(Point(a+(b-a)*u/L)):pan(a,b,box(u-.1,z+h*.3,u+.1,z+h*.62),-.05,o*.75)
def pil(a,b,u,z0,z1,w=.8,o=.28):    # пилястра с базой, капителью и филёнкой
    pan(a,b,box(u-w/2,z0,u+w/2,z1),0,o*.7);pan(a,b,box(u-w/2-.1,z0,u+w/2+.1,z0+.55),0,o);pan(a,b,box(u-w/2-.1,z1-.3,u+w/2+.1,z1),0,o*1.15);pan(a,b,box(u-w/2-.05,z1-1.15,u+w/2+.05,z1-1.02),0,o)
def win(a,b,u,z,w,h,k='p',n=1):    # наличник, сандрик, подоконник и переплёт
    l,r=u-w/2,u+w/2;t=z+h;pan(a,b,box(l-.32,z-.1,r+.32,t+.25).difference(box(l,z,r,t)),0,.13)
    pan(a,b,box(l-.45,z-.32,r+.45,z-.1),0,.24)
    for s in(l-.2,r+.2):pan(a,b,box(s-.1,z-.5,s+.1,z-.32),0,.18)
    if k=='p':pan(a,b,Polygon([(l-.42,t+.25),(r+.42,t+.25),(r+.42,t+.62),(u+w*.3,t+.72),(u,t+1.15),(u-w*.3,t+.72),(l-.42,t+.62)]),0,.2);c=[(l-.5,t+.62),(u-w*.3,t+.72),(u,t+1.15),(u+w*.3,t+.72),(r+.5,t+.62)];trim(a,b,LineString(c).buffer(.07,cap_style=2,join_style=2),.1,.32)
    elif k=='g':pan(a,b,box(l-.4,t+.25,r+.4,t+.6),0,.2);pan(a,b,box(l-.52,t+.6,r+.52,t+.75),0,.34)
    for q in range(1,n):x=l+w*q/n;pan(a,b,box(x-.13,z,x+.13,t),-.3,.08)
    m=max(2,round(w/n/.42))
    for q in range(n):
        x0=l+w*q/n
        for i in range(1,m):x=x0+w/n*i/m;pan(a,b,box(x-.035,z,x+.035,t),-.3,-.16)
    for i in range(1,max(2,round(h/.55))):zz=z+h*i/max(2,round(h/.55));pan(a,b,box(l,zz-.035,r,zz+.035),-.3,-.17)
def face(a,b,z0,z1,W,depth=.32):    # стена с окнами: (u,z,ширина,высота,вид,число створок)
    wall(a,b,z0,z1,[box(u-w/2,z,u+w/2,z+h) for u,z,w,h,*_ in W],depth)
    for q in W:win(a,b,*q)
half=lambda u,z,r,n=14:Polygon([(u+r*np.cos(t),z+r*np.sin(t)) for t in np.linspace(0,np.pi,n)])
def koko(a,b,u,z,r,back=.8,rays=0,fan=False,m=TERRACOTTA):    # кокошник: архивольт, веер лепестков, полукруглое окно
    pan(a,b,half(u,z,r),-back,0);pan(a,b,half(u,z,r).difference(half(u,z,r*.84)),0,.2);i=.3 if not fan else .34;pan(a,b,half(u,z,r*i).difference(half(u,z,r*i*.72)) if fan else half(u,z,r*i,8),0,.12)
    for k in range(rays):
        t=(k+.5)*np.pi/rays;w=np.pi/rays*.36;of(m,pan)(a,b,Polygon([(u+r*q*np.cos(t+s*w),z+r*q*np.sin(t+s*w)) for q,s in((.42,-.8),(.68,-1),(.76,0),(.68,1),(.42,.8))]),0,.1)
def keel(w,z,h,n=9):    # килевидный верх: полуширина, низ, высота; список точек справа налево
    R=[(w*np.cos(t),z+h*.76*np.sin(t)) for t in np.linspace(0,np.pi*.41,n)];x,y=R[-1];R+=[(x*.4,y+(z+h-y)*.4),(0,z+h)];return R+[(-p,q) for p,q in R[:-1][::-1]]
def octo(x,y,ap):r=ap/np.cos(np.pi/8);return Polygon([(x+r*np.cos(t),y+r*np.sin(t)) for t in np.pi/8+np.arange(8)*np.pi/4])
def facet(x,y,prof,rib=0):    # гранёный купол с рёбрами
    k=1/np.cos(np.pi/8);lathe(x,y,[(r*k,z) for r,z in prof],8,False,np.pi/8)
    if rib:
        for j in range(8):t=np.pi/8+j*np.pi/4;[beam([x+r*k*np.cos(t),y+r*k*np.sin(t),z],[x+s*k*np.cos(t),y+s*k*np.sin(t),w],rib) for (r,z),(s,w) in seg(prof)]
def onion(x,y,z,r,h):    # луковица: z — низ, r — радиус, h — высота
    facet(x,y,[(r*a,z+h*b) for a,b in((.62,0),(.86,.1),(.99,.24),(1.,.36),(.9,.5),(.66,.64),(.4,.76),(.22,.88),(.12,1.))])
def cross(x,y,z,h):    # ажурный крест: плоскость смотрит на запад, цепи к луковице
    s=h/3.;beam([x,y,z],[x,y,z+h],.09*s);c=z+h*.66;beam([x,y-.95*s,c],[x,y+.95*s,c],.09*s)
    for dy,dz in((0,1.),(0,.33),(0,-.35),(0,-.95),(.65,.33*0),(-.65,0),(0,0)):
        R=.27*s;P=[(y+dy*s+R*np.cos(t),c+dz*s*.75+R*np.sin(t)) for t in np.linspace(0,2*np.pi,9)]
        for p,q in seg(P):beam([x,*p],[x,*q],.07*s)
    for k in(-1,1):
        for e in(-1,1):beam([x,y+k*.9*s,c],[x+e*.62*s,y+k*1.02*s,z-1.5*s],.035)
def dia(x,y,prof,n):    # роспись купола и шатра ромбами: белые и цвета кровли; у четырёхгранного шатра prof — углы сечений
    ring=lambda r:[(x+r/np.cos(np.pi/8)*np.cos(t),y+r/np.cos(np.pi/8)*np.sin(t)) for t in np.pi/8+np.arange(8)*np.pi/4]
    for lv,((r,z),(q,w)) in enumerate(seg(prof)):
        A_,B_=[np.array([[*v,e] for v in(ring(g) if np.isscalar(g) else g)]) for g,e in((r,z),(q,w))];N_=len(A_)
        for j in range(N_):
            P=lambda u,v:(A_[j]*(1-u)+A_[(j+1)%N_]*u)*(1-v)+(B_[j]*(1-u)+B_[(j+1)%N_]*u)*v
            for k in range(n):
                a,b,c_,d=P(k/n,0),P((k+1)/n,0),P((k+1)/n,1),P(k/n,1);m=(a+b+c_+d)/4
                with made(TERRACOTTA if (j*n+k+lv)%3==0 else ACCENT):T([[d,a,m],[b,c_,m]])
                with made(WHITE):T([[a,b,m],[c_,d,m]])
def ball(x,y,z,r):lathe(x,y,[(r*np.cos(t),z+r*np.sin(t)) for t in np.linspace(-np.pi/2,np.pi/2,7)],10)
def crest(p,q,z,h=.75):    # ажурная решётка по карнизу
    p,q=np.array(p,float),np.array(q,float);L=np.hypot(*(q-p));m=max(1,round(L/.8));beam([*p,z+h*.75],[*q,z+h*.75],.06)
    for k in range(m):
        a,b=p+(q-p)*k/m,p+(q-p)*(k+1)/m;c=(a+b)/2;beam([*a,z],[*b,z+h*.75],.05);beam([*b,z],[*a,z+h*.75],.05);beam([*c,z+h*.37],[*c,z+h*1.1],.06)
def hip(p,q,z0,z1):    # скат между двумя контурами с одинаковым числом вершин
    for i in range(len(p)):j=(i+1)%len(p);quad([*p[i],z0],[*p[j],z0],[*q[j],z1],[*q[i],z1])
def plinth(g,h=1.3):    # тёмно-красный цоколь с белыми рамами (панорама 2014 и 2023)
    q=g.buffer(.32,join_style=2)
    with made(TERRACOTTA):ext(q,-3,h*.72)
    ringz(g,h*.72,h,.2);ringz(g,h-.12,h,.36)
    for a,b in seg(np.array(orient(q).exterior.coords)):
        L=np.hypot(*(b-a));m=round(L/3.6)
        for k in range(m):u0,u1=k*L/m+.45,(k+1)*L/m-.45;f=box(u0,.12,u1,h*.72-.14);trim(a,b,f.difference(f.buffer(-.1,join_style=2)),0,.05)
def of(m,f):    # всё, что строит f, — из материала m
    def g(*a,**k):
        with made(m):return f(*a,**k)
    return g
flat0=flat;trim,cornice,pil,win,crest=[of(WHITE,q) for q in(pan,cornice,pil,win,crest)];ringz=of(WHITE,ringz);hip,flat=of(ACCENT,hip),of(ACCENT,flat);onion,cross,ball=[of(GOLD,q) for q in(onion,cross,ball)]
XW,XN,B0,TW,YN=-37.,-29.,14.1,-21.3,7.7
# --- четверик и рукав: два этажа
bod=box(-B0,-B0,B0,B0);nav=box(XN,-YN,-B0+.1,YN);low=unary_union([box(B0-.1,-B0,16.2,B0),box(16,-8.7,18.1,8.7)]);aps=box(B0-.1,-YN,16.2,YN)
for g in(bod,nav,low):plinth(g)
def two(a,b,G1,G2,P):
    L=np.hypot(b[0]-a[0],b[1]-a[1]);face(a,b,1.2,7.,G1);face(a,b,7.,13.3,G2)
    for u in P:pil(a,b,u,1.3,6.2,.85);pil(a,b,u,7.6,13.,.8)
M=B0
for a,b in(((-M,-M),(M,-M)),((M,M),(-M,M))):    # южный и северный фасады
    two(a,b,[(M-10.4,2.6,2.6,2.5,'g',2),(M+10.4,2.6,2.6,2.5,'g',2)],[(M+q*10.5,9.2,1.05,2.1) for q in(-1,1)]+[(M+q*5.1,9.2,1.5,2.) for q in(-1,1)]+[(M,9.1,2.4,2.6)],(.45,M-7.1,M-2.9,M+2.9,M+7.1,2*M-.45))
    k=[(M+x,z) for x,z in((3.,13.2),(2.5,13.9),(1.,15.),(0,15.35),(-1.,15.),(-2.5,13.9),(-3.,13.2))];pan(a,b,Polygon(k),-3.6,.1)
    for w_,o in((.16,.75),(.42,.45)):trim(a,b,LineString([(x,z+.15) for x,z in k]).buffer(w_,cap_style=2,join_style=2),0,o)
    for s in(-.6,.6):pan(a,b,Point(M+s,13.7).buffer(.34,quad_segs=4),0,.2)
    a_,d,n,L=frame3(a,b);cr=a_+d*M+n*.5
    beam([*(cr-d*1.),15.45],[*(cr+d*1.),15.45],.12);beam([*cr,15.4],[*cr,16.9],.12);beam([*(cr-d*.4),16.4],[*(cr+d*.4),16.4],.12);[beam([*(cr+d*s*1.),15.5],[*(cr+d*s*.12),16.2],.1) for s in(-1,1)]
    # одноэтажный притвор с фронтоном, навесом и круглым крыльцом
    p=a_+d*(M-8.2)+n*2.2;q=a_+d*(M+8.2)+n*2.2;w8=8.2;pr=orient(Polygon([p,q,q-n*2.4,p-n*2.4]));plinth(pr);H=[(w8-5.1,2.,1.6,2.3,'g'),(w8+5.1,2.,1.6,2.3,'g')]
    wall(p,q,1.2,5.6,[box(u-w/2,z,u+w/2,z+h) for u,z,w,h,*_ in H]+[box(w8-1.2,1.25,w8+1.2,4.3)],.4)
    for h in H:win(p,q,*h)
    for u in(.5,w8-2.6,w8+2.6,2*w8-.5):pil(p,q,u,1.3,5.5,.85)
    pan(p,q,box(w8-1.55,1.25,w8+1.55,4.65).difference(box(w8-1.2,1.25,w8+1.2,4.3)),0,.2);pan(p,q,box(w8-.04,1.25,w8+.04,4.3),-.4,-.25)
    of(BLACK,pan)(p,q,box(w8-1.2,1.25,w8+1.2,4.3),-.42,-.38)
    for s in(-1,1):
        o=p+d*(w8+s*1.95)+n*.35
        with made(BLACK):beam([*(o-n*.3),3.55],[*o,3.55],.05);lathe(*o,[(.03,2.95),(.12,3.05),(.17,3.4),(.2,3.42),(.04,3.62)],6)
    for s in(-.6,.6):
        for zz in(1.5,2.9):of(GRAPHITE,pan)(p,q,box(w8+s-.4,zz,w8+s+.4,zz+1.15),-.4,-.32)
    for x,y in((p-n*2.4,p),(q,q-n*2.4)):wall(x,y,1.2,5.6)
    cornice(pr,5.5,.5,.8);e=[p-d*.6+n*.6,q+d*.6+n*.6,q+d*.6-n*2.3,p-d*.6-n*2.3];t=[p+d*2.6-n*2.1,q-d*2.6-n*2.1,q-d*2.6-n*2.2,p+d*2.6-n*2.2];hip(e,t,6.3,8.1)
    g=[(w8-3.,5.8),(w8+3.,5.8),(w8+3.,6.5),(w8+2.2,6.5),(w8,8.4),(w8-2.2,6.5),(w8-3.,6.5)];pan(p,q,Polygon(g),-2.2,.25);trim(p,q,LineString(g[2:]).buffer(.16,cap_style=2,join_style=2),0,.8);trim(p,q,LineString([(x,z-.32) for x,z in g[2:]]).buffer(.09,cap_style=2,join_style=2),.2,.6)
    cr=p+d*w8+n*.6;beam([*cr,8.3],[*cr,9.9],.12);beam([*(cr-d*.45),9.4],[*(cr+d*.45),9.4],.12)
    A_=[(w8+2.3*np.cos(t_),4.5+1.25*np.sin(t_)) for t_ in np.linspace(0,np.pi,13)];of(ACCENT,pan)(p,q,LineString(A_).buffer(.09,cap_style=2,join_style=2),0,2.1);trim(p,q,LineString(A_).buffer(.14,cap_style=2,join_style=2),2.02,2.16)
    for s in(-2.2,2.2):o=p+d*(w8+s);beam([*(o+n*.1),3.],[*(o+n*1.9),4.5],.13)
    o=p+d*w8+n*.2
    for k_ in range(6):r=2.6+k_*.42;P_=[tuple(o+d*r*np.cos(t_)+n*r*np.sin(t_)*.95) for t_ in np.linspace(0,np.pi,19)];of(STONE,ext)(orient(Polygon(P_)),-3,1.2-k_*.2)
    with made(BLACK):    # перила по краям крыльца
        for s in(-1,1):
            R_=[(o+d*(s*2.5)+n*.15,1.2),(o+d*(s*2.9)+n*1.3,1.),(o+d*(s*3.6)+n*2.6,.3)]
            for (u_,z_),(v_,y_) in zip(R_[:-1],R_[1:]):
                beam([*u_,z_+.95],[*v_,y_+.95],.06);beam([*u_,z_+.5],[*v_,y_+.5],.04)
            for u_,z_ in R_:beam([*u_,z_-.3],[*u_,z_+.95],.06)
two((-M,M),(-M,YN),[(3.2,2.6,1.6,2.5,'g')],[(3.2,9.2,1.05,2.1)],(.45,));two((-M,-YN),(-M,-M),[(3.2,2.6,1.6,2.5,'g')],[(3.2,9.2,1.05,2.1)],(2*0+5.95,))
Ln=-M-XN
for a,b in(((XN,-YN),(-M,-YN)),((-M,YN),(XN,YN))):two(a,b,[(Ln*q,2.6,1.6,2.5,'g') for q in(.17,.5,.83)],[(Ln*q,9.2,1.2,2.1) for q in(.17,.5,.83)],(.45,Ln*.335,Ln*.665))
wall((M,-M),(M,M),6.9,13.3,[box(M+q-.52,9.2,M+q+.52,11.3) for q in(-10.8,10.8)],.3);[win((M,-M),(M,M),M+q,9.2,1.05,2.1) for q in(-10.8,10.8)];[pil((M,-M),(M,M),u,7.6,13.,.8) for u in(.45,2*M-.45)]
# --- алтарная часть
for a,b in(((16.2,-YN),(16.2,YN)),((M,-YN),(16.2,-YN)),((16.2,YN),(M,YN))):
    L=np.hypot(b[0]-a[0],b[1]-a[1]);face(a,b,6.9,13.3,[(L*q,9.2,1.3 if q!=.5 else 2.2,2.2) for q in(.2,.5,.8)] if L>5 else []);[pil(a,b,u,7.6,13.,.7) for u in((.45,L*.34,L*.66,L-.45) if L>5 else ())]
c=np.array(orient(low).exterior.coords)
for a,b in seg(c):
    L=np.hypot(*(b-a))
    if a[0]<14.05 and b[0]<14.05:continue
    m=int(L/3.4);face(a,b,1.2,6.2,[((k+.5)*L/m,2.6,1.6,2.4,'g') for k in range(m)] if L>3 else []);[pil(a,b,min(max(k*L/m,.4),L-.4),1.3,6.,.6) for k in range(m+1)] if L>3 else None
cornice(low,6.,.5,.8);
for x0,x1,y in((16.8,14.3,14.7),(18.7,16.3,9.3)):hip([(x0-9*0,-y),(x0,y),(x1-1,y),(x1-1,-y)],[(x1,-y+1.6),(x1,y-1.6),(x1-.1,y-1.6),(x1-.1,-y+1.6)],6.8,8.4)
k=[(YN+x,z) for x,z in((3.,13.2),(2.5,13.9),(1.,15.),(0,15.35),(-1.,15.),(-2.5,13.9),(-3.,13.2))];pan((16.2,-YN),(16.2,YN),Polygon(k),-6,.1);trim((16.2,-YN),(16.2,YN),LineString(k).buffer(.18,cap_style=2,join_style=2),0,.7)
# --- пояс между этажами, главный карниз, кровля
up=unary_union([bod,nav,aps]);ringz(up,6.2,6.5,.2);ringz(up,6.75,7.1,.75)
for g in pp(up):
    p=np.array(orient(g.buffer(.75,join_style=2)).exterior.coords)[:-1];q=np.array(orient(g.buffer(.05,join_style=2)).exterior.coords)[:-1]
    if len(p)==len(q):hip(p,q,7.1,7.65)
cornice(up,13.,.75,.95,.5);flat(up.buffer(.6,join_style=2),13.9)
sq=lambda r:[(-r,-r),(r,-r),(r,r),(-r,r)];hip(sq(M+.75),sq(7.3),13.95,16.9);flat(box(-7.3,-7.3,7.3,7.3),16.9)
for s in(1,-1):    # двускатная кровля рукава и алтаря
    for x0,x1 in((XN-.3,-M+4),(M-4,16.8)):q=[[x0,-s*(YN+.75),13.95],[x1,-s*(YN+.75),13.95],[x1,0,16.1],[x0,0,16.1]];of(ACCENT,quad)(*(q if s>0 else q[::-1]))
T([[[16.8,-YN-.75,13.95],[16.8,YN+.75,13.95],[16.8,0,16.1]]])
for s in(-1,1):
    crest((-6,s*M),(-3.3,s*M),13.95);crest((3.3,s*M),(6,s*M),13.95);crest((-M,s*M),(-12.6,s*M),13.95);crest((12.6,s*M),(M,s*M),13.95);crest((XN+.5,s*YN),(-M-.8,s*YN),13.95);crest((M,s*M),(M,s*12.4),13.95);crest((-M,s*M),(-M,s*12.4),13.95)
# --- западный фасад рукава: пятичастный, двойной фронтон и килевидный кокошник
a,b=(XN,YN),(XN,-YN);wall(a,b,6.5,13.3,[box(YN+q-.8,9.1,YN+q+.8,11.3) for q in(-5.1,5.1)]+[Polygon([(YN-2.3,9.1),(YN+2.3,9.1),(YN+2.3,11.4),(YN,12.5),(YN-2.3,11.4)])],.35)
for q in(-5.1,5.1):win(a,b,YN+q,9.1,1.6,2.2,'n');trim(a,b,LineString([(YN+q-1.1,11.7),(YN+q,12.7),(YN+q+1.1,11.7),(YN+q-1.1,11.7)]).buffer(.09,join_style=2),0,.2)
for q in(-1.3,1.3):pan(a,b,box(YN+q-.14,9.1,YN+q+.14,12.),-.35,.1)
for q in np.arange(-2.,2.1,.5):pan(a,b,box(YN+q-.035,9.1,YN+q+.035,12.4-abs(q)*.45),-.35,-.18)
for zz in(9.65,10.2,10.8,11.4):pan(a,b,box(YN-2.3,zz-.035,YN+2.3,zz+.035),-.35,-.2)
for u in(.5,YN-3.7,YN-2.85,YN+2.85,YN+3.7,2*YN-.5):pil(a,b,u,7.6,13.,.6)
g=[(YN-8.4,13.7),(YN+8.4,13.7),(YN+3.,15.3),(YN+3.,16.)]+[(YN+x,z) for x,z in keel(2.55,16.,3.3)]+[(YN-3.,16.),(YN-3.,15.3)]
pan(a,b,Polygon(g[:4]+[(YN-3.,16.),(YN-3.,15.3)]),-.9,.1);pan(a,b,Polygon([(YN+x,z) for x,z in keel(2.55,15.6,3.7)]),-4.2,.1)
for w_,o,dz in((.17,.8,0),(.1,.55,-.4)):trim(a,b,LineString([(x,z+dz) for x,z in g[1:]+g[:1]]).buffer(w_,cap_style=2,join_style=2),0,o)
pan(a,b,Point(YN,16.9).buffer(1.1,quad_segs=6).difference(Point(YN,16.9).buffer(.8,quad_segs=6)),0,.25)
g=[(YN-3.,13.2),(YN-2.6,13.5),(YN,15.),(YN+2.6,13.5),(YN+3.,13.2)];pan(a,b,Polygon(g),0,.35);trim(a,b,LineString(g).buffer(.15,cap_style=2,join_style=2),0,.95)
beam([XN-.4,0,19.2],[XN-.4,0,21.2],.13);beam([XN-.4,-.6,20.5],[XN-.4,.6,20.5],.13);[beam([XN-.4,s*.35,20.15],[XN-.4,-s*.35,20.85],.09) for s in(-1,1)]
# --- западный притвор с порталом
por=box(XW,-YN,XN+.1,YN);plinth(por);a,b=(XW,YN),(XW,-YN);A_=half(YN,5.6,2.35,17).union(box(YN-2.35,1.25,YN+2.35,5.65));H=[(YN-5.6,2.6,1.75,2.5,'g'),(YN+5.6,2.6,1.75,2.5,'g')]
wall(a,b,1.2,6.2,[box(u-w/2,z,u+w/2,z+h) for u,z,w,h,*_ in H]+[A_.intersection(box(0,0,99,6.2))],.45);[win(a,b,*h) for h in H]
for u in(.5,YN-4.15,YN+4.15,2*YN-.5):pil(a,b,u,1.3,6.1,.9)
g=Polygon([(YN-5.,6.1),(YN+5.,6.1),(YN+5.,8.2),(YN+3.6,8.2),(YN,11.3),(YN-3.6,8.2),(YN-5.,8.2)]);fr=g.difference(A_);pan(a,b,fr,-.45,.3);q=A_.intersection(box(0,6.2,99,99));wall(a,b,6.1,6.2,[],.4) if 0 else pan(a,b,q,-.6,-.45)
r_=[(YN+5.1,8.3),(YN+3.6,8.3),(YN,11.35),(YN-3.6,8.3),(YN-5.1,8.3)]
for w_,o,dz in((.18,1.,0),(.1,.75,-.42)):trim(a,b,LineString([(x,z+dz) for x,z in r_]).buffer(w_,cap_style=2,join_style=2),.2,o)
pan(a,b,Polygon([(YN+3.7,8.2),(YN,11.3),(YN-3.7,8.2)]),-6.,0);pan(a,b,box(YN-5.,7.9,YN+5.,8.25),-3.,.1)    # кровля фронтона уходит вглубь
pan(a,b,half(YN,5.6,2.95,17).difference(half(YN,5.6,2.35,17)),.3,.5)
for r in(1.45,.5):pan(a,b,half(YN,5.6,r+.09,13).difference(half(YN,5.6,r-.09,13)),-.45,-.15)
for t in np.linspace(0,np.pi,13)[1:-1]:trim(a,b,LineString([(YN+.5*np.cos(t),5.6+.5*np.sin(t)),(YN+1.45*np.cos(t),5.6+1.45*np.sin(t))]).buffer(.04,cap_style=2),-.45,-.2)
for t in np.linspace(0,np.pi,7)[1:-1]:trim(a,b,LineString([(YN+1.45*np.cos(t),5.6+1.45*np.sin(t)),(YN+2.35*np.cos(t),5.6+2.35*np.sin(t))]).buffer(.07,cap_style=2),-.45,-.18)
for x in(-1.35,1.35):pan(a,b,box(YN+x-.14,1.25,YN+x+.14,5.6),-.45,.05)
for zz in(4.7,5.55):pan(a,b,box(YN-2.35,zz-.09,YN+2.35,zz+.09),-.45,0)
pan(a,b,box(YN-.04,1.25,YN+.04,4.7),-.45,-.3)
for s in(-1,1):
    for zz in(1.6,2.7,3.7):pan(a,b,box(YN+s*.65-.42,zz,YN+s*.65+.42,zz+.8),-.45,-.36)
    for zz in np.arange(1.5,5.4,.65):[trim(a,b,LineString([(YN+s*1.85-e*.32,zz),(YN+s*1.85+e*.32,zz+.65)]).buffer(.035,cap_style=2),-.45,-.25) for e in(-1,1)]
for a,b in(((XW,-YN),(XN,-YN)),((XN,YN),(XW,YN))):face(a,b,1.2,6.2,[(1.75,2.6,1.3,2.5,'g'),(4.,2.6,1.8,2.5,'g',2),(6.3,2.6,1.3,2.5,'g')]);[pil(a,b,u,1.3,6.1,.6) for u in(.4,2.8,5.25,7.6)]
cornice(por,6.1,.55,.85,no=box(XW-2,-4.9,XW+1,4.9));ye,yt=YN+.65,YN-2.4
for s in(-1,1):    # кровля притвора: спереди прервана порталом
    q=[[XW-.65,s*ye,6.95],[XW-.65,s*4.9,6.95],[XN-1.2,s*4.9,9.],[XN-1.2,s*yt,9.]];of(ACCENT,quad)(*(q if s>0 else q[::-1]));q=[[XW-.65,s*ye,6.95],[XN,s*ye,6.95],[XN,s*yt,9.],[XN-1.2,s*yt,9.]];of(ACCENT,quad)(*(q if s<0 else q[::-1]))
of(ACCENT,quad)([XW+2.8,4.95,8.05],[XW+2.8,-4.95,8.05],[XN-1.2,-4.95,9.],[XN-1.2,4.95,9.]);flat(box(XN-1.2,-YN+2.4,XN,YN-2.4),9.)
for s in(-1,1):crest((XW+.6,s*(YN+.2)),(XN-.6,s*(YN+.2)),7.1);of(TERRACOTTA,ext)(box(XW-1.6,s*2.85-.5,XW,s*2.85+.5),-3,1.55);of(ACCENT,ext)(box(XW-1.75,s*2.85-.65,XW,s*2.85+.65),1.55,1.75,True);[of(METAL,beam)([XW-.3,s*2.25,1.2+h_],[XW-4.6,s*2.25,h_],.05) for h_ in(.5,.95)];[of(METAL,beam)([XW-.3-4.3*t_,s*2.25,1.2-1.2*t_-.3],[XW-.3-4.3*t_,s*2.25,2.15-1.2*t_],.06) for t_ in(0,.33,.66,1)]
beam([XW-.6,0,11.3],[XW-.6,0,13.4],.13);beam([XW-.6,-.6,12.7],[XW-.6,.6,12.7],.13)
for k in range(7):of(STONE,ext)(box(XW-1.2-k*.38,-2.35,XW,2.35),-3,1.2-k*.15)
for k in range(2):of(STONE,ext)(box(XW-4.6-k*.45,-5.-k*.5,XW-1,5.+k*.5),-3,.26-k*.13)
# --- барабаны и купола
def drum(x,y,ap,z0,zs,zc,W,r,pw):
    g=octo(x,y,ap);b_=octo(x,y,ap+.16);c=np.array(orient(g).exterior.coords);side(b_,z0-2,zs);ringz(g,zs-.12,zs+.18,.36);H=W[2]
    for a,b in seg(c):
        L=np.hypot(*(b-a));face(a,b,zs,zc+.1,[(L/2,zs+.55,W[1],H,'p',W[0])],.3);pan(a,b,box(.35,z0+.5-(zs>17)*0,L-.35,zs-.4).difference(box(.5,z0+.65,L-.5,zs-.55)),.16,.22)
        for u in(pw/2,L-pw/2):pan(a,b,box(u-pw/2,zs+.1,u+pw/2,zc),0,.2);pan(a,b,box(u-pw/2,zc-1.,u+pw/2,zc-.85),0,.28);pan(a,b,box(u-pw/2,zs+.1,u+pw/2,zs+.7),0,.28)
        if pw>.8:[pan(a,b,box(u-.09+e,zs+1.,u+.09+e,zc-1.3),.2,.3) for u in(pw/2,L-pw/2) for e in(-.28,.28)]
    h=.75 if ap<5 else 1.;cornice(g,zc,.42 if ap<5 else .55,h,.36);z=zc+h;flat(octo(x,y,ap+.3),z);c=np.array(orient(octo(x,y,ap+.2)).exterior.coords)
    for a,b in seg(c):L=np.hypot(*(b-a));koko(a,b,L/2,z,r,1. if ap<5 else 1.9,9,ap>5)
    return z
for q in('SW','SE','NW','NE'):
    x={'W':-9.95,'E':9.35}[q[1]];y=9.95*(1 if q[0]=='N' else -1);z=drum(x,y,3.5,14.,16.35,20.05,(1,1.05,2.4),1.48,.55)
    dia(x,y,[(3.45,z),(3.35,z+1.4),(2.9,z+2.8),(2.05,z+4.),(1.25,z+4.8),(.72,z+5.25)],2)
    of(TERRACOTTA,facet)(x,y,[(.95,z+5.2),(.95,z+5.45),(.62,z+5.6),(.72,z+6.6),(1.,z+6.8),(1.,z+7.05)]);[beam([x+.66*np.cos(t),y+.66*np.sin(t),z+5.6],[x+.76*np.cos(t),y+.76*np.sin(t),z+6.6],.12) for t in np.pi/8+np.arange(8)*np.pi/4]
    onion(x,y,27.8,1.17,2.9);ball(x,y,31.1,.3);cross(x,y,31.4,3.1)
z=drum(0,0,6.9,16.9,18.05,24.3,(2,2.5,3.5),2.4,1.35)
dia(0,0,[(6.8,z),(6.65,z+.9),(6.5,z+1.8),(6.15,z+2.65),(5.75,z+3.5),(5.2,z+4.35),(4.6,z+5.2),(3.3,z+6.6),(1.95,z+7.85)],3);of(TERRACOTTA,facet)(0,0,[(2.05,z+7.7),(2.05,z+8.),(1.95,z+8.05),(1.95,z+8.45),(2.15,z+8.5),(2.15,z+8.65),(1.05,z+8.65),(.95,z+9.9),(1.25,z+10.),(1.25,z+10.2)])
c=np.array(orient(octo(0,0,2.05)).exterior.coords)
for a,b in seg(c):crest(a,b,33.95,1.05)
onion(0,0,35.4,1.33,2.6);ball(0,0,38.4,.36);cross(0,0,38.7,3.2)
# --- колокольня
tw=3.6;q4=lambda r:orient(box(TW-r,-r,TW+r,r));t4=lambda r:seg(np.array(q4(r).exterior.coords));ext(q4(tw+.1),13,17.5);cornice(q4(tw),17.3,.35,.5,.4);flat(q4(tw),18.)
O_=[box(tw+u-w/2,18.,tw+u+w/2,21.9) for u,w in((0,1.75),(-2.05,.75),(2.05,.75))]
for a,b in t4(tw):
    wall(a,b,17.8,24.6,O_,.55,back=False);a_,d,n,L=frame3(a,b);wall(b-n*.55-d*.55,a-n*.55+d*.55,18.,21.95,[box(tw-.55+u-w/2,18.,tw-.55+u+w/2,21.9) for u,w in((0,1.75),(-2.05,.75),(2.05,.75))],0,back=False)
    for u in(.55,2*tw-.55,tw-1.28,tw+1.28):
        w=.95 if abs(u-tw)>2 else .72;pan(a,b,box(u-w/2,18.,u+w/2,21.8),0,.16)
        for z0,z1 in((18.2,19.2),(19.4,21.),(21.15,21.65)):pan(a,b,box(u-w/2+.12,z0,u+w/2-.12,z1).difference(box(u-w/2+.22,z0+.1,u+w/2-.22,z1-.1)),.16,.22)
    for u,w in((0,1.75),(-2.05,.75),(2.05,.75)):
        beam([*(a_+d*(tw+u-w/2)-n*.2),19.1],[*(a_+d*(tw+u+w/2)-n*.2),19.1],.14)
        for k in range(int(w/.25)):o=a_+d*(tw+u-w/2+(k+.5)*w/int(w/.25))-n*.2;beam([*o,18.],[*o,19.1],.1)
of(GRAPHITE,flat0)(q4(tw-.55),21.95,False);cornice(q4(tw),21.9,.42,.65,.36);cornice(q4(tw),24.5,.42,.75,.36);flat(q4(tw+.3),25.25)
lathe(TW,0,[(.95,19.6),(.9,19.75),(.6,20.4),(.5,21.),(.2,21.2),(0,21.25)],16)
for zz,bk in((22.55,.3),(25.25,1.1)):
    for a,b in t4(tw+.18):[koko(a,b,tw+.18+u,zz,1.15,bk,7,False,ACCENT) for u in(-2.42,0,2.42)]
zt,rt=25.25,lambda z:3.4-(z-25.25)*.232;P0=np.array(q4(rt(zt)).exterior.coords)[:-1];P1=np.array(q4(rt(35.5)).exterior.coords)[:-1];dia(0,0,[(P0+(P1-P0)*k/6,zt+(35.5-zt)*k/6) for k in range(7)],3)
for p,q in zip(P0,P1):beam([*p,zt],[*q,35.5],.3)
for a,b in t4(2.6):    # слуховые окна шатра со щипцами и гребнем
    m=2.6;w=1.25;pan(a,b,Polygon([(m-w,28.1),(m+w,28.1),(m+w,31.7),(m,33.3),(m-w,31.7)]).difference(arch(m,28.55,.85,2.75,0.)),-2.,0);pan(a,b,arch(m,28.55,.85,2.75,0.),-.4,-.3)
    pan(a,b,arch(m,28.45,1.15,3.05,0.).difference(arch(m,28.55,.85,2.75,0.)),0,.12);[pan(a,b,box(m+s*1.05-.17,28.2,m+s*1.05+.17,31.6),0,.15) for s in(-1,1)];pan(a,b,box(m-w-.1,28.,m+w+.1,28.25),0,.25)
    trim(a,b,LineString([(m-w-.35,31.65),(m-w+.05,31.65),(m,33.4),(m+w-.05,31.65),(m+w+.35,31.65)]).buffer(.14,cap_style=2,join_style=2),-1.7,.35)
    for k in range(5):zz=28.9+k*.48;[trim(a,b,LineString([(m-e*.4,zz),(m+e*.4,zz+.45)]).buffer(.03,cap_style=2),-.3,-.2) for e in(-1,1)]
    a_,d,n,L=frame3(a,b);o=a_+d*m;beam([*o,33.3],[*o,34.9],.11);beam([*(o-d*.42),34.4],[*(o+d*.42),34.4],.11);crest(o-n*.1,o-n*1.6,33.45,.7)
nk=lambda r,z0,z1:of(TERRACOTTA,ext)(q4(r),z0,z1,True);nk(1.18,35.3,35.75);nk(.95,35.7,37.4);nk(1.2,37.4,37.65);nk(1.35,37.65,37.95)
for a,b in t4(.95):trim(a,b,box(.2,36.,1.7,37.2).difference(box(.35,36.15,1.55,37.05)),0,.1);trim(a,b,box(.9,36.1,1.,37.1).union(box(.3,36.55,1.6,36.65)),0,.08)
onion(TW,0,37.9,1.72,3.1);of(GOLD,facet)(TW,0,[(.55,40.8),(.5,41.),(.52,41.7),(.7,41.85),(.7,42.)]);onion(TW,0,41.95,.9,1.75);ball(TW,0,44.,.38);cross(TW,0,44.3,3.1)
for x,y in((-15.6,0),(XN+2.2,-4.6),(XN+2.2,4.6)):lathe(x,y,[(.35,14.5),(.35,15.8),(.6,16.),(.45,16.6),(.5,17.),(.1,17.6),(0,17.9)],10)    # декоративные вазы на кровле
c0,s0=np.array([21.2,1.9])/np.hypot(21.2,1.9);A=np.concatenate(OUT).reshape(-1,6);rot=lambda V,x,y:np.c_[V[:,0]*c0-V[:,1]*s0+x,V[:,0]*s0+V[:,1]*c0+y,V[:,2]];A[:,2]+=.45;OUT[:]=[np.hstack([rot(A[:,:3],4968.6,6353.3),rot(A[:,3:],0,0)]).reshape(-1,3,6)]
done('w50648292','Вознесенский собор',4960,6352)
write();far_copies()
