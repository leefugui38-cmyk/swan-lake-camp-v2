// Offline directional optical-depth integration for the lake. No input photographs.
// Axis order here: east, up, south. Units: distance between observer and cloud base.
// clang++ -std=c++17 -O3 -ffast-math -mcpu=native cloud-field.cpp -o /tmp/cloud-field
// /tmp/cloud-field 4096 cloud-field.bin
#include <algorithm>
#include <atomic>
#include <cmath>
#include <thread>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <vector>
using namespace std;
struct V{ float x,y,z; V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};} V operator*(float k)const{return {x*k,y*k,z*k};} };
inline float mix(float a,float b,float t){return a+(b-a)*t;}
inline float sat(float f){return fminf(fmaxf(0,f),1);}
inline float sm(float x){return x*x*(3-2*x);}
inline float ease(float a,float b,float x){return sm(sat((x-a)/(b-a)));}
uint32_t hashv(uint32_t n){n^=n>>16;n*=0x7feb352du;n^=n>>15;n*=0x846ca68bu;n^=n>>16;return n;}
float rnd[65536];
inline float noise(V p){
 int x=floorf(p.x),y=floorf(p.y),z=floorf(p.z);
 float a=sm(p.x-x),b=sm(p.y-y),c=sm(p.z-z);
 uint32_t k=uint32_t(x)+y*193u+z*19391u;
 auto n=[&](int i){return rnd[(k+i)&65535];};
 return mix(mix(mix(n(0),n(1),a),mix(n(193),n(194),a),b),
            mix(mix(n(19391),n(19392),a),mix(n(19584),n(19585),a),b),c);
}
V turn(V p){return {1.644f*p.x-1.233f*p.z,.98f*p.x+1.225f*p.y+1.31f*p.z,.738f*p.x-1.644f*p.y+.98f*p.z};}
float layer(V p,float detail=1){
 if(p.y<.98||p.y>1.68)return 0;
 float h=(p.y-.98f)/.7f;
 p=p+V{21.35f,7.34f,-17.3f};
 p.x+=h*.112f;
 float bank=noise({p.x*.52f,7.6f,p.z*.54f});
 float shape=.118f+.72f*bank+.37f*noise(p*1.73f)-.18f*h-.86f*h*h;
 if(shape<-.24f)return 0;
 V q=p*4.15f;
 q=q+V{noise(q*.46f),noise(q*.54f),noise(q*.32f)}*.29f;
 float curl=noise(q);
 shape+=.256f*curl;
 q=turn(q);shape+=.145f*(.25f-fabsf(noise(q)))*1.31f;
 if(shape<-.2f)return 0;
 q=turn(q);shape+=.105f*noise(q);
 q=turn(q);shape+=.084f*(.27f-fabsf(noise(q)));
 if(detail>0){
  q=turn(q);shape+=.048f*noise(q);
  q=turn(q);shape+=.032f*noise(q);
  q=turn(q);shape+=.015f*noise(q);
 }
 float base=ease(.018f,.25f,h+.034f*curl);
 return sat(shape*4.3f-.67f*(1-base))*base;
}
float shadow(V p,V d){
 float ext=0,dt=.017f;
 for(int i=0;i<7;i++){
  p=p+d*dt;ext+=dt*layer(p,0);dt*=1.66f;
  if(p.y>1.68f||ext>.29f)break;
 }
 return expf(-18.f*ext);
}
void integrate(V v,uint8_t* out){
 float opacity=0,light=0,lr=0,fb=0;
 if(v.y>.017){
  float step=.009f+.014f*v.y;
  float t=.98f/v.y,farT=1.68f/v.y;
  V p;
  while(t<farT&&opacity<.997f){
   p=v*t; float rho=layer(p);
   if(rho>.0001f){
    float w=(1-opacity)*(1-expf(-19.f*rho*step));
    float sky=shadow(p,{.04f,.995f,.09f});
    float east=shadow(p,{.986f,.16f,0}),west=shadow(p,{-.986f,.16f,0});
    float south=shadow(p,{0,.16f,.986f}),north=shadow(p,{0,.16f,-.986f});
    float bounce=(east+west+north+south)*.25f;
    opacity+=w;
    light+=w*(.65f*sky+.35f*bounce);
    lr+=w*(east-west);fb+=w*(south-north);
   }
   t+=step*(rho<=.0001f?1.75f:1.f);
  }
 }
 float fade=ease(.028f,.264f,v.y);
 // Premultiply before filtering to avoid fringes.
 out[0]=roundf(255*opacity*fade);
 out[1]=roundf(255*light*fade);
 out[2]=roundf(128+127*lr*fade);
 out[3]=roundf(128+127*fb*fade);
}
int main(int argc,char**argv){
 if(argc<3)return 1;
 int w=atoi(argv[1]),h=w/4;
 for(int i=0;i<65536;i++)rnd[i]=hashv(i+1201)/2147483648.f-1;
 vector<uint8_t> buf(w*h*4);
 atomic<int> row(0);
 vector<thread> threads;
 for(int i=0;i<12;i++)threads.emplace_back([&]{
  for(int y;(y=row++)<h;){
   float t=(y+.5f)/h;
   float a=t*(.71f+.29f*t)*1.570796327f;
   float up=sinf(a),r=cosf(a);
   for(int x=0;x<w;x++){
    float b=((x+.5f)/w-.5f)*6.283185307f;
    integrate({r*sinf(b),up,-r*cosf(b)},&buf[(x+y*w)*4]);
   }
  }
 });
 for(auto &t:threads)t.join();
 FILE*f=fopen(argv[2],"wb");if(!f)return 2;
 fwrite(buf.data(),1,buf.size(),f);fclose(f);
}
