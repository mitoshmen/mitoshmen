"""Буквы вывесок для моделей: контуры шрифта → плоские буквы на грани здания. Шрифт берётся из системы, в проект не копируется."""
import boot
import numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
from shapely.geometry import Polygon
from meshkit import T,quad,pp,cut,made,SIGN_W
A='/usr/share/fonts/truetype/liberation/Liberation';FONTS=dict(sans=(A+'Sans-Regular.ttf',0),bold=(A+'Sans-Bold.ttf',0),serif=(A+'Serif-Regular.ttf',0),times=(A+'Serif-Regular.ttf',0),futura=(A+'Sans-Bold.ttf',0),round=(A+'Sans-Bold.ttf',0))
def letters(text,font='sans',px=120,tol=.9):
    """многоугольники букв; высота прописной — 1, начало — левый нижний угол"""
    path,i=FONTS[font];f=ImageFont.truetype(path,px,index=i);x0,y0,x1,y1=f.getbbox(text);H=-f.getbbox('H',anchor='ls')[1]
    im=Image.new('L',(x1+20,px*2),0);ImageDraw.Draw(im).text((10,px*1.5),text,font=f,fill=255,anchor='ls');a=(np.array(im)>127).astype('u1')
    C,h=cv2.findContours(a,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE);R=[cv2.approxPolyDP(c,tol,True)[:,0].astype(float) for c in C];n=lambda r:np.c_[(r[:,0]-10)/H,(px*1.5-r[:,1])/H];O=[]
    for k,r in enumerate(R):
        if h[0][k][3]>=0 or len(r)<3:continue
        holes=[];j=h[0][k][2]
        while j>=0:
            if len(R[j])>2:holes.append(n(R[j]))
            j=h[0][j][0]
        O+=pp(Polygon(n(r),holes).buffer(0))
    return O
def sign(at,text,u,z,h,font='sans',mat=SIGN_W,depth=.12,off=.15,center=False,stretch=1.):
    """at(u, z, вынос) → точка; u — метры вправо, если смотреть на фасад, z — низ букв, h — высота прописной. Возвращает длину надписи"""
    G=letters(text,font);w=max(g.bounds[2] for g in G)*h*stretch;u-=w/2 if center else 0;m=lambda q,o:np.array([at(u+a*h*stretch,z+b*h,o) for a,b in q.reshape(-1,2)]).reshape(*q.shape[:-1],3)
    with made(mat):
        for g in G:
            T(m(cut(g),off+depth))
            from shapely.geometry.polygon import orient
            g=orient(g)
            for r in[g.exterior,*g.interiors]:
                c=np.array(r.coords);a,b=m(c,off),m(c,off+depth)
                for i in range(len(c)-1):quad(a[i],a[i+1],b[i+1],b[i])
    return w
def on(a,b):
    """вертикальная стена a→b (наружу — справа): at(u, z, вынос)"""
    a,b=np.array(a[:2],float),np.array(b[:2],float);d=(b-a)/np.hypot(*(b-a));n=np.array([d[1],-d[0]]);return lambda u,z,o:[*(a+d*u+n*o),z]
