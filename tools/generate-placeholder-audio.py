# Regenerates the placeholder audio (needs numpy + ffmpeg). You normally just replace the mp3 files with your own.
import numpy as np, wave, subprocess, os
SR=44100
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "assets", "audio")
rng=np.random.default_rng(7)
def t(sec): return np.arange(int(SR*sec))/SR
def lp(x,a):  # one-pole lowpass
    y=np.zeros_like(x); s=0.0
    for i,v in enumerate(x): s+=a*(v-s); y[i]=s
    return y
def save(name,x,gain=0.85):
    x=x/ max(1e-9,np.max(np.abs(x)))*gain
    w=f"/tmp/{name}.wav"
    with wave.open(w,'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((x*32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg","-y","-loglevel","error","-i",w,"-b:a","128k",f"{OUT}/{name}.mp3"],check=True)
def thump(n,freq,dec): 
    tt=np.arange(n)/SR; return np.sin(2*np.pi*(freq*np.exp(-tt*6)+freq*0.6)*tt)*np.exp(-tt*dec)

# --- jumpscare (1.6s)
x=t(1.6); n=len(x)
noise=rng.standard_normal(n); noise=noise-lp(noise,0.05)       # high-passed noise
env=np.exp(-x*2.2); env[:200]*=np.linspace(0,1,200)
s=noise*env*0.9
for f in (220,233,440,466):
    ph=2*np.pi*np.cumsum(f*(1+0.5*x/1.6))/SR; s+=((ph/np.pi)%2-1)*0.18*np.exp(-x*1.4)
s+=np.sin(2*np.pi*np.cumsum(40-12*x)/SR)*0.9*np.exp(-x*1.6)
save("jumpscare",s)

# --- minhdu_near (4s seamless loop): low drone + double heartbeat, 6 beats
L=4.0; x=t(L); n=len(x)
d=np.sin(2*np.pi*55*x)*(0.55+0.45*np.sin(2*np.pi*6*x))*0.5 + np.sin(2*np.pi*82.5*x)*0.15
beat=np.zeros(n)
for k in range(6):
    st=int(k*(L/6)*SR)
    for off,amp in ((0,1.0),(int(0.22*SR),0.7)):
        m=min(int(0.35*SR),n-st-off)
        if m>0: beat[st+off:st+off+m]+=thump(m,70,9)*amp
save("minhdu_near",d+beat*1.1)

# --- minhdu_approaching (6s seamless loop): soft footsteps + hum
L=6.0; x=t(L); n=len(x)
hum=np.sin(2*np.pi*48*x)*0.35+np.sin(2*np.pi*96*x)*0.08
steps=np.zeros(n)
for k in range(8):
    st=int(k*(L/8)*SR); m=min(int(0.3*SR),n-st)
    nz=rng.standard_normal(m); nz=lp(nz,0.08)
    steps[st:st+m]+=(thump(m,60,12)*0.9+nz*np.exp(-np.arange(m)/SR*14)*0.8)
air=lp(rng.standard_normal(n),0.01)*0.4
sig=hum+steps*0.9+air
f=int(0.03*SR); sig[:f]*=np.linspace(0,1,f); sig[-f:]*=np.linspace(1,0,f)
save("minhdu_approaching",sig,0.8)
print(os.listdir(OUT))
