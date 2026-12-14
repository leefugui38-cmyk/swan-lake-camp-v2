// Coordinates are metres east and north in the same frame as the lake survey.
export const meadows=[
 {name:'北岸观景草坡',x:111,n:133,rx:40,rn:23},
 {name:'东岸林间草地',x:306,n:-90,rx:22,rn:39},
 {name:'西南野餐草坡',x:94,n:-98,rx:34,rn:25}
];
export const plots=[
 {name:'北岸观景屋',x:114,n:134,w:8,d:6,built:true},
 {name:'林间补给点预留地',x:308,n:-90,w:6,d:5},
 {name:'野餐廊预留地',x:94,n:-98,w:8,d:5}
];
export function meadowAt(x,n){
 return meadows.find(m=>((x-m.x)/m.rx)**2+((n-m.n)/m.rn)**2<=1);
}
const hills=[[90,139,19,13,2.15],[125,144,22,11,1.7],[314,-107,12,18,1.65],[312,-72,12,15,1.25],[75,-100,14,12,1.8],[102,-109,18,12,2.1]];
export function reliefAt(x,n){
 let height=0;
 for(const [cx,cn,rx,rn,rise] of hills){
  const q=((x-cx)/rx)**2+((n-cn)/rn)**2;
  if(q<1)height+=rise*(1-q)**2;
 }
 return height;
}
