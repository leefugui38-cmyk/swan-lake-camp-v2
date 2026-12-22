// Swan Lake. Periodic, metre-space density grids for Blender OpenVDB.
// X east, Y north, Z up. Independent connected lobes give a shared cool flat
// condensation base, while turbulent erosion opens up shreds between the banks.
// clang++ -std=c++17 -O3 -ffast-math -mcpu=native cumulus.cpp -o cumulus
#include <algorithm>
#include <atomic>
#include <thread>
#include <vector>
#include <cstdio>
#include <cstdint>
#include <cmath>
using namespace std;
float mix(float a,float b,float f){return a+f*(b-a);}
float clamp01(float x){return min(1.f,max(0.f,x));}
float smooth(float t){return t*t*(3-2*t);}
float ramp(float a,float b,float x){return smooth(clamp01((x-a)/(b-a)));}
float table[65536]; uint32_t state=9851;
float uniform(){state=1664525u*state+1013904223u;return float(state>>8)/16777216.f;}
float between(float a,float b){return mix(a,b,uniform());}
float noise(float x,float y,float z,int n){
 x*=n;y*=n;z*=n;int i=floorf(x),j=floorf(y),k=floorf(z);
 float u=smooth(x-i),v=smooth(y-j),w=smooth(z-k);
 auto row=[&](int b,int c){int key=((b&(n-1))*157+c*7229);
 return mix(table[(key+(i&(n-1)))&65535],table[(key+((i+1)&(n-1)))&65535],u);};
 return mix(mix(row(j,k),row(j+1,k),v),mix(row(j,k+1),row(j+1,k+1),v),w);
}
struct Lobe {float x,y,ca,sa,rx,ry,h,z;};
vector<Lobe> all;
void bank(float east,float north,float deg,float length,float width,float height,int count){
 float ca=cosf(deg*.01745329f),sa=sinf(deg*.01745329f);
 auto add=[&](float a,float b,float rx,float ry,float h,float z){
   all.push_back({east+a*ca-b*sa,north+a*sa+b*ca,ca,sa,1/rx,1/ry,1/h,z});
 };
 // shallow stratus foot and successively smaller cumulus turrets
 add(0,0,length*.53f,width*.55f,height*.26f,height*.145f);
 for(int i=0;i<count;i++){
  float a=((i+between(.25f,.75f))/count-.5f)*length, b=between(-.25f,.25f)*width;
  float h=height*between(.6f,1.04f)*(1-.34f*fabsf(a/length));
  float r=(length/count*.41f+width*.13f+h*.25f)*between(.75f,1.18f);
  add(a,b,r,r*between(.65f,1.05f),h*.65f,h*.35f);
  for(int j=0;j<9;j++){
   float t=between(0,6.283185f),s=between(.24f,.62f)*r;
   add(a+cosf(t)*r*.76f,b+sinf(t)*r*.65f,s,s*between(.7f,1.2f),h*between(.23f,.43f),h*between(.08f,.50f));
  }
 }
}
void layout(){
 // IMG_9851 / 9878. Low broad cloud to the north-west above the reeds.
 bank(-1180,2100,20,3270,934,738,6);
 bank(680,1530,4,1350,480,400,4);
 // IMG_9800. Air between east-facing banks over the karst notch.
 bank(2670,1280,68,2250,812,530,5);
 bank(1420,-1790,47,2450,867,638,4);
 bank(-250,-2070,31,880,355,289,3);
 bank(-2460,-1250,122,2160,747,550,5);
 bank(-3720,230,92,1550,554,410,4);
 bank(-530,380,-25,1257,427,372,4);
 for(int i=0;i<40;i++){
  float x=between(-4096,4096),y=between(-4096,4096);
  if(x*x+y*y<3300*3300)continue;
  float w=between(180,710);bank(x,y,between(0,163),w*between(1.5f,3.8f),w,w*.77f,3);
 }
 for(int i=0;i<54;i++){
  float x=between(-4096,4096),y=between(-4096,4096);
  if((x*x+y*y<850*850)||(x>820&&y>-.57f*x&&y<.24f*x))continue;
  float w=between(60,254);bank(x,y,between(-22,64),w*between(1.2f,3.5f),w,w*between(.44f,.93f),2);
 }
}
float wrapped(float v){return v-roundf(v/8192)*8192;}
thread_local const vector<Lobe>* active;
float lower(float x,float y,float z){
 float u=x/8192,v=y/8192,w=z/8192;
 float a=noise(u,v,w,16),b=noise(u+.37f,v-.12f,w,32);
 float base=z-89+39*a+16*b+22*noise(u,v,w,4);
 if(base< -44)return 0;
 x+=a*184+74*noise(u,v,w,64)+.24f*z+30*noise(u-.15f,v,w,128);
 y+=153*noise(u+.21f,v,w,16)+64*b-.141f*z+25*noise(u,v+.6f,w,128);
 float billow=.38f+.62f*ramp(-35,148,base);
 float dz=base+billow*(107*noise(u-.16f,v,w+.4f,32)+67*noise(u,v-.4f,w,16)
  +34*noise(u-.45f,v,w-.2f,64)+19*noise(u,v,w,128));
 float shape=-1;
 for(auto &p:*active){
  float dx=wrapped(x-p.x),dy=wrapped(y-p.y);
  float X=(dx*p.ca+dy*p.sa)*p.rx;
  if(fabsf(X)>1.26f)continue;
  float Y=(-dx*p.sa+dy*p.ca)*p.ry,Z=(dz-p.z)*p.h;
  shape=max(shape,1-X*X-Y*Y-Z*Z);
 }
 if(shape<-.74f)return 0;
 float curl=noise(u+.53f,v,w,64);
 float fine=noise(u,v-.21f,w,128);
 float c=shape*.60f+.34f*b+.374f*curl-.294f*fabsf(fine)+.24f*noise(u,v,w,256)+.147f*noise(u-.4f,v,w,512);
 c+=.245f*noise(u+.637f,v,w,8)-.08f;
 float floor=ramp(-26,58,base+21*curl+16*fine);
 return floor*ramp(0,45,832-z)*ramp(-.085f,.501f,c)*(.82f+.18f*curl);
}
float upper(float x,float y,float z){
 float u=x/15360,v=y/15360,w=z/15360;
 float m=noise(u,v,w,8)*.56f+.35f*noise(u,v,w,16)+.23f*noise(u,v,w,32);
 float detail=noise(u+v,v,w,64)*.19f+noise(u-v,u,w,128)*.13f+noise(u,v,w,256)*.065f;
 float h=(z-232+78*noise(u-.25f,v,w,8))/223;
 return ramp(.125f,.68f,m+detail-h*h*.69f);
}
int main(int argc,char**argv){
 if(argc!=2)return 1;
 for(auto &r:table)r=between(-1,1);
 layout();
 // Small per-tile lobe lists, so evaluating all 15 million voxels stays cheap.
 vector<Lobe> complete=all;
 const int tiles=32;
 vector<Lobe> bins[tiles*tiles];
 for(int j=0;j<tiles;j++)for(int i=0;i<tiles;i++){
  for(auto &p:complete){
    float r=1.46f/min(p.rx,p.ry)+680;
    if(fabsf(wrapped((i+.5f)*256-4096-p.x))<r&&fabsf(wrapped((j+.5f)*256-4096-p.y))<r)bins[j*tiles+i].push_back(p);
  }
 }
 FILE*file=fopen(argv[1],"wb");if(!file)return 2;
 for(int layer=0;layer<2;layer++){
  int N=layer?384:512,K=layer?14:52;
  float pitch=layer?40:16;
  vector<unsigned char> data(N*N*K);
  atomic<int> next(0);vector<thread> jobs;
  for(int th=0;th<10;th++)jobs.emplace_back([&]{
   for(int y;(y=next++)<N;){
    for(int x=0;x<N;x++){
     float X=(x+.5f-N/2)*pitch,Y=(y+.5f-N/2)*pitch;
     if(!layer)active=&bins[(y/16)*tiles+x/16];
     for(int k=0;k<K;k++){
      float z=(k+.5f)*pitch;
      float rho=layer?upper(X,Y,z):lower(X,Y,z);
      data[x+N*(y+k*N)]=roundf(255*clamp01(rho));
     }
    }
   }
  });
  for(auto &job:jobs)job.join();
  fwrite(data.data(),1,data.size(),file);
  int filled=0;for(auto n:data)filled+=n>0;
  printf("%d x %d x %d, %.2f%% active\n",N,N,K,filled*100./data.size());
 }
 fclose(file);
}
