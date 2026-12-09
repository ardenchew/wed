import numpy as np, cv2
from PIL import Image, ImageDraw
rgb=np.asarray(Image.open('clean.png').convert('RGB'))
hsv=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV_FULL).astype(float)  # H 0-255
h=hsv[...,0]*360/256; s=hsv[...,1]/255; v=hsv[...,2]/255
# brass: yellower hue and brighter than the reddish walnut
hue_w=np.clip((h-24)/8,0,1)*np.clip((60-h)/8,0,1)
val_w=np.clip((v-.33)/.12,0,1)
m=hue_w*val_w
# the slot's dark interior and the shadowed tray lip: also metal by position
ys,xs=np.mgrid[0:rgb.shape[0],0:rgb.shape[1]]
from PIL import ImageDraw as D
pm=Image.new('L',(rgb.shape[1],rgb.shape[0]),0); d=D.Draw(pm)
d.rounded_rectangle((124,128,616,278),radius=18,fill=255)
d.polygon([(110,1252),(625,1252),(664,1484),(76,1484)],fill=255)
plate=np.asarray(pm)/255.0
m=np.maximum(m, plate*np.clip((v-.12)/.1,0,1)*np.clip((h-18)/10,0,1))
m=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.2)
np.save('silver_mask.npy',m)
# chrome: luminance with more contrast, a cool tint
L=(0.3*rgb[...,0]+0.59*rgb[...,1]+0.11*rgb[...,2])/255
c=np.clip((L-.5)*1.35+.56,0,1)**.9
chrome=np.stack([c*0.96,c*0.99,c*1.04],-1)*255
out=rgb*(1-m[...,None])+chrome*m[...,None]
im=Image.fromarray(np.clip(out,0,255).astype(np.uint8))
im.save('clean_silver.png')
Image.fromarray((m*255).astype(np.uint8)).save('mask_view.png')
