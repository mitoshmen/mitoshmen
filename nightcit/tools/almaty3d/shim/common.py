import json,math,numpy as np
from shapely.geometry import Polygon,LineString,Point,MultiPolygon,box
from shapely.ops import unary_union,polygonize,linemerge
LAT0,LON0=43.2016,76.8920
KX=111320*math.cos(math.radians(LAT0));KY=111100.
def loc(lat,lon):return((lon-LON0)*KX,(lat-LAT0)*KY)
