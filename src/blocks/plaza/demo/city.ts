/** The city has one logical space for streets, homes, stores and meetings.
 * Geometry is loaded in 50m chunks; names are distinct from map addresses.
 * A public preview has example names, NOT user-owned/persisted data. */
export const CITY_SIZE=500
export const CHUNK=50
export type SpaceId=string
export type Space={id:SpaceId;name:string;address:string;x:number;z:number;kind:'home'|'store';w:number;d:number;front:1|-1;color:number;roof:number}
const shopNames=['햇살 베이커리','한강 과일가게','나무 아래 카페','서울 꽃집','정다운 옷가게','우리 동네 식당','작은 책방','온기 찻집','동네 공방','푸른 정원']
export const central:Space[]=[
 {id:'1-1',name:'햇살 베이커리',address:'1-1',x:-15,z:-6,w:10,d:9,front:1,kind:'store',color:0xe6c09a,roof:0xb66d43},
 {id:'1-2',name:'한강 과일가게',address:'1-2',x:15,z:-6,w:10,d:9,front:1,kind:'store',color:0xe7c59d,roof:0x477b86},
 {id:'1-3',name:'나무 아래 카페',address:'1-3',x:-16,z:13,w:10,d:9,front:-1,kind:'store',color:0xd5c3a4,roof:0x61816a},
 {id:'1-4',name:'서울 꽃집',address:'1-4',x:16,z:13,w:10,d:9,front:-1,kind:'store',color:0xe3cbb9,roof:0x587783},
 {id:'1-5',name:'햇살이 드는 집',address:'1-5',x:-15,z:-19,w:9,d:9,front:1,kind:'home',color:0xc4cdb1,roof:0x668e95},
 {id:'1-6',name:'한강이 보이는 집',address:'1-6',x:15,z:-19,w:9,d:9,front:1,kind:'home',color:0xe7cab2,roof:0xaa7665},
]
export function chunkAt(x:number,z:number):[number,number]{return [Math.floor((x+CHUNK/2)/CHUNK),Math.floor((z+CHUNK/2)/CHUNK)]}
export function chunkSpaces(i:number,j:number):Space[]{
 if(i===0&&j===0)return central
 if(j===-1)return [] // river and bridge
 const n=(i+5)*11+j+5+2
 return [-1,1].flatMap((sx,a)=>[-1,1].map((sz,b)=>{
  const index=a*2+b;const isHome=((i+j+index)%3===0);const address=n+'-'+(index+1)
  return {id:address,name:isHome?'정원집 '+address:shopNames[Math.abs(n+index)%shopNames.length],address,x:i*CHUNK+sx*14,z:j*CHUNK+sz*13,w:10,d:10,front:(sz<0?1:-1) as 1|-1,kind:isHome?'home':'store',color:[0xe6c09a,0xc4cdb1,0xe7cab2,0xd5c3a4][Math.abs(n+index)%4],roof:[0xb66d43,0x477b86,0x6c8b75][Math.abs(n+index)%3]}
 }))
}
export function allSpaces(){const a:Space[]=[];for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++)a.push(...chunkSpaces(i,j).filter(s=>Math.abs(s.x)<CITY_SIZE/2&&Math.abs(s.z)<CITY_SIZE/2));return a}
