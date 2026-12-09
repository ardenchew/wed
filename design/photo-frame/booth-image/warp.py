import cv2, numpy as np
from PIL import Image, ImageFilter
im=cv2.imread('booth_src.png')
S=3; W,H=243*S,526*S
src=np.float32([[134.6,36.9],[376.9,62.2],[323.9,585.3],[82.6,560.3]])
dst=np.float32([[0,0],[W,0],[W,H],[0,H]])
M=cv2.getPerspectiveTransform(src,dst)
out=cv2.warpPerspective(im,M,(W,H),flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)
out=cv2.bilateralFilter(out,7,18,5)
pil=Image.fromarray(cv2.cvtColor(out,cv2.COLOR_BGR2RGB)).filter(ImageFilter.UnsharpMask(radius=2.2,percent=70,threshold=2))
pil.save('warped.png'); print(pil.size)
