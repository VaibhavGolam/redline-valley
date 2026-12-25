"""Generate the Chapter 1 recordings with local Kokoro and FFmpeg. No runtime TTS dependency."""
from pathlib import Path
import os,sys,subprocess,json
root=Path(__file__).resolve().parents[2]
work=root/'Tests'/'Output'/'Speech'
dest=Path(__file__).resolve().parent/'Chapter01'
sys.path.insert(0,str(work/'runtime'))
os.environ["OMP_NUM_THREADS"]="4"
import numpy as np
import wave
from kokoro_onnx import Kokoro
import onnxruntime as ort
opts=ort.SessionOptions()
opts.intra_op_num_threads=4
engine=Kokoro.from_session(ort.InferenceSession(str(work/'kokoro.onnx'),sess_options=opts,providers=['CPUExecutionProvider']),str(work/'voices.bin'))
cast={"Alex Carter":("am_michael",.985),"Ryan Miller":("am_fenrir",1.065),"Dispatch":("af_heart",1.04)}
lines=json.loads((dest/'script.json').read_text(encoding='utf-8-sig'))
for key,who,text in lines:
 voice,rate=cast[who]
 out=dest/(key+'.mp3')
 data,hz=engine.create(text,voice=voice,speed=rate,lang='en-us')
 with wave.open(str(work/(key+'.wav')),'wb') as f:
  f.setparams((1,2,hz,0,'NONE',''))
  f.writeframes((np.clip(data,-1,1)*32767).astype('<i2').tobytes())
 eq='highpass=f=85,lowpass=f=10500' if who=='Alex Carter' else 'highpass=f=300,lowpass=f=3900,acompressor=threshold=0.16:ratio=2.5'
 subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(work/(key+'.wav')),'-af',eq+',loudnorm=I=-16:TP=-1.7:LRA=8','-ar','24000','-b:a','80k',str(out)],check=True)
 print(key,round(len(data)/hz,2),flush=True)
