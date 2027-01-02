import sys
ROOT='/home/user/tokkozhin/almaty-3d'
for p in (ROOT, ROOT+'/pipeline'):
    if p not in sys.path: sys.path.append(p)
