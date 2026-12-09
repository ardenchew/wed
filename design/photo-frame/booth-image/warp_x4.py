import cv2, numpy as np
im=cv2.imread('booth_x4.png')
W,H=729,1578
src=np.float32([[134.6,36.9],[376.9,62.2],[323.9,585.3],[82.6,560.3]])*4 + 1.5  # upscaled pixel centres
dst=np.float32([[0,0],[W,0],[W,H],[0,H]])
M=cv2.getPerspectiveTransform(src,dst)
out=cv2.warpPerspective(im,M,(W,H),flags=cv2.INTER_AREA,borderMode=cv2.BORDER_REPLICATE)
cv2.imwrite('warped.png',out)
