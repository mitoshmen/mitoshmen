import pickle
B=pickle.load(open('b.pkl','rb'));out,own=pickle.load(open('split.pkl','rb'))
d=lambda k:0 if k<=30 else -5 if k<=60 else -10 if k<=138 else -9 if k<=150 else -8 if k<=787 else -10
rings=lambda g:[[q[:2] for q in r.coords] for r in[g.exterior,*g.interiors]]
for j,(g,h) in own.items():b=B[j];R=rings(g);B[j]=(*R[0][0],b[2],R,{'height':h,'levels':b[4]['levels']})
c={o[0]:o for o in out}
for k in range(1,1056):
    o=c.get(k+d(k))
    if o:R=rings(o[4]);B.append((*R[0][0],f'p{k}',R,{'height':o[3],'levels':None}))
pickle.dump(B,open('b2.pkl','wb'));print(len(B))
