import json,math,os,pickle
CELL,GX,GY=352,1506,476
LON0,LAT0=76.892,43.2016;KX,KY=111320*math.cos(math.radians(LAT0)),111100
xy=lambda lon,lat:((lon-LON0)*KX,(lat-LAT0)*KY)
bounds=lambda r:(GX+r[0]*CELL,GY+r[1]*CELL,GX+(r[0]+r[2])*CELL,GY+(r[1]+r[3])*CELL)
SHEETS=json.load(open('/home/user/tokkozhin/almaty-3d/districts/sheets.json'))
class Zone:
    def __init__(s,id):s.id=id;s.meta=SHEETS[id];s.rect=s.meta['rect'];s.box=s.x0,s.y0,s.x1,s.y1=bounds(s.rect);s.center=(s.x0+s.x1)/2,(s.y0+s.y1)/2
def buildings(box,margin=0):
    x0,y0,x1,y1=box
    for x,y,i,C,p in pickle.load(open(os.environ['A3D_B'],'rb')):
        if x0-margin<x<x1+margin and y0-margin<y<y1+margin:yield i,C,dict(p)
