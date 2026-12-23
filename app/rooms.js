/* A floor plan as rooms: finds walls, windows and doors in a drawn plan, and draws the view from a camera on it as plain blocks. A picture model paints over that, so the place keeps its real layout. No page parts in here */
const WALL=1,GLASS=2,DOOR=3,ROOM={high:2.55,door:2.1,eye:1.55,wall:.25};
/* grows (d) or shrinks a mask by a box of w x h, whatever the size of the box */
function boxed(m,W,H,w,h,d){const a=w>>1,b=h>>1,t=new Uint8Array(W*H),o=new Uint8Array(W*H);
 for(let y=0;y<H;y++){let s=0;const r=y*W,g=x=>m[r+Math.min(W-1,Math.max(0,x))];for(let x=-a;x<w-a;x++)s+=g(x);for(let x=0;x<W;x++){t[r+x]=d?s>0:s==w;s+=g(x+w-a)-g(x-a)}}
 for(let x=0;x<W;x++){let s=0;const g=y=>t[Math.min(H-1,Math.max(0,y))*W+x];for(let y=-b;y<h-b;y++)s+=g(y);for(let y=0;y<H;y++){o[y*W+x]=d?s>0:s==h;s+=g(y+h-b)-g(y-b)}}return o}
/* px: RGBA. width: metres from the left to the right end of the walls, or nothing to judge it by the outer walls */
function readPlan(px,W,H,width){const N=W*H,g=new Uint8Array(N),odd=n=>Math.max(3,Math.round(n)|1),open=(m,w,h)=>boxed(boxed(m,W,H,w,h,0),W,H,w,h,1),close=(m,w,h)=>boxed(boxed(m,W,H,w,h,1),W,H,w,h,0),mix=f=>Uint8Array.from({length:N},(_,i)=>f(i));
 /* coloured lines are notes on the plan, not walls */
 for(let i=0;i<N;i++){const[r,v,b,a]=[px[i*4],px[i*4+1],px[i*4+2],px[i*4+3]];g[i]=a<128||Math.max(r,v,b)-Math.min(r,v,b)>50?255:(r+v+b)/3}
 /* how thick the outer walls are: the usual short side of the black areas */
 const black=mix(i=>g[i]<70),across=new Uint16Array(N),hist=new Uint32Array(Math.max(W,H)+1);
 for(let y=0;y<H;y++)for(let x=0;x<W;){if(!black[y*W+x]){x++;continue}let e=x;while(e<W&&black[y*W+e])e++;across.fill(e-x,y*W+x,y*W+e);x=e}
 for(let x=0;x<W;x++)for(let y=0;y<H;){if(!black[y*W+x]){y++;continue}let e=y;while(e<H&&black[e*W+x])e++;for(let k=y;k<e;k++)hist[Math.min(across[k*W+x],e-y)]++;y=e}
 let all=0,sum=0,thick=0;hist.forEach(n=>all+=n);for(let k=hist.length-1;k>0;k--){sum+=hist[k];if(sum>=all/2){thick=k;break}}
 let left=W,right=0;const outer=thick>=5?open(black,odd(thick*.55),odd(thick*.55)):new Uint8Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(outer[y*W+x]){if(x<left)left=x;if(x>right)right=x}
 if(right<=left){left=0;right=W-1}const M=width?(right-left+1)/width:thick>=5?thick/ROOM.wall:(right-left+1)/10;
 /* letters and symbols are small pieces on their own */
 const drop=(m,big,hold)=>{const seen=new Uint8Array(N),st=new Int32Array(N);for(let i=0;i<N;i++){if(!m[i]||seen[i])continue;let n=0,k=0,x0=W,x1=0,y0=H,y1=0,keep=false;st[n++]=i;seen[i]=1;while(k<n){const p=st[k++],x=p%W,y=p/W|0;if(hold?.[p])keep=true;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(let v=-1;v<2;v++)for(let u=-1;u<2;u++){const X=x+u,Y=y+v,q=Y*W+X;if(X>=0&&Y>=0&&X<W&&Y<H&&m[q]&&!seen[q]){seen[q]=1;st[n++]=q}}}if(!keep&&Math.max(x1-x0,y1-y0)<big*M)for(k=0;k<n;k++)m[st[k]]=0}return m},dark=drop(mix(i=>g[i]<130),.5);
 const j=close(dark,odd(.1*M),odd(.1*M)),l=odd(.42*M),t=odd(.06*M),h=open(j,l,t),v=open(j,t,l),/* words whose letters touch: short, and away from the outer walls */wall=drop(mix(i=>h[i]||v[i]||outer[i]),1.4,outer);
 /* an opening is a gap between two pieces of one straight wall */
 const gaps=(m,L,no)=>{const o=new Uint8Array(N),s=odd(.38*M),k=odd(.05*M),w=odd(.23*M),q=odd(L*M);for(const f of[1,0]){const a=f?open(m,s,k):open(m,k,s),c=f?close(a,q,1):close(a,1,q),d=mix(i=>c[i]&&!a[i]&&!m[i]&&!no?.[i]),e=f?open(d,w,k):open(d,k,w);for(let i=0;i<N;i++)if(e[i])o[i]=1}return o};
 const glass=gaps(outer,2.8),door=gaps(wall,1.15,glass),/* the lines drawn across a window, or just beside it, are not a wall */by=boxed(glass,W,H,odd(.16*M),odd(.16*M),1),lab=mix(i=>outer[i]?WALL:glass[i]?GLASS:wall[i]&&!by[i]?WALL:door[i]?DOOR:0);
 /* nothing outside the building counts */
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(x<left||x>right)lab[y*W+x]=0;return{W,H,g,lab,M,left,right,ok:thick>=5}}
/* cam: x, y in plan pixels, a: direction in degrees, 0 to the right and 90 down the page, mm: lens. boxes: [x0, y0, x1, y1, height in metres]. seen: gets how much of the picture each box fills (n) and where its middle is (x), from 0 on the left to 1. Counted in the finished picture, so a box behind something does not count */
function roomView(P,cam,boxes,w,h,seen){const{W,H,lab,M}=P,f=w*cam.mm/36,o=new Uint8ClampedArray(w*h*4),d=cam.a*Math.PI/180,c=Math.cos(d),s=Math.sin(d),who=new Uint8Array(w*h),put=(x,y,r,v,b,n=0)=>{const i=(y*w+x)*4;who[y*w+x]=n;o[i]=r;o[i+1]=v;o[i+2]=b;o[i+3]=255},eye=ROOM.eye,far=Math.hypot(W,H),fl=[172,160,144],row=(up,t)=>Math.max(0,Math.min(h,Math.round(h/2-(up-eye)*M*f/t)));
 const inBox=(X,Y)=>{for(let k=0;k<boxes.length;k++){const b=boxes[k];if(X>=b[0]&&X<b[2]&&Y>=b[1]&&Y<b[3])return k}return-1};
 /* is this piece of glass in a wall that runs down the page? */
 const vert=(X,Y)=>{let a=1,b=1;while(a<M&&lab[Y*W+X+a]==GLASS)a++;while(b<M&&lab[(Y+b)*W+X]==GLASS)b++;return b>a};
 for(let x=0;x<w;x++){const u=(x-w/2+.5)/f,dx=c-s*u,dy=s+c*u,step=1/Math.hypot(1,u);
  for(let y=0;y<h;y++){if(y<h/2)put(x,y,226,226,224);else put(x,y,...fl)}
  /* what the ray meets, near to far, then painted from far to near */
  const hits=[];let in3=false,box=-1;for(let t=2;t<far;t+=step){const X=cam.x+t*dx|0,Y=cam.y+t*dy|0;if(X<0||Y<0||X>=W||Y>=H)break;const k=inBox(X,Y);if(k!=box){hits.push([k<0?6:5,t,k<0?box:k,X,Y]);box=k}const l=lab[Y*W+X];if(l==DOOR){if(!in3)hits.push([DOOR,t,0,X,Y]);in3=true}else in3=false;if(l==WALL||l==GLASS){hits.push([l,t,0,X,Y]);break}}
  for(const[k,t,n,X,Y]of hits.reverse()){const side=Math.abs(lab[Y*W+Math.min(W-1,X+3)]==lab[Y*W+Math.max(0,X-3)]?dy:dx),e=side==Math.abs(dy)?0:1,q=e?204:180,top=row(ROOM.high,t),bot=row(0,t),li=row(ROOM.door,t);
   if(k==WALL)for(let y=top;y<bot;y++)put(x,y,q,q,q);else if(k==DOOR)for(let y=top;y<li;y++)put(x,y,q,q,q);else if(k==GLASS){for(let y=top;y<li;y++)put(x,y,q,q,q);const m=(vert(X,Y)?Y:X)%(.9*M)<.06*M,e=Math.max(2,.06*M*f/t);for(let y=li;y<bot;y++)m||y<li+e||y>=bot-e?put(x,y,70,72,76):put(x,y,250,252,255)}
   else{const b=boxes[n],z=row(b[4],t),shade=q=>[128*q,126*q,124*q];if(k==5){const e2=Math.min(Math.abs(X-b[0]),Math.abs(X-b[2]))<Math.min(Math.abs(Y-b[1]),Math.abs(Y-b[3])),r=shade(e2?.92:.8);for(let y=z;y<bot;y++)put(x,y,...r,n+1)}else if(b[4]<eye){/* the top, from the back edge to the front edge that is painted next */for(let y=z;y<h;y++){const T=(eye-b[4])*M*f/(y-h/2+.5),A=cam.x+T*dx,B=cam.y+T*dy;if(A<b[0]-1||A>b[2]+1||B<b[1]-1||B>b[3]+1)break;put(x,y,...shade(1.06),n+1)}}}}}
 if(seen)boxes.forEach((b,n)=>{let k=0,sx=0;for(let i=n+1,p=0;p<who.length;p++)if(who[p]==i){k++;sx+=p%w}seen[n]={n:k/who.length,x:k?sx/k/w:0}});
 return o}
/* areas the user rubbed out of a plan, because they are not walls */
function rubbed(P,L){if(!L?.length)return P;const lab=P.lab.slice();for(const[a,b,c,d]of L)for(let y=Math.max(0,b|0);y<Math.min(P.H,d);y++)lab.fill(0,y*P.W+Math.max(0,a|0),y*P.W+Math.min(P.W,Math.ceil(c)));return{...P,lab}}
/* a first camera: in the biggest free spot, looking along its longer side */
function firstCam(P){const{W,H,lab,M,left,right}=P,free=(x,y)=>{let r=1e9;for(let k=0;k<16;k++){const a=k*Math.PI/8;let t=0;for(;t<W;t+=6){const X=x+t*Math.cos(a)|0,Y=y+t*Math.sin(a)|0;if(X<left||X>right||Y<0||Y>=H)return 0;if(lab[Y*W+X])break}if(t>=W)return 0;r=Math.min(r,t)}return r};let best=[-1,W/2,H/2];for(let y=20;y<H;y+=30)for(let x=left;x<right;x+=30){const f=lab[y*W+x]?0:free(x,y);if(f>best[0])best=[f,x,y]}const reach=a=>{let t=0;for(;t<W&&!lab[(best[2]+t*Math.sin(a)|0)*W+(best[1]+t*Math.cos(a)|0)]&&best[2]+t*Math.sin(a)<H&&best[2]+t*Math.sin(a)>0;t+=6);return t};const a=[0,90,180,270].sort((p,q)=>reach(q*Math.PI/180)-reach(p*Math.PI/180))[0];return{x:Math.round(best[1]),y:Math.round(best[2]),a,mm:20,m:0}}
