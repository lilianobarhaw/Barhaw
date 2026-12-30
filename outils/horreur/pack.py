# Les 20 sons d'horreur. FORT : un coup sans prévenir. PIEGE : c'est calme, tu tends l'oreille, et ça explose. PRES : quelqu'un est dans la pièce.
from studio import *
FORT,PIEGE,PRES='Sans prévenir','Le piège',"Il y a quelqu'un"
CRI,VOIX,CALME=-7.5,-13.,-21.
def petite(x):  # pour une petite enceinte : on enlève ce qu'elle ne sait pas sortir, on avance ce qui perce
    return cloche(cloche(hp(x,55),2900,2.2,.8),140,1.5,.9)
def _feral(): return poser((sature(L('feral',.10,3.6,.001,.6),1.7),0,0),(choc(),0,-7))
def _torture(): return salle(sature(L('torture',.07,3.7,.002,.7),2.2),1.6,.16,3800,queue=.5)
def _femme(): return salle(L('terreur',.02,2.4,.002,.06),1.0,.22,5200,queue=.8)
def _piano(): return poser((L('piano',.045,4.3,.0008,.9),0,0),(choc(1.2,170,52),0,-9))
def _violon(): return poser((L('violon',0,4.6,.0008,1.2),0,0),(L('breathless',.10,3.4,.01,.7),.03,-1.5))
def _enfants():
    a=L('enfants',.045,1.24,.0008,.05); b=vitesse(a,.46); return poser((salle(a,.9,.2,5200,queue=.5),0,0),(salle(sature(lp(b,5200),2.4),1.8,.3,3000,queue=.9),1.18,-2.5))
def _demon(): return poser((sature(L('rugissement',.05,1.2,.002,.25),2.),0,0),(vitesse(L('demon',1.1,5.9,.25,1.3),.94),.35,-1.),(choc(1.3,130,46),0,-7))
def _boite():
    m=lp(hp(L('boite',0,4.4,.002,.02),420),5200); m=arret(m,1.55,1.9); m=vol(salle(m,1.4,.3,3200,queue=.35),CALME); t=len(m)/SR+.42; return poser((m,0,0),(vol(poser((L('horrifying',.215,4.6,.0008,1.1),0,0),(L('feral',.10,3.0,.001,.6),0,-3)),CRI),t,0))
def _getout():
    a=vol(hp(compresse(L('getout',.08,2.5,.004,.45),-26,2.5),160),-15.5); return poser((a,0,0),(vol(poser((sature(L('breathless',.10,3.0,.001,.6),1.8),0,0),(choc(),0,-6)),CRI),2.62,0))
def _rire():
    a=salle(lp(hp(L('rire-enfant',.16,3.62,.01,.12),260),4200),1.7,.4,3000,queue=.4); a=vol(a,CALME+1.5); t=len(a)/SR+.5; b=L('bebe',0,.86,.0008,.05); b=poser((b,0,0),(vitesse(b,.62),.05,-1.),(L('femme',1.36,2.7,.01,.2),.10,-1.)); return poser((a,0,0),(vol(salle(sature(b,2.2),1.1,.2,4200,queue=.7),CRI),t,0))
def _frappe():
    a=vol(salle(lp(L('poing',.17,1.25,.001,.2),1500),.9,.3,1600,queue=.5),CALME+1); b=vol(poser((L('poing',4.47,6.6,.0008,.35),0,0),(L('poing',2.01,3.4,.0008,.3),1.92,-.5)),-8.5); return poser((a,0,0),(b,2.75,0))
def _escalier():
    x=L('pas',.60,5.02,.01,.02); n=len(x); u=np.linspace(0,1,n)[:,None]; loin=lp(x,520); pres=cloche(x,120,4); y=loin*(1-u)**.8+pres*u**1.1; y=salle(y,1.1,.28,2200,queue=.1); y=compresse(y,-28,2.5); y=vol(y,-15.5); y=auto(y,[(0,-13),(2.4,-6),(4.4,0),(6,0)]); r=vol(hp(L('souffle',.62,1.5,.02,.12),200),-20); return poser((y,0,0),(r,4.72,0),(vol(salle(L('terreur',.02,2.3,.002,.05),1.,.2,5200,queue=.7),CRI),5.62,0))
def _porte():
    a=vol(salle(L('porte',6.62,9.2,.02,.06),1.2,.22,3600,queue=.2),-16.5); c=vitesse(L('poing',.17,.62,.0008,.2),.62); c=salle(poser((c,0,0),(choc(.9,190,58),0,-3),(L('piano',.045,1.4,.0008,.8),0,-13)),1.9,.35,2600,queue=1.5); return poser((a,0,0),(vol(c,-8.5),2.98,0))
def _tronco():
    a=L('tronconneuse',.92,3.36,.05,.02); b=L('tronconneuse',3.30,6.95,.02,.5); n=len(a); a=vol(salle(lp(a,900),1.,.3,1400,queue=.05),-19); return poser((a,0,0),(vol(sature(b,1.6),-8.5),2.42,0))
def _souffle(): x=compresse(hp(L('souffle',.12,4.86,.02,.25),130),-46,3.2,.01,.2); x=cloche(x,2400,3.5,.7); return vol(x,-15)
def _couteau(): return vol(salle(compresse(L('couteau',.08,5.45,.003,.1),-22,2.),.8,.10,5200,queue=.4),-13)
def _os(): return vol(compresse(poser((L('os',8.2,10.4,.01,.05),0,0),(L('os',17.55,19.9,.01,.12),2.1,1.)),-26,3.,.001,.08),-12.5)
def _morte(): return vol(compresse(L('zombie',.0,5.7,.002,.3),-22,2.),-11.5)
def _sorciere(): return vol(salle(L('sorciere',.15,2.78,.003,.08),1.5,.22,4200,queue=1.),-10)
def _audela(): return vol(compresse(L('crossover',1.55,5.82,.5,.06),-22,2.),-13)
def _grogne(): return vol(sature(vitesse(L('demon',.25,6.4,.15,1.6),.86),1.8),-11.5)
def _creature(): return vol(poser((L('araignee',.05,2.3,.003,.4),0,0),(vitesse(L('araignee',.05,2.3,.003,.4),.7),.02,-3)),-10)
PACK=[ # clé, nom, famille, fabrique, volume visé
('cri-feroce','Le cri féroce',FORT,_feral,CRI),('hurlement','Le hurlement de torture',FORT,_torture,CRI),('femme','La femme qui hurle',FORT,_femme,CRI),('piano','Le piano fracassé',FORT,_piano,CRI),('violon','Le violon massacré',FORT,_violon,CRI),('enfants','Les enfants possédés',FORT,_enfants,CRI),('demon','Le démon surgit',FORT,_demon,CRI),
('boite','La boîte à musique',PIEGE,_boite,None),('get-out','« Get out »',PIEGE,_getout,None),('rire','Le rire du petit garçon',PIEGE,_rire,None),('frappe','On frappe à la porte',PIEGE,_frappe,None),('escalier',"Dans l'escalier",PIEGE,_escalier,None),('porte','La porte qui claque',PIEGE,_porte,None),('tronconneuse','La tronçonneuse',PIEGE,_tronco,None),
('souffle','Il respire derrière toi',PRES,_souffle,None),('couteau',"Le couteau qu'on aiguise",PRES,_couteau,None),('os','Les os qui craquent',PRES,_os,None),('morte','La morte-vivante',PRES,_morte,None),('sorciere','La sorcière',PRES,_sorciere,None),('au-dela',"La voix de l'au-delà",PRES,_audela,None)]
if __name__=='__main__':  # HORREUR_BRUT=<dossier des sons d'origine> python3 pack.py <dossier de sortie> [clé …] : les .wav, et les .ogg/.mp3 du site
    import sys; from scipy.io import wavfile
    sortie=sys.argv[1]; voulus=sys.argv[2:]; os.makedirs(sortie,exist_ok=True)
    for i,(cle,nom,fam,f,v) in enumerate(PACK,1):
        if voulus and cle not in voulus: continue
        x=petite(f()); x=x if v is None else vol(x,v); x=plafond(rogner(x),-1.2); m=moment(x); w=os.path.join(sortie,f'{i:02d}-{cle}.wav'); wavfile.write(w,SR,(x*32767).round().astype(np.int16))
        for fin,opt in (('ogg',['-c:a','libopus','-b:a','128k','-application','audio']),('mp3',['-c:a','libmp3lame','-b:a','160k'])): subprocess.run(['ffmpeg','-v','error','-y','-i',w,*opt,os.path.join(sortie,f'{cle}.{fin}')],check=True)
        print(f"{i:02d} {nom} ({fam}) : {len(x)/SR:.1f} s, {m.max():.1f} LUFS au plus fort")
