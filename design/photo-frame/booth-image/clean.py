import numpy as np, cv2
from PIL import Image, ImageFilter
a=np.asarray(Image.open('warped.png').convert('RGB')).astype(float)
H,W,_=a.shape
X0,X1=198,548; Y0,Y1=455,1422; TRAY=1262
out=a.copy()
def correct(fill,y0,y1):
    L=a[y0:y1,X0-14:X0-4].mean(1); R=a[y0:y1,X1+4:X1+14].mean(1)
    fl=fill[:, :8].mean(1); fr=fill[:, -8:].mean(1)
    t=np.linspace(0,1,fill.shape[1])[None,:,None]
    return fill+((L-fl)[:,None,:]*(1-t)+(R-fr)[:,None,:]*t)
# wood: the grain runs vertically, so stretch the plain wood above the strip down to fill
src=a[295:452, X0:X1].astype(np.float32)
wood=cv2.resize(src,(X1-X0,TRAY-295),interpolation=cv2.INTER_CUBIC).astype(float)
# smooth the colour correction vertically so no banding
wood=correct(wood,295,TRAY)
out[295:TRAY,X0:X1]=wood
# tray: rows are nearly uniform; interpolate each row between its two sides, plus fine texture
L=a[TRAY:Y1,X0-22:X0-6].mean(1); R=a[TRAY:Y1,X1+6:X1+22].mean(1)
t=np.linspace(0,1,X1-X0)[None,:,None]
tray=L[:,None,:]*(1-t)+R[:,None,:]*t
rng=np.random.default_rng(3); noise=cv2.GaussianBlur(rng.normal(0,4,(Y1-TRAY,X1-X0)).astype(np.float32),(0,0),sigmaX=6,sigmaY=.6)
tray+=noise[...,None]
out[TRAY:Y1,X0:X1]=tray
m=np.zeros((H,W),np.uint8); m[300:Y1,X0:X1]=255
m=np.asarray(Image.fromarray(m).filter(ImageFilter.GaussianBlur(4)))/255.0
res=a*(1-m[...,None])+out*m[...,None]
Image.fromarray(np.clip(res,0,255).astype(np.uint8)).save('clean.png')
