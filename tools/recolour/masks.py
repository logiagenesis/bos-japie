import sys, os
from PIL import Image
from rembg import remove, new_session
sess=new_session('isnet-general-use')
for n in sys.argv[1:]:
    im=Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','site')+f'/img/products/fb{n}.jpg').convert('RGB')
    a=remove(im,session=sess,only_mask=True,post_process_mask=True)
    a.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'mask',f'{n}.png')); print(n,end=' ',flush=True)
