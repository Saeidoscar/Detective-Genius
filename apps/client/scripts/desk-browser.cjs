const {chromium}=require('playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({...(process.env.DG_CHROME ? {executablePath:process.env.DG_CHROME} : {channel:'chrome'}),args:['--no-sandbox']})
 try {
 fs.mkdirSync('screens',{recursive:true})
 if(process.env.DG_TEST_URL) {
  const api=process.env.DG_TEST_URL+'/api/v1/'
  for(const [language,name] of [['fa','سایه‌های شهر'],['en','Midnight Express']]){
    const guest=await fetch(api+'auth/guest',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json())
    const result=await fetch(api+'desk/create',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+guest.accessToken},body:JSON.stringify({name,language,listed:true,capacity:6})})
    assert.equal(result.status,200)
  }
 }
 for(const lang of ['en','fa']){
 const words=JSON.parse(fs.readFileSync('src/i18n/locales/'+lang+'.json'))
 for(const width of [360,768,1280]){
  const page=await browser.newPage({viewport:{width,height:850},locale:lang,serviceWorkers:'block'})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(lang=>{
   localStorage.setItem('dg:language',lang)
   localStorage.setItem('dg:v2:onboarding','1')
   localStorage.setItem('dg:v2:setup','1')
   localStorage.setItem('dg:v2:profile',JSON.stringify({nickname:'Inspector',avatarId:'vera'}))
  },lang)
  await page.goto(process.env.DG_TEST_URL||'http://localhost:4173')
  async function capture(name){
   await page.evaluate(()=>document.fonts.ready)
   await page.waitForTimeout(380)
   const file='screens/'+lang+'-'+width+'-'+name+'.png'
   await page.screenshot({path:file,fullPage:true})
   if(width===360 && name==='directory'){
    await page.evaluate(()=>window.scrollTo(0,0))
    const preview=await page.screenshot({type:'jpeg',quality:42})
    for(let i=0;i<preview.length;i+=6000) console.log('PREVIEW-'+lang+' '+preview.subarray(i,i+6000).toString('base64'))
   }
   const result=await page.evaluate(()=>[document.documentElement.dir,document.documentElement.scrollWidth])
   console.log(file,result)
   assert.equal(result[0],lang==='fa'?'rtl':'ltr')
   assert.ok(result[1]<=width)
   assert.deepEqual(errors,[])
  }
  const action=key=>page.getByRole('button',{name:words[key],exact:true}).first().click()
  await page.getByText(words.home_mode_online_cta,{exact:true}).first().waitFor()
  await capture('home')
  await page.locator('.tour').click()
  await page.locator('.p-board').click()
  assert.equal(await page.locator('.roles button').count(),4)
  for(let n=0;n<4;n++){
    await page.locator('.inks button').nth(n).click()
    await page.locator('.photo').nth(n).click()
  }
  assert.equal(await page.locator('.pinboard line').count(),4)
  await capture('theories')
  await page.locator('.office-panel header button').click()
  await page.locator('.office-head button').first().click()
  await action('home_mode_online_cta')
  await page.locator('.dg-station').waitFor()
  if(process.env.DG_TEST_URL) {
    assert.ok((await page.locator('.dg-station').innerText()).includes(process.env.DG_TEST_URL))
  }
  await page.locator('[aria-labelledby=online-public-heading] button[aria-expanded]').click()
  await page.locator(process.env.DG_TEST_URL ? '.dg-entry' : '.dg-register p,.dg-entry').first().waitFor()
  if(process.env.DG_TEST_URL) assert.equal(await page.locator('.dg-entry').count(),2)
  await capture('directory')
  await page.locator('#online-room-name').fill(lang==='fa'?'پرونده شب':'Night watch')
  await page.locator('.dg-file input[type=radio]').first().check()
  await capture('create')
  if(process.env.DG_TEST_URL){
   await action('online_create')
   await page.getByTestId('online-room-code').waitFor()
   await page.locator('.salon-seat[data-seat="3"]').click()
   await page.locator('.salon-seat[data-seat="3"][data-mine=true]').waitFor()
   await capture('waiting')
   await action('online_leave')
   await page.locator('dialog').getByText(words.desk_cancel).click()
   await action('online_leave')
   await page.locator('dialog').getByText(words.online_leave).click()
   await page.locator('.dg-station').waitFor({state:'detached'})
  }
  if(process.env.DG_TEST_URL && width===360) {
    await page.getByText(words.home_mode_online_cta,{exact:true}).first().waitFor()
    await action('home_mode_online_cta')
    await page.locator('[aria-labelledby=online-public-heading] button[aria-expanded]').click()
    await page.locator('.dg-entry').filter({hasText:lang==='fa'?'سایه‌های شهر':'Midnight Express'}).click()
    await page.getByTestId('online-room-code').waitFor()
    await capture('public-join')
    await action('online_leave')
    await page.locator('dialog').getByText(words.online_leave).click()
    await page.getByText(words.home_mode_online_cta,{exact:true}).first().waitFor()
  }
  await page.close()
 }
 }
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
