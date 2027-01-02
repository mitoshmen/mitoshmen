# дома нужных мест одним файлом: первая точка, id, кольца в метрах, высота
import json,pickle,sys,math
K=111320*math.cos(math.radians(43.2016))
o=[]
for l in open(sys.argv[1]):
    r=json.loads(l);g=r['geometry'];C=g['coordinates'] if g['type']=='Polygon' else g['coordinates'][0];R=[[((q[0]-76.892)*K,(q[1]-43.2016)*111100) for q in c] for c in C];o.append((*R[0][0],r['id'],R,r['properties']))
pickle.dump(o,open(sys.argv[2],'wb'));print(len(o))
