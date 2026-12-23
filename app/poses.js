/* Poses for the figures in the real place. Joints as in POSE0 (nose, neck, right shoulder elbow wrist, left shoulder elbow wrist, right hip knee ankle, left hip
   knee ankle), in metres for somebody 1.70 m tall who faces +z and stands at 0, 0; the person's right is -x. name, the words for the picture model, joints */
const POSES=(()=>{const m=([x,y,z])=>[-x,y,z],B=(nose,neck,rs,re,rw,rh,rk,ra,l={})=>[nose,neck,rs,re,rw,l.s||m(rs),l.e||m(re),l.w||m(rw),rh,rk,ra,l.h||m(rh),l.k||m(rk),l.a||m(ra)],
 N=[0,1.58,.11],K=[0,1.42,0],S=[-.19,1.4,0],H=[-.1,.92,0],G=[-.11,.5,.02],A=[-.11,.08,0];
 /* the figure stays straight and the words say how somebody stands: MiniMax H3 follows an outline closely, and a figure with a tilted hip and wide elbows got ghost shoulders */
 return{stand:['Stand','stands relaxed, the weight on one leg, the head a little tilted, the arms hanging loosely',B(N,K,S,[-.25,1.13,-.02],[-.24,.88,.06],H,G,A)],
 walk:['Walk','walks calmly, in the middle of a small step, both shoes on the floor',B(N,K,S,[-.25,1.14,.1],[-.22,.95,.27],H,[-.11,.5,-.02],[-.11,.08,-.17],{e:[.25,1.14,-.13],w:[.24,.9,-.12],k:[.1,.51,.12],a:[.1,.08,.21]})],
 run:['Run','runs, leaning forward, with one leg off the floor behind the body and bent arms',B([0,1.52,.3],[0,1.36,.16],[-.19,1.33,.14],[-.27,1.1,.34],[-.18,1.28,.52],[-.1,.9,0],[-.11,.52,-.14],[-.11,.55,-.56],{s:[.19,1.33,.14],e:[.27,1.12,-.12],w:[.25,.9,.06],k:[.1,.72,.36],a:[.1,.3,.3]})],
 work:['Work at a table','stands and works with both hands at a table or counter in front, looking down at the hands',B([0,1.52,.2],[0,1.39,.07],[-.19,1.36,.07],[-.27,1.09,.12],[-.14,1.05,.38],H,G,A,{w:[.1,1.05,.42]})],
 reach:['Reach up','stands and reaches up high with the right arm',B([0,1.6,.1],K,S,[-.23,1.62,.12],[-.18,1.9,.2],H,G,A,{e:[.25,1.13,-.02],w:[.24,.88,.06]})],
 hold:['Hold something','stands and holds something in both hands in front of the chest, looking at it',B([0,1.55,.14],K,S,[-.24,1.13,.03],[-.08,1.2,.27],H,G,A,{e:[.24,1.13,.03],w:[.07,1.16,.28]})],
 point:['Point','stands and points straight ahead with the right arm',B(N,K,S,[-.22,1.4,.28],[-.2,1.42,.54],H,G,A,{e:[.25,1.13,-.02],w:[.24,.88,.06]})],
 cheer:['Arms up','throws both arms up in the air, happy and laughing, the elbows a little bent',B([.02,1.6,.1],K,S,[-.34,1.62,.06],[-.27,1.87,.11],H,[-.12,.5,.02],[-.12,.08,-.02],{e:[.37,1.59,.05],w:[.41,1.84,.12],k:[.12,.5,.07],a:[.13,.08,.1]})],
 bend:['Bend down','bends down deeply from the hips, with the back level and the hands near the floor',B([0,.98,.62],[0,1.05,.46],[-.19,1.03,.44],[-.2,.74,.5],[-.14,.46,.56],[-.1,.88,-.08],[-.12,.5,.02],A)],
 crouch:['Crouch','crouches low on both feet, with bent knees and the bottom close to the heels, the back and the neck upright, not standing',B([0,1,.19],[0,.92,.05],[-.19,.9,.05],[-.25,.64,.18],[-.12,.48,.4],[-.1,.32,-.18],[-.2,.5,.2],[-.16,.08,-.05])],
 kneel:['Kneel','kneels on the floor on both knees, sitting back on the heels, with the hands low in front, not standing',B([0,1.12,.2],[0,.98,.08],[-.19,.96,.08],[-.24,.7,.16],[-.12,.5,.36],[-.1,.5,-.02],[-.13,.09,.1],[-.12,.08,-.33])],
 sit:['Sit on a seat','sits upright on a seat, with bent knees and the feet on the floor, not standing',B([0,1.18,.1],[0,1.02,-.02],[-.19,1,-.02],[-.24,.73,.04],[-.13,.6,.28],[-.1,.5,-.04],[-.12,.52,.4],[-.12,.08,.4])],
 floor:['Sit on the floor','sits on the floor, with the legs in front, not standing',B([0,.78,.16],[0,.63,.02],[-.19,.61,.02],[-.25,.36,.12],[-.1,.26,.38],[-.1,.11,-.06],[-.32,.16,.32],[-.06,.08,.46],{a:[.1,.08,.38]})],
 lie:['Lie down','lies on the back on the floor or a bed, stretched out, not standing',B([0,.22,-.72],[0,.13,-.58],[-.19,.13,-.56],[-.27,.12,-.28],[-.2,.18,-.02],[-.1,.13,-.06],[-.12,.16,.38],[-.12,.1,.8])]}})();
/* changing a pose by hand: a joint of J goes to T (both in the person's own measures), the bones keep their length */
const V3={sub:(a,b)=>a.map((v,i)=>v-b[i]),add:(a,b,t=1)=>a.map((v,i)=>v+b[i]*t),dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len:a=>Math.hypot(...a),unit:a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)},x:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]};
const GRIPS=[[0,'Head'],[1,'Chest'],[4,'Right hand'],[7,'Left hand'],[3,'Right elbow'],[6,'Left elbow'],[8,'Hips'],[10,'Right foot'],[13,'Left foot'],[9,'Right knee'],[12,'Left knee']];
/* shoulder a, elbow b, hand c: the hand goes to T, and the elbow stays on the side where it was */
function bendTo(a,b,c,T,m=V3.len(V3.sub(b,a)),n=V3.len(V3.sub(c,b))){const{sub,add,dot,len,unit}=V3;let d=sub(T,a),l=len(d)||1e-6;const far=Math.min(m+n-.002,Math.max(Math.abs(m-n)+.02,l)),u=unit(d);d=u.map(v=>v*far);const q=(m*m+far*far-n*n)/(2*far),h=Math.sqrt(Math.max(0,m*m-q*q));let side=sub(b,a);side=add(side,u,-dot(side,u));if(len(side)<.01)side=add([0,0,b[1]<a[1]&&a[1]<1?1:-1],u,-u[2]);side=unit(side);return[add(add(a,u,q),side,h),add(a,d)]}
/* What a body can do. p = where an elbow or knee may point to, max = how many degrees it may turn away from that; u = from shoulder to hand */
function swing(a,b,c,p,max){const{sub,add,dot,len,unit,x}=V3,u=unit(sub(c,a)),flat=v=>add(v,u,-dot(v,u)),r=flat(sub(b,a)),q=flat(p),h=len(r);if(h<.015||len(q)<.08)return b;const e=unit(r),g=unit(q),w=Math.acos(Math.max(-1,Math.min(1,dot(e,g)))),m=max*Math.PI/180;if(w<=m+1e-4)return b;let n=flat(sub(e,g.map(v=>v*dot(e,g))));n=len(n)<.01?x(u,g):unit(n);const y=add(g.map(v=>v*Math.cos(m)),n,Math.sin(m));return add(add(a,u,dot(sub(b,a),u)),y,h)}
/* a pose nobody could take, made into the nearest one that is possible. The hands and feet stay where they are whenever they can */
function human(J){const{sub,add,dot,len,unit}=V3,o=J.map(q=>[...q]),{up,f,l}=headAxes(J),mix=(...L)=>L.reduce((s,[v,t])=>add(s,v,t),[0,0,0]);
 for(const[a,b,c,s]of[[2,3,4,-1],[5,6,7,1]]){const out=l.map(v=>v*s),m=len(sub(J[b],J[a])),n=len(sub(J[c],J[b]));for(let k=0;k<4;k++){
   /* a hand below the shoulder: the elbow points down, a little out and back. A hand above it: out and to the front */
   const h=Math.max(0,Math.min(1,dot(unit(sub(o[c],o[a])),up)*1.4+.3)),pole=mix([up,-(1-h)-.1],[out,.45+.55*h],[f,.35*h-.55*(1-h)]);o[b]=swing(o[a],o[b],o[c],pole,45);
   const d=unit(sub(o[b],o[a])),t=[dot(d,up),Math.max(-.45,dot(d,out)),Math.max(-.7,dot(d,f))];if(t[1]>dot(d,out)+1e-4||t[2]>dot(d,f)+1e-4){o[b]=add(o[a],unit(mix([up,t[0]],[out,t[1]],[f,t[2]])),m);o[c]=add(o[b],unit(sub(o[c],o[b])),n)}}}
 for(const[a,b,c,s]of[[8,9,10,-1],[11,12,13,1]])o[b]=swing(o[a],o[b],o[c],mix([f,1],[l,.5*s],[up,.45]),80);
 return o}
const moveJoint=(J,i,T)=>human(pullJoint(J,i,T));
function pullJoint(J,i,T){const{sub,add,len,unit,dot,x}=V3,o=J.map(q=>[...q]),limb=[[2,3,4],[5,6,7],[8,9,10],[11,12,13]].find(l=>l.includes(i)),hip=J[8].map((v,k)=>(v+J[11][k])/2);T=[T[0],Math.max(i==10||i==13?.06:.08,T[1]),T[2]];
 if(i==1){const a=unit(sub(J[1],hip)),b=unit(sub(T,hip)),ax=x(a,b),s=len(ax),c=dot(a,b);if(s<1e-4)return o;const k=unit(ax);for(let n=0;n<8;n++){const v=sub(J[n],hip),kv=dot(k,v),w=x(k,v);o[n]=add(hip,v.map((q,m)=>q*c+w[m]*s+k[m]*kv*(1-c)))}return o}
 if(i==8){const d=sub(T,J[8]);for(let n=0;n<14;n++)if(![9,10,12,13].includes(n))o[n]=add(J[n],d);for(const[a,b,c]of[[8,9,10],[11,12,13]])[o[b],o[c]]=bendTo(o[a],J[b],J[c],J[c],len(sub(J[b],J[a])),len(sub(J[c],J[b])));return o}
 const[a,b,c]=limb;if(i==c)[o[b],o[c]]=bendTo(J[a],J[b],J[c],T);else{o[b]=add(J[a],unit(sub(T,J[a])),len(sub(J[b],J[a])));o[c]=add(J[c],sub(o[b],J[b]))}return o}
/* the head on its neck: az = degrees to the person's left of where the chest points, el = degrees up from there (45 looks straight ahead) */
function headAxes(J){const{sub,unit,x}=V3,hip=J[8].map((v,k)=>(v+J[11][k])/2),up=unit(sub(J[1],hip)),f=unit(x(sub(J[5],J[2]),up));return{up,f,l:unit(x(up,f))}}
function headOf(J){const{sub,dot}=V3,{up,f,l}=headAxes(J),v=sub(J[0],J[1]),a=dot(v,l),b=dot(v,f);return{az:Math.hypot(a,b)<.02?0:Math.atan2(a,b)*180/Math.PI,el:Math.atan2(dot(v,up),Math.hypot(a,b))*180/Math.PI}}
function turnHead(J,az,el){const{sub,add,len}=V3,{up,f,l}=headAxes(J),n=len(sub(J[0],J[1])),a=Math.max(-85,Math.min(85,az))*Math.PI/180,e=Math.max(0,Math.min(80,el))*Math.PI/180,o=J.map(q=>[...q]);o[0]=add(add(add(J[1],up,n*Math.sin(e)),f,n*Math.cos(e)*Math.cos(a)),l,n*Math.cos(e)*Math.sin(a));return o}
/* a pose in words, read from its joints. Without them the picture model lets people stand up again */
function poseWords(J){const hip=(J[8][1]+J[11][1])/2,knee=(J[9][1]+J[12][1])/2,foot=(J[10][1]+J[13][1])/2,lean=(J[1][1]-hip)/(V3.len(V3.sub(J[1],J[8].map((v,k)=>(v+J[11][k])/2)))||1),up=[[4,'right'],[7,'left']].filter(([i])=>J[i][1]>J[1][1]+.12).map(x=>x[1]),
 b=hip<.4&&lean<.4?'lies stretched out, not standing':hip<.25?'sits on the floor, not standing':hip<.68?knee<.2?'kneels on the floor, not standing':hip<knee+.06&&foot<knee-.2&&V3.len([J[10][0]-J[8][0],0,J[10][2]-J[8][2]])<.3?'crouches low with bent knees, not standing':'sits with bent knees, not standing':lean<.7?'bends down from the hips':Math.abs(J[10][1]-J[13][1])>.2?'stands on one leg':'stands';return b+(up.length?`, with ${up.length>1?'both arms':`the ${up[0]} arm`} raised`:'')}
/* joints of a figure in the room of a picture, as the person's own measures: {j, h, t} */
function ownJoints(j){const t=Math.atan2(j[2][2]-j[5][2],j[5][0]-j[2][0]),s=Math.sin(-t),o=Math.cos(-t),c=[(j[8][0]+j[11][0])/2,Math.min(...j.map(q=>q[1])),(j[8][2]+j[11][2])/2],bone=(a,b)=>V3.len(V3.sub(j[a],j[b])),L=bone(1,8)+(bone(8,9)+bone(9,10)+bone(11,12)+bone(12,13))/2,k=1.36/(L||1.36);return j.map(q=>{const x=q[0]-c[0],z=q[2]-c[2];return[(x*o+z*s)*k,(q[1]-c[1])*k+.08,(z*o-x*s)*k].map(v=>+v.toFixed(3))})}
/* what the arms of a pose set by hand do, in words. A picture model takes a bent grey arm for a thing when nobody tells it. on(i) = how the arm of hand i is called */
function armWords(J,on){const{sub,dot,len,unit}=V3,{up,f,l}=headAxes(J),H=dot(sub(J[1],J[8].map((v,k)=>(v+J[11][k])/2)),up)||.5,both=len(sub(J[4],J[7]))<.45*H,
 high=v=>v>1.45*H?'above the head':v>1.12*H?'at the height of the face':v>.95*H?'just below the chin':v>.62*H?'in front of the chest':v>.25*H?'in front of the belly':'at the height of the hips',hip=J[8].map((v,k)=>(v+J[11][k])/2),at=c=>dot(sub(J[c],hip),up);
 const arm=([a,b,c,s])=>{const u=unit(sub(J[b],J[a])),w=unit(sub(J[c],J[b])),bent=Math.acos(Math.max(-1,Math.min(1,dot(u,w))))*180/Math.PI,d=unit(sub(J[c],J[a])),out=dot(sub(J[c],hip),l)*s;
  if(bent<35)return dot(d,up)<-.88?'':`${on(c)} is ${dot(d,up)>.6?'stretched up':dot(d,f)>.6?'stretched to the front':dot(d,f)<-.6?'stretched back':'held a little away from the body'}`;
  return `${on(c)} is bent at the elbow, with the hand ${out>.75*H?high(at(c)).replace(/in front of the (chest|belly)/,'beside the body, at the height of the $1'):dot(sub(J[c],hip),f)<-.1*H?'behind the back':high(at(c))}`};
 if(both&&dot(sub(J[4],hip),f)>.1*H)return `both arms are bent and the two hands are close together, ${high((at(4)+at(7))/2)}`;
 return[arm([2,3,4,-1]),arm([5,6,7,1])].filter(Boolean).join(', and ')}
