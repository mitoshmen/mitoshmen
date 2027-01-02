"""Второе кольцо района Esentai: КазНУ (ректорат, факультеты, Дворец студентов, арка), трамплины «Сункар», университет и мечеть Нур-Мубарак.
Контуры — OSM, проверены по снимку Esri; этажность, ритм окон и форма крыш — по фотографиям. Высоты трамплинов восстановлены по рельефу и наклону разгона."""
import zonekit;zonekit.footprints('esentai')
from zonekit import *
# ==================== КазНУ: ректорат
C=(2411,2626)
tw=box(2403.8,2608,2419.6,2645.1);H=59.5
ext(tw.buffer(-.5,join_style=2),0,H-1)
for (x,s) in((2419.6,1),(2403.8,-1)):
    A=lambda y0,y1:((x,y0),(x,y1)) if s>0 else((x,y1),(x,y0))
    for y0,y1 in((2608,2614.2),(2638.4,2645.1)):   # глухие пилоны: узкая стеклянная щель и накладной орнамент
        a,b=A(y0,y1);L=y1-y0;wall(a,b,-2,H,[box(L*.5-.45,7,L*.5+.45,H-8)],.8)
        f=Face(a,b,-2,H)
        for k in range(15):
            z=8+k*3.1;
            for u in(.13,.75):f.box(u,u+.12,z,z+2.2,0,.22);f.box(u-.04,u+.16,z+.95,z+1.25,0,.32)
    X=x+s*2.4;a,b=((X,2614.2),(X,2638.4)) if s>0 else((X,2638.4),(X,2614.2));f=Face(a,b,8,56.5);B,R=8,13;zh=(52.6-8.6)/R
    f.pane(-1.5);f.box(0,1,52.6,56.5,-1.5,0);f.box(0,1,53.3,55.8,0,.18);f.box(0,1,7.4,8.6,-2.2,.15)
    for k in range(B+1):u=k/B;w=.3/f.L;u=min(max(u,w),1-w);f.box(u-w,u+w,8.6,52.6,-1.5,.25)
    for r in range(R):
        z=8.6+r*zh;f.box(0,1,z,z+.45,-1.5,.1)
        for k in range(B):   # объёмная солнцезащита: козырёк и две скошенные щеки в каждой лоджии
            u0,u1=k/B+.022,(k+1)/B-.022;t=(u1-u0)*.26;z0,z1=z+.45,z+zh
            P=lambda u,h,o:f.at(u,h,o)
            quad(P(u0,z0,.1),P(u0+t,z0+.7,-.9),P(u0+t,z1-.5,-.9),P(u0,z1,.1));quad(P(u1-t,z0+.7,-.9),P(u1,z0,.1),P(u1,z1,.1),P(u1-t,z1-.5,-.9));quad(P(u0+t,z1-.5,-.9),P(u1-t,z1-.5,-.9),P(u1,z1,.1),P(u0,z1,.1));quad(P(u0,z0,.1),P(u1,z0,.1),P(u1-t,z0+.7,-.9),P(u0+t,z0+.7,-.9))
    p=box(min(x,X),2614.2,max(x,X),2638.4);flat(p,56.5);flat(p,7.4,False)
    for y in(2614.2,2638.4):
        e=((x,y),(X,y)) if (y<2620)==(s>0) else((X,y),(x,y));Face(*e,7.4,56.5).pane(m=AUTO)
    for k in range(7):ext(rect(X-s*.6,2615+k*3.75,.7,.9),-1,7.4)
for a,b in(((2403.8,2608),(2419.6,2608)),((2419.6,2645.1),(2403.8,2645.1))):
    wall(a,b,-2,H,[box(6.7,8,9.1,H-6)],.9);f=Face(a,b,8,H-6)
    for z in np.arange(10,H-7,3.4):f.box(.424,.576,z,z+.5,-.9,.05)
roof(tw,H,1.2);ext(box(2407,2618,2416.5,2634),H,H+4.2);ext(box(2409,2611,2415,2615),H,H+2.6);beam([2411,2626,H+4],[2411,2626,H+14],.25)
f=Face((2422.0,2618),(2422.0,2634.5),53.4,55.7)   # буквы надписи на аттике
for k in range(13):
    if k not in(3,8):f.box(k/13+.012,(k+1)/13-.012,53.6,55.5,.18,.42)
ext(box(2422,2616,2434,2636.5),5.2,6.1,True);ext(box(2421.6,2615.6,2434.4,2636.9),6.1,6.5,True)   # козырёк входа, колонны, ступени
for y in np.linspace(2617,2635.5,6):lathe(2432.8,y,[(.42,-1),(.42,5.2)],14)
for k in range(5):ext(box(2422,2613-k*.4,2435+k*.45,2639.5+k*.4),-1.5,.85-k*.17)
ext(Point(2478,2625).buffer(7.6,24).difference(Point(2478,2625).buffer(6.9,24)),-2,.35);lathe(2478,2625,[(1.6,-1.5),(1.2,.1),(2.1,.7),(2.1,.8),(.3,.8),(.25,1.9),(0,2)],20)   # фонтан на площади
for i,h in(('p359',9),('p360',9),('p361',7),('p362',7)):p=fp(i);ribbon(p,h,2,2.6,win=.6)
p=fp('p363');ribbon(p,6.6,2,2.4,win=.62);lathe(2373.6,2626.4,[(6.1,6.6),(6.1,7.6)],24);lathe(2373.6,2626.4,[(5.8*math.cos(t),7.6+4*math.sin(t)) for t in np.linspace(0,np.pi/2,9)],24)
for k in range(12):
    t=k*np.pi/6;q=[[2373.6+5.9*math.cos(e)*math.cos(t),2626.4+5.9*math.cos(e)*math.sin(t),7.65+4.05*math.sin(e)] for e in np.linspace(0,1.5,7)]
    for a,b in zip(q[:-1],q[1:]):beam(a,b,.14)
for n,i in enumerate(('p356','p358')):   # крылья: торцы глухие, внизу колоннада
    p=fp(i);ribbon(p,16.2,5,3.05,blank=0);boxes(p,16.2,n,5);y=(2568.7,2587.8) if i=='p356' else(2664.9,2684.2)
    ext(box(2448.5,y[0]-.2,2449.2,y[1]+.2),-1.5,17.1)
    for k in range(3):q=y[0]+(y[1]-y[0])*(.25+.25*k);ext(box(2449.2,q-.5,2449.5,q+.5),3.6,16.4)
p=fp('p357');ribbon(p,16.2,5,3.05);boxes(p,16.2,9,6)
for k in range(347,356):p=fp(f'p{k}');side(p,-2,19.2);roof(p,19.2,.6)
done('r19877822','КазНУ имени аль-Фараби',*C)
# ==================== факультеты: длинные пластины с ленточными окнами, лестничные торцы и крыльцо
for i,name,h,n in(('w193066525','КазНУ, физтех',23.7,6),('w193066534','КазНУ, мехмат',21.1,6),('w425923586','КазНУ, химфак',24.2,6)):
    p=fp(i);b=p.bounds;c=((b[0]+b[2])/2,(b[1]+b[3])/2);ribbon(p,h,n,3.,blank=9);boxes(p,h,int(h*10),8)
    m=[(a,q) for a,q in edges(p) if math.dist(a,q)>.6*max(math.dist(*e) for e in edges(p))]
    for a,q in m:   # глухие лестничные клетки делят фасад на секции
        f=Face(a,q,-1,h+.9)
        for u in(.2,.5,.8):f.box(u-3/f.L,u+3/f.L,-1,h+2.2,-.4,.7);f.box(u-.5/f.L,u+.5/f.L,4,h-1,.7,.95)
    a,q=min(m,key=lambda e:e[0][1]);f=Face(a,q,0,h);f.box(.5-8/f.L,.5+8/f.L,3.7,4.3,0,6)
    for u in(-7,-2.4,2.4,7):e=f.at(.5+u/f.L,0,5.4);lathe(e[0],e[1],[(.3,-1),(.3,3.7)],10)
    done(i,name,*c)
# ==================== Дворец студентов
O=fp('w51348149');C=(2586.3,2629.3);S=lambda d:O.buffer(d,join_style=2)
for k in range(4):ext(S(5-k*.6),-3,.25+k*.25)
side(S(-3.6),0,5);flat(S(-.2),4.6,False);side(S(-2.2),10,12.2)
for a,b in loop(ccw(S(-3.6).exterior.coords[:-1])):f=Face(a,b,1,4.6);f.mull(1.7,.12,0,.2);f.box(0,1,3.4,3.55,0,.15)
for a,b in loop(ccw(S(-.9).exterior.coords[:-1])):
    L=math.dist(a,b);m=round(L/4.4)
    for k in range(m+1):q=np.array(a)+(np.array(b)-np.array(a))*k/m;ext(rect(*q,.8,.8,np.degrees(np.arctan2(b[1]-a[1],b[0]-a[0]))),0,4.6)
side(S(-1.),4.6,10.2);flat(S(-.2).difference(S(-2.4)),10.2)
for a,b in loop(ccw(S(-.2).exterior.coords[:-1])):   # средний ярус: сквозная решётка из восьмиугольных ячеек
    f=Face(a,b,4.6,10.2);m=max(2,round(f.L/2.1));f.box(0,1,4.6,5.15,-.8,.15);f.box(0,1,9.65,10.2,-.8,.15);st=f.L/m
    ho=[]
    for k in range(m):
        for r in range(2):u=(k+.5)*st;z=6.27+r*2.25;w,h,t=st*.4,.95,.36;ho.append(Polygon([(u-w,z-h+t),(u-w+t,z-h),(u+w-t,z-h),(u+w,z-h+t),(u+w,z+h-t),(u+w-t,z+h),(u-w+t,z+h),(u-w,z+h-t)]))
    wall(a,b,5.1,9.7,ho,.7)
for a,b in loop(ccw(S(-2.2).exterior.coords[:-1])):Face(a,b,10.2,12.2).mull(1.8,.14,0,.25)
r0=[q for q in ccw(S(.3).exterior.coords[:-1])];r1=[q for q in ccw(S(2.2).exterior.coords[:-1])]   # наклонный аттик нависает
loft(r0,r1,12.1,15.6);flat(S(.3).difference(S(-2.3)),12.1,False);roof(S(2.2),15.6,.7,.7)
for a,b,c,d in zip(r0,r0[1:]+r0[:1],r1,r1[1:]+r1[:1]):
    f=Face(a,b,12.1,15.6,None,c,d);m=max(2,round(f.L/1.7));f.box(0,1,12.35,12.6,0,.14);f.box(0,1,15.1,15.35,0,.14)
    for k in range(m):u=(k+.5)/m;w=.33/m;quads((f.at(u-w,13.85,.05),f.at(u,12.8,.14),f.at(u+w,13.85,.05),f.at(u,14.9,.14)))
ext(S(-14),15.6,18.4);roof(S(-14),18.4,.4);ext(S(-19),18.4,19.6)
for x,y in((2557,2658.8),(2615,2658.8),(2615,2600),(2557,2600)):p=rect(x,y,7,5.4,45 if (x<2586)!=(y>2629) else -45);ext(p,-2,17.6);roof(p,17.6,.5)
f=Face((2551,2647),(2551,2612),0,5);f.box(.28,.72,4.4,5.2,0,7.5)
for u in(.3,.43,.57,.7):e=f.at(u,0,6.8);ext(rect(e[0],e[1],.8,.8),-2,4.4)
done('w51348149','Дворец студентов имени Жолдасбекова',*C)
# ==================== Арка КазНУ: дуга, большой пролёт в середине, по бокам аркады
C=(2476,2760.5);yc=lambda x:2762.6-((x-2476)/18.7)**2*4.6
def tier(x0,x1,n,z1,ho,hw,w=1.5):   # кусок дуги: передняя и задняя стены с арками
    X=np.linspace(x0,x1,n+1)
    for a,b in zip(X[:-1],X[1:]):
        p,q=np.array([a,yc(a)]),np.array([b,yc(b)]);L=np.hypot(*(q-p));d=(q-p)/L;m=np.array([-d[1],d[0]])*w/2;h=[arch(L/2,0,L*hw,ho,0.)]
        wall(p-m,q-m,-2,z1,h,w/2,False);wall(q+m,p+m,-2,z1,h,w/2,False);flat(orient(Polygon([p-m,q-m,q+m,p+m])),z1)
    return X
for s in(-1,1):
    X=tier(*sorted((2476+s*5.2,2476+s*18.7)),5,6.1,4.9,.68)
    for z0,z1,o in((6.1,6.5,1.),(6.5,6.9,1.25),(6.9,7.15,1.05)):
        L=LineString([(x,yc(x)) for x in np.linspace(X[0],X[-1],12)]);ext(L.buffer(o,cap_style=2),z0,z1,True)
    for x in X:
        for k in(-1,1):lathe(x,yc(x)+k*.95,[(.42,-1),(.42,.3),(.3,.35),(.27,5.4),(.42,5.7),(.42,6.1)],12)
wall((2470.6,2761.5),(2481.4,2761.5),-2,10.4,[arch(5.4,0,6.6,8.4,0.)],2.1,False);wall((2481.4,2763.6),(2470.6,2763.6),-2,10.4,[arch(5.4,0,6.6,8.4,0.)],0.05,False)
for x,a in((2470.6,1),(2481.4,0)):e=((x,2763.6),(x,2761.5));Face(*(e if a else e[::-1]),-2,10.4).pane(m=AUTO)
ext(box(2470.1,2761,2481.9,2764.1),9.6,10.4,True)
pd=[(-6.3,10.4),(6.3,10.4)]+[(6.3*math.cos(t),10.4+2.5*math.sin(t)) for t in np.linspace(.12,np.pi-.12,13)]
for y,s in((2760.9,1),(2764.2,-1)):   # полукруглый фронтон
    t=cut(Polygon([(x,z) for x,z in pd]));T(np.dstack([2476+(t[...,0] if s>0 else t[:,::-1,0]),np.full(t.shape[:2],y),t[...,1] if s>0 else t[:,::-1,1]]))
for a,b in zip(pd[1:],pd[2:]+pd[:1]):quad([2476+a[0],2760.9,a[1]],[2476+a[0],2764.2,a[1]],[2476+b[0],2764.2,b[1]],[2476+b[0],2760.9,b[1]])
for x in(-4.6,4.6):
    for y in(2760.7,2764.4):lathe(2476+x,y,[(.7,-1),(.7,.5),(.5,.6),(.44,8.6),(.68,9.1),(.68,9.6)],16)
done('kaznu-arch','Арка КазНУ',*C)
# ==================== «Сункар»: стадион
C=(3425,1290);zc=gz(*C);G=lambda x,y:gz(x,y)-zc
R=FP['w377985892'][0][:-1]
near=lambda q:min(range(len(R)),key=lambda k:math.dist(R[k],q))
inn=[(3374.2,1258.6),(3406.2,1308.7),(3412.7,1313.9),(3422,1317.2),(3433.2,1317.7),(3444.5,1314.9),(3453,1308.7),(3458.7,1301.9),(3462.7,1291.7),(3463.4,1278),(3461.2,1262),(3454.1,1243.7)]
ous=[(3352,1274),(3388.3,1319.5),(3397,1328.6),(3409.7,1337.1),(3423.4,1340.5),(3438.2,1340.1),(3451.5,1336.4),(3464.2,1329.1),(3474.5,1321.6),(3483.2,1308.7),(3488.5,1292.2),(3489,1276.8),(3487.2,1264.3),(3484,1252.7),(3476.7,1239.1)]
M=72;IN,OT=[np.array([LineString(l).interpolate(k/M,normalized=True).coords[0] for k in range(M+1)]) for l in(inn,ous)];W=lambda t:IN+(OT-IN)*t
def band(t0,t1,z0,z1,cap0=True):   # кольцевой уступ между долями ширины t0 и t1
    a,b=W(t0),W(t1)
    for k in range(M):
        quad([*a[k],z0],[*a[k+1],z0],[*a[k+1],z1],[*a[k],z1]);quad([*a[k],z1],[*a[k+1],z1],[*b[k+1],z1],[*b[k],z1])
    for k in(0,M):
        e=[[*a[k],z0],[*b[k],z0],[*b[k],z1],[*a[k],z1]];quad(*(e[::-1] if k==0 else e));quad(*(e if k==0 else e[::-1]))
base=-3.;n=15
for r in range(n):t=.06+r*.78/n;band(t,t+.78/n,base,1.6+r*.56)
band(0,.06,base,1.1);top=1.6+(n-1)*.56
o,o2=W(1.),W(.84)
for k in range(M):quad([*o[k+1],-4],[*o[k],-4],[*o[k],12.4],[*o[k+1],12.4])
band(.84,1.,base,top+.2)
for k in range(0,M+1,3):   # проходы между секторами и стойки крыши
    p,q=W(.07)[k],W(.83)[k];beam([*p,1.75],[*q,top+.35],1.1,.12);beam([*W(.83)[k],top],[*W(.72)[k],12.6],.28);beam([*o[k],12.2],[*W(.6)[k],13.5],.3,.45)
    d=(o[k]-o2[k])/np.linalg.norm(o[k]-o2[k]);ext(rect(*(o[k]+d*.35),.9,.7,np.degrees(np.arctan2(d[1],d[0]))),-4,12.4)
u,v=W(1.05),W(.56)
for k in range(M):   # белый козырёк, поднят к полю
    a,b,c,d=[*u[k],12.4],[*u[k+1],12.4],[*v[k+1],13.9],[*v[k],13.9];quad(d,c,b,a);lo=lambda p:[p[0],p[1],p[2]-.4];quad(lo(a),lo(b),lo(c),lo(d));quad(a,b,lo(b),lo(a));quad(c,d,lo(d),lo(c))
for k in(8,17,28,39,50,61,69):p=W(.5)[k];ext(rect(*p,4,3),1.6,8.2)   # кабины комментаторов
nb=orient(Polygon([(3390,1323.8),(3370.6,1347.4),(3364.2,1329.1),(3362.2,1305.2),(3367.4,1302.5),(3387,1318.6)]));ribbon(nb,15,4,3.,low=-5);boxes(nb,15,3,4)
done('w377985892','Стадион «Сункар»',*C)
# ==================== «Сункар»: большие трамплины К-125 и К-95
C=(3365,1040);zc=gz(*C);G=lambda x,y:gz(x,y)-zc
def inrun(top,edge,lift,steep,w,h,ang=35.,table=6.5,curve=34.,lattice=True,cab=True):
    """разгон: стол 11°, переходная кривая, прямой участок ang°; коробчатая балка с фермой, ниже неё опоры"""
    top,edge=np.array(top,float),np.array(edge,float);L=np.hypot(*(top-edge));d=(top-edge)/L;n=np.array([-d[1],d[0]]);z0=G(*edge)+lift;t0,t1=math.tan(math.radians(steep)),math.tan(math.radians(ang))
    S=np.linspace(0,L,33);sl=np.where(S<table,t0,np.where(S>table+curve,t1,t0+(t1-t0)*(S-table)/curve));Zt=z0+np.r_[0,np.cumsum((sl[1:]+sl[:-1])/2*np.diff(S))]
    p=lambda k,s,dz:[*(edge+d*S[k]+n*s),Zt[k]+dz]
    for k in range(32):
        a,b=-w/2,w/2
        quad(p(k,b,0),p(k+1,b,0),p(k+1,a,0),p(k,a,0));quad(p(k,a,0),p(k+1,a,0),p(k+1,b,0),p(k,b,0))
        for s,o in((a,-1),(b,1)):
            e=[p(k,s,-h),p(k+1,s,-h),p(k+1,s,1.3),p(k,s,1.3)];quad(*e);quad(*e[::-1])
            if lattice:beam(p(k,s+o*.18,-h),p(k+1,s+o*.18,1.1),.16);beam(p(k,s+o*.18,1.2),p(k,s+o*.18,-h),.16)
            beam(p(k,s,1.3),p(k+1,s,1.3),.3);beam(p(k,s,-h),p(k+1,s,-h),.34)
        quad(p(k,a,-h),p(k+1,a,-h),p(k+1,b,-h),p(k,b,-h));quad(p(k,b,-h),p(k+1,b,-h),p(k+1,a,-h),p(k,a,-h))
        for s in(-.45,.45):beam(p(k,s,.08),p(k+1,s,.08),.14,.1)       # лыжня
        beam(p(k,w/2-.8,.1),p(k,w/2-.1,.1),.22,.16)                     # ступени сбоку
    q=[p(0,-w/2,-h),p(0,w/2,-h),p(0,w/2,.0),p(0,-w/2,.0)];quad(*q);quad(*q[::-1]);q=[p(32,-w/2,-h),p(32,w/2,-h),p(32,w/2,1.3),p(32,-w/2,1.3)];quad(*q);quad(*q[::-1])
    for k in range(3,32,4):   # решётчатые опоры до земли
        g=edge+d*S[k];zg=G(*g);zt=Zt[k]-h
        if zt-zg<1:continue
        for s in(-1,1):beam([*(g+n*s*w*.42),zg-1],[*(g+n*s*w*.3),zt],.45)
        m=max(1,round((zt-zg)/5))
        for j in range(m):a,b=zg+(zt-zg)*j/m,zg+(zt-zg)*(j+1)/m;beam([*(g-n*w*.38),a],[*(g+n*w*.38),b],.2);beam([*(g+n*w*.38),a],[*(g-n*w*.38),b],.2)
    if cab:   # башня с лифтом и площадка старта
        g=top+d*3.4;zg=G(*g);zt=Zt[-1]+3.6;an=math.degrees(math.atan2(d[1],d[0]));r=rect(*g,6,5.4,an);ext(r,zg-2,zt)
        for a,b in loop(ccw(r.exterior.coords[:-1])):f=Face(a,b,zg,zt);f.mull(1.35,.1,0,.16);f.rows(np.arange(zg+3.2,zt-1,3.2),.22)
        e=rect(*(g-d*1.5),10.5,8.4,an);ext(e,zt-3.9,zt-3.5,True);ext(e,zt,zt+.45,True);rail([tuple(c) for c in np.array(e.exterior.coords)[:-1]],zt+.45,1.2,1.6,True);rail([tuple(c) for c in np.array(e.exterior.coords)[:-1]],zt-3.5,1.1,1.6,True)
        for c in np.array(e.exterior.coords)[:-1]:beam([*c,zt-3.5],[*c,zt],.2)
    return edge,d,n,z0
def lane(a,b,wa,wb,end=0):   # борта зоны приземления по рельефу
    a,b=np.array(a,float),np.array(b,float);L=np.hypot(*(b-a));d=(b-a)/L;n=np.array([-d[1],d[0]]);m=int(L/5)
    for s in(-1,1):
        q=[a+d*L*k/m+n*s*(wa+(wb-wa)*k/m)/2 for k in range(m+1)]
        for u,v in zip(q[:-1],q[1:]):
            e=[[*u,G(*u)-.6],[*v,G(*v)-.6],[*v,G(*v)+1.3],[*u,G(*u)+1.3]];quad(*e);quad(*e[::-1]);beam(e[3],e[2],.22)
    return d
E1=(3378,1040);inrun((3353.5,921),E1,3.2,11,3.6,3.4);lane((3380,1050),(3425,1212),11,21)
E2=(3359,1075);inrun((3334,967),E2,2.8,10.5,3.4,3.,ang=34);lane((3361,1085),(3393,1212),9.5,18)
def mast(x,y,h=34):   # осветительная мачта
    z=G(x,y);lathe(x,y,[(.75,z-1),(.28,z+h)],10);ext(rect(x,y,6,.35,-15),z+h-1,z+h+3.2,True)
    for k in range(4):
        for r in range(3):ext(rect(x-2.1+k*1.4,y+.2-(k-1.5)*.37,1,.7,-15),z+h-.7+r*1.25,z+h+.2+r*1.25,True)
for x,y in((3398,1341),(3352,1247),(3348,1196),(3339,1140),(3335,1067)):mast(x,y)
p=fp('w400394377');a,b=np.array([3346.4,1153.3]),np.array([3332.8,1092.2]);d=(b-a)/np.hypot(*(b-a));n=np.array([-d[1],d[0]])*3.2   # судейская башня: лестница домиков по склону
for k in range(9):
    q0,q1=a+(b-a)*k/9,a+(b-a)*(k+1)/9;z=G(*((q0+q1)/2));r=orient(Polygon([q0-n,q1-n,q1+n,q0+n]));ext(r,z-3,z+4.6);ext(r.buffer(.35,join_style=2),z+4.6,z+5)
    for u,v in loop(ccw(r.exterior.coords[:-1])):
        if math.dist(u,v)>6.5:f=Face(u,v,z,z+4.6);f.box(0,1,z+1.5,z+1.7,0,.25);f.box(0,1,z+3.6,z+3.8,0,.25);f.mull(1.7,.12,0,.2)
done('w377985894','Трамплины «Сункар»',*C,also=['w377985893','w400394377'])
# ---- учебные трамплины К-60, К-40, К-20
C=(3280,1190);zc=gz(*C)
for t,e,w,l in(((3279.3,1118.5),(3291,1189),2.6,2.2),((3273.4,1181),(3280.4,1235),2.4,1.8),((3263.4,1230),(3271.4,1264.8),2.,1.4)):inrun(t,e,l,10,w,1.5,ang=31,table=4,curve=14,lattice=False,cab=False)
lane((3292,1194),(3301,1300),6.5,11);lane((3281.5,1240),(3289,1300),5.5,8)
done('w436603616','Учебные трамплины «Сункар»',*C,also=['w436603617','w436603618'])
# ==================== Нур-Мубарак: университет
P_=FP['r6884394'][0];p=fp('r6884394');C=(2095,1190);H=17.7
rear=orient(p.intersection(Polygon([(2060,1188.5),(2130,1188.5),(2130,1230),(2060,1230)])));front=orient(p.difference(rear.buffer(.01)));ribbon(rear,14.5,4,3.1);boxes(rear,14.5,4,3)
glazing(front.buffer(-3,join_style=2),0,H);roof(front,H,1.1,.5)
for a,b in edges(front):
    L=math.dist(a,b);f=Face(a,b,-2,H)
    if L<2.5 or(a[1]>1188 and b[1]>1188):f.pane(m=AUTO);continue
    m=max(1,round(L/3.));st=L/m;mid=L<9 and max(a[1],b[1])<1172 and abs((a[0]+b[0])/2-2095)<9
    if mid:   # вогнутая середина: высокие арки входа и лента стекла сверху
        m=max(1,round(L/2.7));st=L/m
        wall(a,b,-2,H,[arch((k+.5)*st,.6,st*.72,8.6,.2) for k in range(m)]+[box(.3,10.6,L-.3,15.4)],2.4);f=Face(a,b,10.6,15.4);f.mull(1.1,.1,-1.,-.1);f.box(0,1,12.9,13.1,-1.,-.1)
    else:wall(a,b,-2,H,[arch((k+.5)*st,1,st*.62,7.4,.25) for k in range(m)]+[box((k+.5)*st-st*.28,z,(k+.5)*st+st*.28,z+2.2) for k in range(m) for z in(9.6,13.3)],.55)
    f=Face(a,b,-2,H+1.1);f.box(0,1,8.7,9.05,0,.25);f.box(0,1,H-.7,H+.1,0,.4)
d0=(2095,1181.5);lathe(*d0,[(7.9,H-.5),(7.9,H+1.8),(7.5,H+1.8),(7.5,H+2.2)],40,False);D=[(7.2*math.cos(t),H+2.2+7.6*math.sin(t)) for t in np.linspace(0,np.pi/2,12)];lathe(*d0,D,40)
for k in range(20):   # рёбра стеклянного купола
    t=k*np.pi/10
    for (r0,z0),(r1,z1) in zip(D[:-2],D[1:-1]):beam([d0[0]+(r0+.06)*math.cos(t),d0[1]+(r0+.06)*math.sin(t),z0],[d0[0]+(r1+.06)*math.cos(t),d0[1]+(r1+.06)*math.sin(t),z1],.16)
for i in(2,4,6,8):lathe(*d0,[(D[i][0]+.02,D[i][1]-.1),(D[i][0]+.16,D[i][1]-.1),(D[i][0]+.12,D[i][1]+.1)],40,False)
finial(*d0,D[-1][1]-.2,1.1)
K=(2092.5,1147)   # круглая колоннада и фонтан
for a0,a1 in((-62,52),(128,242)):
    t=np.radians(np.linspace(a0,a1,30));ring=orient(Polygon([(K[0]+22.6*math.cos(q),K[1]+22.6*math.sin(q)) for q in t]+[(K[0]+18.9*math.cos(q),K[1]+18.9*math.sin(q)) for q in t[::-1]]));ext(ring,4.3,5.1,True);ext(ring.buffer(.3,join_style=2),5.1,5.45,True);ext(ring.buffer(.4),-1.5,.35)
    for q in np.radians(np.linspace(a0+2,a1-2,17)):
        for r in(19.5,22):lathe(K[0]+r*math.cos(q),K[1]+r*math.sin(q),[(.42,.3),(.42,.7),(.28,.8),(.25,3.9),(.42,4.3)],10)
oc=lambda r:orient(Polygon([(K[0]+r*math.cos(k*np.pi/4+.39),K[1]+r*math.sin(k*np.pi/4+.39)) for k in range(8)]));ext(oc(5.2).difference(oc(4.6)),-1,.9);flat(oc(4.7),.55);lathe(*K,[(.7,.5),(.35,1.6),(1.7,2.2),(1.8,2.4),(.25,2.4),(.2,3.4),(0,3.5)],16)
done('r6884394','Университет Нур-Мубарак',*C)
# ---- мечеть при университете
p=fp('r6884398');C=(2023,1160);H=8.9;
ang=math.degrees(math.atan2(1145.7-1141.4,2036.2-2026.3))
glazing(p.buffer(-1.2,join_style=2),0,H)
for a,b in edges(p):
    L=math.dist(a,b);m=max(1,round(L/3.4));st=L/m;wall(a,b,-2,H,[arch((k+.5)*st,1.1,st*.42,5.6,.35) for k in range(m)] if L>3 else [],.4);f=Face(a,b,-2,H);f.box(0,1,H-.7,H,0,.45);f.box(0,1,7.1,7.3,0,.15)
flat(p,H);D0=(2024,1160.5)
def hip(cx,cy,w,l,z,h):   # вальмовая крыша крыльев
    q=np.array(rect(cx,cy,w,l,ang).exterior.coords)[:4];q=np.array(ccw(q));e=[(q[k]+q[(k+1)%4])/2 for k in range(4)];s=0 if math.dist(q[0],q[1])<math.dist(q[1],q[2]) else 1
    c=q.mean(0);r0,r1=c+(e[s]-c)*.45,c+(e[(s+2)%4]-c)*.45;v=[q[(k+s)%4] for k in range(4)];Q=lambda a,zz:[*a,zz]
    T([[Q(v[0],z),Q(v[1],z),Q(r0,z+h)],[Q(v[2],z),Q(v[3],z),Q(r1,z+h)]]);quad(Q(v[1],z),Q(v[2],z),Q(r1,z+h),Q(r0,z+h));quad(Q(v[3],z),Q(v[0],z),Q(r0,z+h),Q(r1,z+h))
hip(2015.4,1158.4,9.6,28.,H,2.6);hip(2031,1164,17.5,11.5,H,2.4);hip(2029,1147.5,10,7.6,H,2.)
r8=lambda r:orient(Polygon([(D0[0]+r*math.cos(k*np.pi/4+math.radians(ang)+.39),D0[1]+r*math.sin(k*np.pi/4+math.radians(ang)+.39)) for k in range(8)]));ext(r8(6.6),H-1,H+1.6);z=H+1.6
for a,b in loop(ccw(r8(5.9).exterior.coords[:-1])):L=math.dist(a,b);wall(a,b,z,z+3,[arch(L/2+o,z+.4,.9,2.1,.4) for o in(-1.3,0,1.3)],.4);Face(a,b,z,z+3).box(0,1,z+2.6,z+3,0,.35)
flat(r8(5.9),z+3);lathe(*D0,dome(5.4,6.4,z+3),32);finial(*D0,z+9.2,1.)
q=(2041.5,1161.5)   # минарет в три яруса
ext(rect(*q,3.4,3.4,ang),-2,9.5);ext(rect(*q,3.9,3.9,ang),9.5,10)
lathe(*q,[(1.35,10),(1.25,16.6),(2.1,17.4),(2.1,18.3),(1.9,18.3),(1.9,17.5),(1.05,17.5),(1.,21.2),(1.6,21.7),(1.6,22.2),(.95,22.2),(.95,22.4)],20,False);lathe(*q,dome(1.2,2.6,22.4),20);finial(*q,24.9,.7)
for t in np.linspace(0,2*np.pi,9)[:-1]:lathe(q[0]+1.6*math.cos(t),q[1]+1.6*math.sin(t),[(.09,18.3),(.09,19.3)],6)
done('r6884398','Мечеть Нур-Мубарак',*C)
