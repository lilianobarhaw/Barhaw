# Petit studio : couper, filtrer, ralentir, résonner, superposer, puis tenir le volume.
import numpy as np, subprocess, re, os
from scipy import signal as sg
SR=48000; D=os.environ.get('HORREUR_BRUT','brut/'); _c={}  # D : le dossier des sons Artlist d'origine (pas dans le dépôt)
def brut(n):
    if n not in _c:
        r=subprocess.run(['ffmpeg','-v','error','-i',os.path.join(D,n+'.wav'),'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True).stdout; _c[n]=np.frombuffer(r,np.float32).reshape(-1,2).astype(np.float64)
    return _c[n]
def L(n,a=0,b=None,i=.004,o=.03): x=brut(n); x=x[int(a*SR):None if b is None else int(b*SR)].copy(); return fondu(x,i,o)
def fondu(x,i=.004,o=.03):
    x=x.copy(); ni,no=min(len(x),int(i*SR)),min(len(x),int(o*SR))
    if ni: x[:ni]*=(.5-.5*np.cos(np.linspace(0,np.pi,ni)))[:,None]
    if no: x[-no:]*=(.5+.5*np.cos(np.linspace(0,np.pi,no)))[:,None]
    return x
def dB(v): return 10**(v/20)
def hp(x,f,n=2): return sg.sosfilt(sg.butter(n,f,'hp',fs=SR,output='sos'),x,axis=0)
def lp(x,f,n=2): return sg.sosfilt(sg.butter(n,f,'lp',fs=SR,output='sos'),x,axis=0)
def cloche(x,f,db,q=1.):
    A=10**(db/40); w=2*np.pi*f/SR; al=np.sin(w)/(2*q); b=[1+al*A,-2*np.cos(w),1-al*A]; a=[1+al/A,-2*np.cos(w),1-al/A]; return sg.lfilter(np.array(b)/a[0],np.array(a)/a[0],x,axis=0)
def vitesse(x,r): n=int(len(x)/r); p=np.arange(n)*r; q=np.arange(len(x)); return np.stack([np.interp(p,q,x[:,c]) for c in (0,1)],1)  # r<1 : plus lent et plus grave
def arret(x,t0,d):  # la bande qui s'arrête : la vitesse tombe de 1 à presque 0
    a=int(t0*SR); n=int(d*SR); v=np.concatenate([np.ones(a),np.linspace(1,.02,n)**1.3]); p=np.cumsum(v); p=p[p<len(x)-2]; q=np.arange(len(x)); y=np.stack([np.interp(p,q,x[:,c]) for c in (0,1)],1); return fondu(y,.002,.12)
def salle(x,t60=1.2,mouille=.25,sombre=5000,pre=.012,queue=None,g=3):
    r=np.random.default_rng(g); n=int(t60*1.3*SR); t=np.arange(n)/SR; c=r.standard_normal(n); ir=np.stack([c*.8+r.standard_normal(n)*.6,c*.8+r.standard_normal(n)*.6],1)*(10**(-3*t/t60))[:,None]; ir=lp(ir,sombre,1); ir=hp(ir,140,1); ir/=np.sqrt((ir**2).sum(0)); m=int(pre*SR); y=np.zeros((len(x)+m+n,2)); y[:len(x)]=x
    w=np.stack([sg.fftconvolve(x[:,c],ir[:,c]) for c in (0,1)],1); y[m:m+len(w)]+=w*mouille
    return y if queue is None else fondu(y[:len(x)+int(queue*SR)],0,queue*.9)
def sature(x,a=2.): p=np.abs(x).max()+1e-9; return np.tanh(x/p*a)/np.tanh(a)*p
def compresse(x,seuil=-24,ratio=3.,att=.004,rel=.12):
    e=np.abs(x).max(1); ka,kr=np.exp(-1/(att*SR)),np.exp(-1/(rel*SR)); q=e[::16]; y=np.zeros_like(q); v=0.
    ka,kr=ka**16,kr**16
    for i,s in enumerate(q): v=(ka if s>v else kr)*v+(1-(ka if s>v else kr))*s; y[i]=v
    g=20*np.log10(y+1e-7); r=np.where(g>seuil,(seuil-g)*(1-1/ratio),0); r=np.interp(np.arange(len(e)),np.arange(len(q))*16,r); return x*dB(r)[:,None]
def choc(d=1.1,f0=150,f1=48,force=1.):  # le coup au ventre : une basse qui tombe, avec du grain pour une petite enceinte
    n=int(d*SR); t=np.arange(n)/SR; f=f1+(f0-f1)*np.exp(-t*16); b=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*4.2); b=np.tanh(b*3.2); r=np.random.default_rng(2).standard_normal(n)*np.exp(-t*60)*.5; y=b*.8+r; y=lp(np.stack([y,y],1),4200)*force; return fondu(y,.0006,.2)
def auto(x,pts): t=np.arange(len(x))/SR; return x*dB(np.interp(t,[p[0] for p in pts],[p[1] for p in pts]))[:,None]
def poser(*pistes,duree=None):
    n=max(int(t*SR)+len(x) for x,t,_ in pistes); n=n if duree is None else int(duree*SR); y=np.zeros((n,2))
    for x,t,g in pistes: a=int(t*SR); m=min(len(x),n-a); y[a:a+m]+=x[:m]*dB(g)
    return y
def _K(x):  # filtre K (BS.1770) à 48 kHz
    x=sg.lfilter([1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585],x,axis=0); return sg.lfilter([1,-2,1],[1,-1.99004745483398,.99007225036621],x,axis=0)
def moment(x,w=.4):  # le volume ressenti, par fenêtres de 0,4 s
    k=_K(x); p=np.cumsum(np.r_[0,(k**2).sum(1)]); n=int(w*SR)
    if len(x)<n: x=np.pad(x,((0,n-len(x)),(0,0))); return moment(x,w)
    h=480; i=np.arange(0,len(k)-n+1,h); return -.691+10*np.log10((p[i+n]-p[i])/n+1e-12)
def vol(x,cible): return x*dB(cible-moment(x).max())
def plafond(x,db=-1.2):  # limiteur qui voit venir (5 ms), en vrai pic (x4)
    c=dB(db); u=np.abs(sg.resample_poly(x,4,1,axis=0)).max(1); u=u[:len(u)//4*4].reshape(-1,4).max(1); u=np.pad(u,(0,len(x)-len(u)),mode='edge'); g=np.minimum(1,c/np.maximum(u,1e-9)); n=int(.005*SR)
    from scipy.ndimage import minimum_filter1d,uniform_filter1d
    g=minimum_filter1d(g,2*n+1); r=np.empty_like(g); v=1.; k=np.exp(-1/(.06*SR)); gg=g[::8]; o=np.empty_like(gg); kk=k**8
    for i,s in enumerate(gg): v=s if s<v else 1-(1-v)*kk if 1-(1-v)*kk<s else s; o[i]=v
    g=np.minimum(g,np.interp(np.arange(len(g)),np.arange(len(gg))*8,o)); g=uniform_filter1d(g,n); y=x*g[:,None]; m=np.abs(sg.resample_poly(y,4,1,axis=0)).max(); return y*min(1,c/m)
def rogner(x,seuil=-52,fin=.12):  # rien avant le son, une fin qui s'éteint
    e=np.abs(x).max(1); m=e.max()*dB(seuil); i=np.where(e>m)[0]; return fondu(x[max(0,i[0]-48):min(len(x),i[-1]+int(.05*SR))],.001,fin)
