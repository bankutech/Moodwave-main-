const test = require('node:test');
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');

function tone(name,hz) {
  const buffer = Buffer.alloc(32044);
  buffer.write('RIFF'); buffer.writeUInt32LE(32036,4); buffer.write('WAVEfmt ',8);
  buffer.writeUInt32LE(16,16); buffer.writeUInt16LE(1,20); buffer.writeUInt16LE(1,22);
  buffer.writeUInt32LE(8000,24); buffer.writeUInt32LE(8000,28); buffer.writeUInt16LE(1,32);
  buffer.writeUInt16LE(8,34); buffer.write('data',36); buffer.writeUInt32LE(32000,40);
  for(let i=44;i<buffer.length;i++) buffer[i]=128+Math.round(35*Math.sin(i*hz*Math.PI/4000));
  return {name:name+'.wav',mimeType:'audio/wav',buffer};
}

test('isolated local imports, mood sorting, favorites and offline playback', {
  skip:!process.env.MW_PERSONAL_BROWSER, timeout:90000
},async t=>{
  const server = require('../server/app').listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const url = 'http://127.0.0.1:'+server.address().port;
  const browser = await chromium.launch({channel:process.env.MW_PERSONAL_BROWSER});
  t.after(()=>browser.close());
  const errors = [], leaks = [];
  for(const [width,height,name,hz] of [[390,844,'PrivateA',320],[1440,900,'PrivateB',540],[768,1024,'PrivateC',660],[320,568,'PrivateD',220],[844,390,'PrivateE',880]]) {
    const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:.65});
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    context.on('request',req=>{
      if (req.method()!=='GET'||/Private[A-E]|\/api\//.test(req.url())) leaks.push(req.url());
    });
    await page.goto(url+'/player.html');
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.click('#openPersonal');
    assert.equal(await page.locator('#personal article').count(),0);
    const sample = tone(name,hz);
    await page.setInputFiles('#localFile',[sample,{...sample,name:'Renamed.wav'},tone(name+'Extra',hz+58)]);
    await page.getByText(/2 added · 1 duplicates/).waitFor();
    await page.fill('#librarySearch','extra');
    assert.equal(await page.locator('article').count(),1);
    await page.fill('#librarySearch','');
    const row = page.locator('article').filter({hasText:name+'Extra'});
    await row.locator('select').selectOption('Chill');
    await page.locator('#personal select').first().selectOption('Chill');
    assert.equal(await page.locator('article strong').first().textContent(),name+'Extra');
    await row.getByText('♡ Save').click();
    page.once('dialog',dialog=>dialog.accept('Exercises'));
    await row.getByText('Playlists').click();
    await page.click('[data-view=Playlists]');
    assert.equal(await page.locator('article').count(),1);
    if(process.env.MW_SHOTS) await page.screenshot({path:process.env.MW_SHOTS+'local'+width+'.png'});
    await page.getByText('Load',{exact:true}).click();
    await page.click('#queueToggle');
    assert.equal(await page.locator('#queueList button').count(),1);
    await page.click('#queueClose');
    await context.setOffline(true);
    await page.reload();
    await page.click('#openPersonal');
    await page.click('[data-view=Favorites]');
    assert.equal(await page.locator('article strong').textContent(),name+'Extra');
    await page.getByText('Load',{exact:true}).click();
    assert.equal(await page.evaluate(()=>document.querySelector('audio').paused),true);
    await page.waitForFunction(()=>document.querySelector('#timeDuration').textContent==='0:04');
    await page.locator('#volSlider').press('Home');
    await page.click('#muteBtn');
    assert.ok(await page.evaluate(()=>!document.querySelector('audio').muted && document.querySelector('audio').volume>0));
    await page.click('#cdToggle');
    await page.waitForFunction(()=>document.querySelector('audio').currentTime>0.1);
    await page.click('#cdToggle');
    assert.equal(await page.locator('body').getAttribute('data-mood'),'Chill');
    await page.click('#queueToggle');
    assert.equal(await page.locator('#queueList button').count(),2);
    await page.click('#queueClose');
    await page.waitForSelector('#queueDrawer.open',{state:'detached'});
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))));
    if(process.env.MW_SHOTS) await page.screenshot({fullPage:true,path:process.env.MW_SHOTS+'offline'+width+'.png'});
    await context.close();
  }
  assert.deepEqual(leaks,[]);
  assert.deepEqual(errors,[]);
});
