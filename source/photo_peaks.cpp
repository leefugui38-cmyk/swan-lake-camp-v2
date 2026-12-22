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
// 8723/24/27/28, azimuth 103 deg. Radius and relative turret heights in metres.
struct puff {float a,b,c,x,y,z;};
vector<puff> clouds;
void tower(float x,float y,float z,float rx,float ry,float rz,int level){
 clouds.push_back({x,y,z,1/rx,1/ry,1/rz});
 if(level<=0)return;
 for(int j=0;j<(level==2?13:6);j++){
   float t=between(0,6.2832f),h=between(-.6f,.98f);
   float q=between(.21f,.49f),f=sqrtf(1-h*h)*between(.69f,.92f);
   tower(x+rx*f*cosf(t),y+ry*f*sinf(t),z+rz*.86f*h,
         rx*q*between(.75f,1.18f),ry*q,rz*q*between(.73f,1.12f),level-1);
 }
}
int main(int argc,char**argv){
 if(argc!=2)return 1;
 state=8728; for(float&r:table)r=between(-1,1);
 tower(30,0,470,755,2050,318,0);
 float crown[]={950,1100,1000,1280,1440,1240,1730,1910,1640,1580,1220,1060,998};
 for(int i=0;i<13;i++){
   float y=1970-325*i, h=crown[i];
   tower(between(-196,205),y,h*.562f,between(326,542),between(301,479),h*.469f,2);
   tower(between(-560,-246),y+90,h*.36f,300,between(237,449),h*between(.244f,.449f),1);
 }
 vector<uint8_t> raw(112*256*112);
 atomic<int> slab{0};vector<thread> threads;
 for(int t=0;t<10;t++)threads.emplace_back([&](){
   int k;
   while((k=slab++)<112){
    vector<puff> subset;
    float z=k*24.f+12;
    if(z>2430)continue;
    for(auto &b:clouds)if(fabsf(b.c-z)<245+1.5f/b.z)subset.push_back(b);
    for(int j=0;j<256;j++){
     float y=(j-127.5f)*24;
     vector<puff> row;for(auto&b:subset)if(fabsf(b.b-y)<255+1.54f/b.y)row.push_back(b);
     for(int i=0;i<112;i++){
      float x=(i-55.5f)*24,u=x/8096,v=y/8096,w=z/8096;
      float X=x+177*noise(u,v,w,16)+75*noise(u,v,w,32)+30*noise(u,v,w,128);
      float Y=y+121*noise(u+.21f,v,w,16)+62*noise(u,v+.68f,w,64);
      float Z=z+102*noise(u,v+.37f,w,16)+91*noise(u,v,w,32)+24*noise(u-.121f,v,w,128);
      float best=-1;
      for(auto &p:row){
       float a=(X-p.a)*p.x,b=(Y-p.b)*p.y,c=(Z-p.c)*p.z;
       best=max(best,1-a*a-b*b-c*c);
      }
      float n=best+.485f*noise(u,v,w,64)+.235f*noise(u,v,w,128)+.16f*noise(u,v,w,256)+.09f*noise(u,v,w,512);
      float density=ramp(-.11f,.62f,n)*ramp(0,202,z)*ramp(1320,1020,abs(x))*ramp(3040,2640,abs(y))*ramp(2430,2160,z);
      raw[i+112*(j+256*k)]=uint8_t(255*density+.5f);
     }
    }
   }
 });
 for(auto &t:threads)t.join();
 FILE*f=fopen(argv[1],"wb");if(!f)return 2;
 fwrite(raw.data(),1,raw.size(),f);fclose(f);
}
