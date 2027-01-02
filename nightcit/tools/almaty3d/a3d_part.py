import sys, json, pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc
from shapely import wkb
s3=fs.S3FileSystem(anonymous=True, region='us-west-2')
rel=sorted(f.base_name for f in s3.get_file_info(fs.FileSelector('overturemaps-us-west-2/release')))[-1]
d=ds.dataset(f'overturemaps-us-west-2/release/{rel}/theme=buildings/type=building_part', filesystem=s3);print(d.schema.names)
b={k:pc.field('bbox',k) for k in('xmin','xmax','ymin','ymax')}
t=d.to_table(columns=['id','sources','height','num_floors','min_height','building_id','geometry','roof_shape'],filter=(b['xmin']>76.6)&(b['xmax']<77.3)&(b['ymin']>43.0)&(b['ymax']<43.5))
with open(sys.argv[1],'w') as f:
    for r in t.to_pylist():
        i=next((x['record_id'].split('@')[0] for x in r['sources'] if x.get('record_id')),None);g=wkb.loads(r['geometry']).__geo_interface__
        f.write(json.dumps({'id':i,'b':r['building_id'],'h':r['height'],'n':r['num_floors'],'mh':r['min_height'],'g':g})+'\n')
print(t.num_rows)
