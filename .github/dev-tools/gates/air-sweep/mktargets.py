# picks the worst cases of different places per kind for pictures
import os,json
A=os.path.dirname(os.path.abspath(__file__))+'/'
K=json.load(open(A+'res/kinds.json')); T=[]
short=[('plate: real model opened as a whole — nobody','whole',7,dict(lift=0,d=lambda o:max(16,min(40,o['size']**.5*1.1)))),('plate: part of a real model cut along a street or tracks — nobody','cutpart',4,dict(d=lambda o:28)),('plate: part of a real model a street','passpart',3,dict(d=lambda o:14)),
('plate: deck, viaduct or bridge drawn by the game — nobody','deck',3,dict(d=lambda o:32)),('plate: generated building — nobody','genplate',2,dict(d=lambda o:28)),('plate: underside','under',3,dict(d=lambda o:18)),
('low: underside of an opened model too low over a track','low',4,dict(way=dict(rail=True,low=True),d=lambda o:22)),
('blocked: track on the ground runs into a closed real','trackreal',4,dict(way=dict(rail=True),d=lambda o:25)),('blocked: track on the ground runs into a closed gen','trackgen',4,dict(way=dict(rail=True),d=lambda o:28)),
('blocked: elevated track runs into a closed real','eltrackreal',3,dict(way=dict(rail=True),d=lambda o:25)),('blocked: elevated track runs into a closed gen','eltrackgen',3,dict(way=dict(rail=True),d=lambda o:28)),
('blocked: public street runs into a closed real building','streetreal',4,dict(way=dict(rail=False),d=lambda o:18)),('blocked: public street runs into a closed gen','streetgen',2,dict(way=dict(rail=False),d=lambda o:20)),
('floating: gen','floatgen',3,dict(d=lambda o:30)),('floating: real','floatreal',3,dict(d=lambda o:12)),('sunk: real building with its roof under','buried',2,dict(d=lambda o:10)),('sunk: real building with its roof less','sunk',4,dict(d=lambda o:12)),('sunk: gen','sunkgen',2,dict(d=lambda o:12)),
('prop float','propfloat',4,dict(d=lambda o:14)),('prop in-building: vending','vending',2,dict(d=lambda o:8)),('prop in-building: pole','pole',2,dict(d=lambda o:14)),('prop in-building: tree','tree',2,dict(d=lambda o:16)),('prop in-building: signal','signal',2,dict(d=lambda o:14)),('prop in-building: pylon','pylon',1,dict(d=lambda o:14)),('prop on-','propon',3,dict(d=lambda o:9)),('prop in-water','propwater',2,dict(d=lambda o:10)),('prop through','through',2,dict(d=lambda o:14)),('prop sign','sign',3,dict(d=lambda o:10)),
('step: drop of the ground without a drawn wall beside','step',6,dict(d=lambda o:14)),('hole','hole',4,dict(d=lambda o:9,up=2.2)),('gap','gap',2,dict(d=lambda o:9)),('traffic ped-in-water','pedwater',2,dict(d=lambda o:10)),('traffic car-off','caroff',2,dict(d=lambda o:12)),('traffic ped-off','pedoff',2,dict(d=lambda o:8))]
for pre,s,n,o in short:
    seen=set(); c=0
    for k in K:
        if not k.startswith(pre) : continue
        for w in K[k]['worst']:
            if w['place'] in seen or c>=n: continue
            if s=='step' and (w['x']<-40000 or w['h']<2.5): continue
            seen.add(w['place']); c+=1
            h=w['h'] if s in('whole','cutpart','passpart','deck','genplate','under','low','floatreal') else {'floatgen':10,'pole':5,'tree':3,'signal':4,'pylon':2,'propfloat':w['h']+1,'step':0}.get(s,1)
            t=dict(name='%s_%d'%(s,c),aim=[w['x'],w['z'],h],d=o['d'](w),kind=k,place=w['place'],size=w['size'],h=w['h'],obj=w['obj'])
            for q in('way','up'):
                if q in o: t[q]=o[q]
            T.append(t)
T.sort(key=lambda t:(round(t['aim'][0]/6000),t['aim'][1]))
json.dump(T,open(A+'targets.json','w'),ensure_ascii=False,indent=0); print(len(T))
