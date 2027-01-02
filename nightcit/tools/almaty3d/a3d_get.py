import sys, time, json, pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc
from shapely import wkb
out=sys.argv[1]; s3=fs.S3FileSystem(anonymous=True, region='us-west-2')
rel=sorted(f.base_name for f in s3.get_file_info(fs.FileSelector('overturemaps-us-west-2/release')))[-1]
d=ds.dataset(f'overturemaps-us-west-2/release/{rel}/theme=buildings/type=building', filesystem=s3)
b={k:pc.field('bbox',k) for k in('xmin','xmax','ymin','ymax')}
t0=time.time()
t=d.to_table(columns=['id','sources','height','num_floors','geometry'],filter=(b['xmin']>76.74)&(b['xmax']<77.12)&(b['ymin']>43.03)&(b['ymax']<43.38))
n=0
with open(out,'w') as f:
    for r in t.to_pylist():
        i=next((x['record_id'].split('@')[0] for x in r['sources'] if x.get('record_id') and x['dataset']=='OpenStreetMap'),None) or 'm'+r['id'].replace('-','')[:12]
        g=wkb.loads(r['geometry']).__geo_interface__
        f.write(json.dumps({'id':i,'geometry':g,'properties':{'height':r['height'],'levels':r['num_floors']}})+'\n'); n+=1
print(rel,n,round(time.time()-t0))
