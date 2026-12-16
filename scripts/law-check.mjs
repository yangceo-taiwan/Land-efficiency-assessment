// 每月法規查核：讀取各法規頁面的「修正日期」，與上次紀錄比對，結果寫入 data/reviews.json。
// 由 .github/workflows/law-check.yml 每月 1 日執行，也可在 GitHub 的 Actions 頁手動執行。
// 只偵測「有沒有修正」，不自動改寫資料庫內容；有異動時標示「待查」，由人工核對條文後再更新。
import fs from 'node:fs'
const laws=[
 ['U','都市計畫法','https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0070001'],
 ['R','區域計畫法','https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0070030'],
 ['N','國土計畫法','https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0070230'],
 ['F','非都市土地使用管制規則','https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0060013'],
 ['T','都市計畫法臺南市施行細則','https://law01.tainan.gov.tw/glrsnewsout/LawContent.aspx?id=GL000655'],
 ['B','臺南市農業區、保護區審查要點','https://law01.tainan.gov.tw/GLRSNEWSOUT/LawContent.aspx?id=GL000316'],
 // 農業部網站擋 GitHub 主機，改讀全國法規資料庫的同一部法規
 ['G','申請農業用地作農業設施容許使用審查辦法','https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=M0020022']
]
const read=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return d}}
const state=read('data/law-state.json',{}),reviews=read('data/reviews.json',[])
const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'})
async function amended(url){
 for(let i=0;i<3;i++){
  try{
   const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (HomeGo monthly law check)'},signal:AbortSignal.timeout(30000)})
   if(!r.ok)throw Error('HTTP '+r.status)
   const t=(await r.text()).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ')
   const m=t.match(/修正日期\s*[：:]?\s*民國\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/)||t.match(/(?:公布日期|公發布日|發布日期)\s*[：:]?\s*民國\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日/)
   if(m)return m.slice(1,4).map(Number).join('.')
   throw Error('找不到修正日期')
  }catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,3000*(i+1)))}
 }
}
const changes=[],failed=[],checked=[]
for(const [id,name,url] of laws){
 try{
  const date=await amended(url)
  if(state[id]&&state[id]!==date)changes.push({source:id,status:'待查',note:name+'修正日期由民國 '+state[id]+' 變更為民國 '+date+'，請查閱修正條文，確認是否影響用途、強度、轉軌或費用判斷。',effective:'民國 '+date})
  state[id]=date;checked.push(name+' '+date)
 }catch(e){failed.push(name);console.error(id,e.message)}
}
const first=!Object.keys(read('data/law-state.json',{})).length
const status=changes.length?'有異動待查':failed.length?'部分無法讀取（待查）':first?'建立基準':'無異動'
const summary=first&&!failed.length?'首次建立 '+checked.length+' 部法規的修正日期基準（'+checked.join('、')+'），下月起自動比對。':changes.length?'本月發現 '+changes.length+' 部法規有修正，請逐一核對條文後更新資料庫。':failed.length?'已查 '+checked.length+' 部法規無異動；'+failed.join('、')+' 本月無法讀取，請手動查核。':'已查 '+checked.length+' 部法規，修正日期與上次查核相同（'+checked.join('、')+'）。'
const entry={checked:today,status,summary,changes}
const next=[entry,...reviews.filter(r=>r.checked!==today)].slice(0,36)
fs.mkdirSync('data',{recursive:true})
fs.writeFileSync('data/law-state.json',JSON.stringify(state,null,1)+'\n')
fs.writeFileSync('data/reviews.json',JSON.stringify(next,null,1)+'\n')
console.log(status,'|',summary)
