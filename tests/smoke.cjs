const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { serveTaipeiStatus } = require('./health.cjs');
(async () => {
  const browser = await chromium.launch({headless:true, ...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})});
  const page = await browser.newPage({serviceWorkers:'block', viewport:{width:390,height:844}, timezoneId:'America/Los_Angeles'});
  const errors=[]; page.on('pageerror', e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('tpe-trash-favs','broken json'));
  const serveLocalFile = async route => {
    const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
    const file = require('node:path').join(__dirname, '..', pathname.endsWith('/') ? pathname + 'index.html' : pathname);
    await route.fulfill({path:file});
  };
  const useLocalData = async target => {
    if (process.env.TEST_URL) return;
    await target.route('http://localhost/**', serveLocalFile);
    await serveTaipeiStatus(target);
  };
  await useLocalData(page);
  // Sister site data (New Taipei) is served from fixtures, never the live site.
  await page.route('https://ntpc-trash-countdown.sectools.tw/**', route => {
    const p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p === '/data/geo.json') return route.fulfill({json:[{name:'板橋區',lon:121.4627,lat:25.0136}]});
    if (p === '/data/板橋區.json') return route.fulfill({json:{stops:[['測試路1號','測試里','20:00',121.4627,25.0136,'0110111','0110111','0110111','A1路線']]}});
    return route.fulfill({status:404,body:''});
  });
  await page.goto(process.env.TEST_URL || 'http://localhost/');
  assert(await page.evaluate(() => Math.abs(tpeNow().getTime() - Date.now() - 8 * 3600000) < 1000));
  await page.selectOption('#city','大安區');
  await page.locator('button.stop-item').first().waitFor();
  // Exercise policy denial with a real browser Permissions-Policy response header.
  await page.route('http://localhost/policy', async r => r.fulfill({path:require('node:path').join(__dirname,'../index.html'),headers:{'Permissions-Policy':'geolocation=()'}}));
  const original = page.url();
  await page.goto('http://localhost/policy');
  await page.selectOption('#city','大安區');
  await page.locator('button.stop-item').first().waitFor();
  await page.click('#geoBtn');
  assert.match(await page.locator('#geoMessage').innerText(), /安全設定暫未開放定位/);
  await page.getByRole('button',{name:'改用手動查詢'}).click();
  assert(await page.locator('#q').evaluate(e=>e===document.activeElement));
  await page.goto(original);
  await page.selectOption('#city','大安區');
  await page.locator('button.stop-item').first().waitFor();
  for (const code of [1,2,3]) {
    await page.evaluate(code=>{navigator.geolocation.getCurrentPosition=(_,fail)=>fail({code,message:'English error'});},code);
    await page.click('#geoBtn');
    const message=await page.locator('#geoMessage').innerText();
    assert(!message.includes('English error'));
    assert.match(message, /權限|無法取得位置|逾時/);
    assert(await page.locator('#geoBtn').isEnabled());
  }
  await page.evaluate(()=>{navigator.geolocation.getCurrentPosition=success=>success({coords:{latitude:25.026,longitude:121.543}});});
  // Geolocation no longer needs a district: start from an empty selection.
  await page.selectOption('#city','');
  await page.click('#geoBtn');
  await page.locator('#status',{hasText:'離你最近'}).waitFor();
  assert.equal(await page.locator('button.stop-item').count(),20);
  assert.equal(await page.locator('#city').inputValue(),'大安區', 'district is filled in from the nearest stop');
  assert.notEqual(await page.locator('#village').inputValue(),'', 'village is filled in from the nearest stop');
  await page.locator('button.stop-item').first().click();
  await page.locator('.result').waitFor();
  assert.equal(await page.locator('#city').inputValue(),'大安區');
  // Located in New Taipei: link to this site's own New Taipei page, deep-linked to the nearest stop there.
  await page.evaluate(()=>{navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:25.0136,longitude:121.4627}});});
  await page.click('#geoBtn');
  await page.locator('#geoMessage a.jump').waitFor({timeout:60000});
  assert.match(await page.locator('#geoMessage').innerText(), /新北市板橋區/);
  const ntpcHref = await page.locator('#geoMessage a.jump').getAttribute('href');
  assert.match(ntpcHref, /^new-taipei\/#/, 'stays on this site');
  const [ntpcDistrict, ntpcVillage, ...ntpcKeyParts] = decodeURIComponent(ntpcHref.split('#')[1]).split('~');
  const ntpcKey = ntpcKeyParts.join('~');
  const ntpcRows = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../data/tw/new-taipei.json'),'utf8')).stops;
  assert(ntpcRows.some(s => s[1] === ntpcDistrict && (s[10] || '') === ntpcVillage &&
    [s[0], s[2], s[8], s[10], s[5], s[6], s[7], s[9], s[3], s[4]].join('|') === ntpcKey), 'deep link matches a New Taipei stop');
  await page.getByRole('button',{name:'繼續看台北的清運點'}).click();
  assert(await page.locator('#geoMessage').isHidden());
  await page.locator('button.stop-item').first().click();
  await page.locator('.result').waitFor();
  assert.equal(await page.locator('button.stop-item').count(),20, 'nearest list is kept after choosing a stop');
  assert.match(await page.locator('.today-box').innerText(), /可以丟/);
  await page.getByRole('button',{name:'加入常用',exact:true}).click();
  assert.equal(await page.locator('.fav-item').count(),1);
  assert.match(await page.locator('.fav-next').innerText(), /還有|天後|已過|表定停靠中/);
  page.once('dialog', d => d.accept('家'));
  await page.getByRole('button',{name:/重新命名/}).click();
  assert.match(await page.locator('.fav-name').innerText(), /家/);
  // Google Calendar link carries a weekly recurrence in Taipei time.
  const gcal = await page.locator('a.gcal').first().getAttribute('href');
  assert.match(gcal, /calendar\.google\.com/);
  assert.match(decodeURIComponent(gcal), /recur=RRULE:FREQ=WEEKLY;BYDAY=MO,TU,TH,FR,SA/);
  assert.match(gcal, /ctz=Asia%2FTaipei/);
  // Grace period: a run that was due 3 minutes ago is still shown as on its way.
  assert(await page.evaluate(() => {
    const t = new Date(tpeNow().getTime() - 3 * 60000);
    const hm = `${String(t.getUTCHours()).padStart(2,'0')}:${String(t.getUTCMinutes()).padStart(2,'0')}`;
    const n = describeNext(['x','v',hm,0,0,'1111111','1111111','1111111','r']);
    return n.passed && n.passedMin >= 3 && n.passedMin <= 4 && n.soon;
  }));
  // Search normalization: Chinese numerals, 臺/台, full-width digits.
  assert.equal(await page.evaluate(() => normalize('臺北市中山北路二段１２號')), '台北市中山北路2段12號');
  assert.equal(await page.evaluate(() => normalize('一百零五巷')), '105巷');
  const cal=page.getByRole('button',{name:'加入日曆（每週提醒）'});
  await cal.focus(); await page.waitForTimeout(1200);
  assert(await cal.evaluate(e=>e===document.activeElement));
  const downloadICS=async()=>{const p=page.waitForEvent('download'); await cal.click(); return require('node:fs').readFileSync(await (await p).path(),'utf8');};
  let content=await downloadICS();
  assert(content.includes('TZID=Asia/Taipei'));
  assert(content.includes('TRIGGER:-PT10M'));
  assert.equal((content.match(/BEGIN:VEVENT/g)||[]).length,3);
  for(const line of content.split('\r\n')) assert(Buffer.byteLength(line)<=75);
  // Reminder preferences: lead time and which collection types.
  await page.locator('.cal-opts summary').click();
  await page.selectOption('#calLead','30');
  await page.locator('[data-type="f"]').uncheck();
  content=await downloadICS();
  assert(content.includes('TRIGGER:-PT30M'));
  assert.equal((content.match(/BEGIN:VEVENT/g)||[]).length,2);
  await page.locator('[data-type="f"]').check();
  await page.selectOption('#calLead','10');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // Keep-page-open alert: fires a toast when the run is within the lead time.
  await page.getByRole('button',{name:'開著本頁時提醒'}).click();
  await page.getByRole('button',{name:'取消本頁提醒'}).waitFor();
  await page.evaluate(()=>{window._describeNext=describeNext; window.describeNext=()=>({t:new Date(Date.now()+3e5),diff:3e5,passed:false,passedMin:1,soon:true});});
  await page.locator('#toast',{hasText:'分鐘後到'}).waitFor();
  await page.evaluate(()=>{window.describeNext=window._describeNext;});
  await page.locator('#toast button').click();
  assert.match(await page.title(), /台北倒垃圾/);
  // Offline banner.
  await page.context().setOffline(true);
  await page.locator('#offline').waitFor();
  await page.context().setOffline(false);
  assert(await page.locator('#offline').isHidden());
  await page.selectOption('#city','');
  assert.equal(await page.locator('.result').count(),0);
  assert(await page.locator('#q').isEnabled());
  // Citywide search without picking a district.
  await page.fill('#q','復興南路');
  await page.locator('#status',{hasText:'全台北市找到'}).waitFor();
  assert((await page.locator('button.stop-item').count())>0);
  await page.locator('button.stop-item').first().click();
  await page.locator('.result').waitFor();
  assert.notEqual(await page.locator('#city').inputValue(),'');
  await page.evaluate(()=>cityCache.clear());
  await page.route('**/data/' + encodeURIComponent('信義區') + '.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await page.selectOption('#city','信義區');
  await page.getByRole('button',{name:'重新載入',exact:true}).waitFor();
  await page.unroute('**/data/' + encodeURIComponent('信義區') + '.json');
  await page.getByRole('button',{name:'重新載入',exact:true}).click();
  await page.locator('button.stop-item').first().waitFor();
  await page.selectOption('#city','中山區');
  await page.locator('button.stop-item').first().waitFor();
  await page.fill('#q','中山北路一段');
  assert((await page.locator('button.stop-item').count())>0, 'Chinese numeral road section matches');
  // Same address with several runs is one list item and offers the other slots.
  await page.fill('#q','中山北路1段35號');
  assert.equal(await page.locator('button.stop-item').count(),1);
  await page.locator('button.stop-item').first().click();
  assert.equal(await page.locator('.slot').count(),2);
  await page.locator('.slot').nth(1).click();
  assert.match(await page.locator('.route').innerText(), /21:51/);
  await page.fill('#q','不存在的清運地點');
  assert.equal(await page.locator('button.stop-item').count(),0);
  assert.deepEqual(errors,[]);
  await page.fill('#q','');
  await page.screenshot({path:'/tmp/trash-mobile.png',fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('button.stop-item').first().click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.screenshot({path:'/tmp/trash-desktop.png',fullPage:true});
  // Static district/village pages deep-link into the app with a selected stop.
  await page.goto('http://localhost/' + encodeURIComponent('大安區') + '/');
  assert.match(await page.locator('h1').innerText(), /大安區垃圾車時間/);
  assert(await page.locator('#filter').isVisible());
  await page.locator('.links a').first().click();
  assert.match(await page.locator('h1').innerText(), /大安區.+里垃圾車時間/);
  assert(await page.locator('#today').isVisible());
  assert.match(await page.locator('#today').innerText(), /今天/);
  await page.fill('#filter','不存在的清運地點');
  assert.equal(await page.locator('tbody tr:visible').count(),0);
  assert(await page.locator('#filterEmpty').isVisible());
  await page.fill('#filter','');
  const stopName = await page.locator('tbody tr td').nth(1).innerText();
  await page.locator('tbody a').first().click();
  await page.locator('.result').waitFor();
  assert((await page.locator('.sname').innerText()).includes(stopName));
  // Street litter bin page: warning, district/keyword filter, nearest bins from the user's location.
  await page.goto('http://localhost/' + encodeURIComponent('行人清潔箱') + '/');
  assert.match(await page.locator('.warn').innerText(), /只能丟隨手小垃圾/);
  assert((await page.locator('tr[data-k="bin"]').count()) > 300);
  await page.selectOption('#binDistrict','大安區');
  assert.equal(await page.locator('.bin-district:visible').count(),1);
  await page.fill('#binFilter','不存在的地點');
  assert(await page.locator('#binEmpty').isVisible());
  await page.fill('#binFilter','');
  await page.selectOption('#binDistrict','');
  await page.evaluate(()=>{navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:25.0478,longitude:121.517}});});
  await page.click('#binGeo');
  assert.equal(await page.locator('#binNearest li').count(),10);
  assert.match(await page.locator('#binNearest li').first().innerText(), /公尺|公里/);
  // Clothing donation bin page: same tool, organisation shown in results; rows without usable coordinates navigate by address.
  await page.goto('http://localhost/' + encodeURIComponent('舊衣回收箱') + '/');
  assert((await page.locator('tr[data-k="bin"]').count()) > 1000);
  const noCoordRows = page.locator('tr[data-k="bin"]:not([data-lon])');
  if (await noCoordRows.count()) assert.match(await noCoordRows.first().locator('a').last().getAttribute('href'), /maps\/search\/\?api=1&query=/);
  await page.selectOption('#binDistrict','大安區');
  assert.equal(await page.locator('.bin-district:visible').count(),1);
  await page.fill('#binFilter','不存在的地點');
  assert(await page.locator('#binEmpty').isVisible());
  await page.fill('#binFilter','');
  await page.selectOption('#binDistrict','');
  await page.evaluate(()=>{navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:25.0478,longitude:121.517}});});
  await page.click('#binGeo');
  assert.equal(await page.locator('#binNearest li').count(),10);
  assert.match(await page.locator('#binStatus').innerText(), /舊衣回收箱/);
  assert.match(await page.locator('#binNearest li small').first().innerText(), /・.+/, 'organisation shown');
  // Daily status is shown only after checking the published district files.
  await page.goto('http://localhost/' + encodeURIComponent('今天有垃圾車嗎') + '/');
  await page.locator('#today').waitFor();
  assert(await page.locator('#unavailable').isHidden());
  assert(await page.locator('#tomorrow').isVisible());
  assert.equal(await page.locator('table.week tr.now').count(),1);
  // Translated pages: static text at build time, dynamic text through t(); data stays shared.
  for (const [lang, h1, cal] of [['en','next truck','Add to calendar'],['vi','xe rác đến','Thêm vào lịch'],['id','truk sampah tiba','Tambah ke kalender']]) {
    await page.goto(`http://localhost/${lang}/`);
    assert.equal(await page.getAttribute('html','lang'), lang);
    assert.match(await page.locator('h1').innerText(), new RegExp(h1));
    await page.selectOption('#city','大安區');
    await page.locator('button.stop-item').first().click();
    await page.locator('.result').waitFor();
    assert.match(await page.locator('.btn.cal').innerText(), new RegExp(cal));
    for (const sel of ['.next-label','.today-box b','.detail-nav','.quick-actions','.btns','.cal-opts','.legend','.sub'])
      assert(!/[\u4e00-\u9fff]/.test(await page.locator(sel).innerText()), `${lang} ${sel} has untranslated text`);
  }
  assert.deepEqual(errors,[]);
  const timing = await browser.newPage({ serviceWorkers: 'block', timezoneId: 'America/Los_Angeles' });
  await useLocalData(timing);
  // Tuesday 23:50 in Taipei. Tuesday's extended-hour pickup takes place on Wednesday.
  await timing.clock.setFixedTime(new Date('2026-12-01T15:50:00Z'));
  await timing.goto(process.env.TEST_URL || 'http://localhost/');
  await timing.selectOption('#city', '士林區');
  await timing.locator('button.stop-item').first().waitFor();
  await timing.getByRole('checkbox', { name: '按下次收運排序' }).check();
  const nextPickup = timing.locator('button.stop-item').first();
  assert.match(await nextPickup.innerText(), /文林路113號前[\s\S]*表定停靠中[\s\S]*23:50–00:10/);
  await nextPickup.click();
  assert.equal(await timing.locator('.next-label').innerText(), '距表定離站');
  assert.match(await timing.locator('.big').innerText(), /20 分/);
  const following = timing.locator('button.stop-item').nth(1);
  assert.match(await following.innerText(), /文林路16號對面[\s\S]*明天[\s\S]*00:11–00:13/);
  await following.click();
  assert.match(await timing.locator('.today-box').innerText(), /明天 00:11[\s\S]*立體類/);
  const midnightCalendar = new URL(await timing.locator('a.gcal').first().getAttribute('href'));
  assert.equal(midnightCalendar.searchParams.get('dates'), '20261202T001100/20261202T001300');
  assert.equal(midnightCalendar.searchParams.get('recur'), 'RRULE:FREQ=WEEKLY;BYDAY=TU,WE,FR,SA,SU');
  const midnightDownload = timing.waitForEvent('download');
  await timing.locator('.btn.cal').click();
  const midnightICS = require('node:fs').readFileSync(await (await midnightDownload).path(), 'utf8');
  assert.match(midnightICS, /DTSTART;TZID=Asia\/Taipei:20261202T001100\r\n/);
  assert.match(midnightICS, /DTEND;TZID=Asia\/Taipei:20261202T001300\r\n/);
  assert.match(midnightICS, /RRULE:FREQ=WEEKLY;BYDAY=TU,WE,FR,SA,SU\r\n/);
  await timing.evaluate(() => {
    navigator.geolocation.getCurrentPosition = success => { window.completeGeo = success; };
  });
  await timing.click('#geoBtn');
  await timing.fill('#q', '文林路16號');
  await timing.evaluate(() => window.completeGeo({ coords: { latitude: 25.026, longitude: 121.543 } }));
  assert.equal(await timing.locator('#q').inputValue(), '文林路16號');
  assert.equal(await timing.locator('#city').inputValue(), '士林區');
  const oldKey = '臺北市士林區文林路16號對面|23:59|文林-2 第3車';
  await timing.evaluate(key => {
    localStorage.setItem('tpe-trash-favs', JSON.stringify([
      { city: '士林區', village: '義信里', name: '文林路16號對面', stopKey: key }
    ]));
  }, oldKey);
  await timing.goto(new URL('#' + encodeURIComponent(`士林區~義信里~${oldKey}`), timing.url()).href);
  await timing.reload();
  await timing.getByRole('button', { name: '移除常用', exact: true }).waitFor();
  assert.equal(await timing.locator('.fav-time').innerText(), '00:11–00:13');
  assert.match(await timing.locator('.fav-change').innerText(), /23:59.*24:11/);
  await timing.selectOption('#city', '');
  await timing.fill('#q', '大安區 安和路2段69巷2號');
  await timing.locator('button.stop-item', { hasText: '安和路2段69巷2號' }).waitFor();
  const oldVillage = new URL('內湖區/瑞元里/', process.env.TEST_URL || 'http://localhost/');
  await timing.goto(oldVillage.href);
  await timing.locator('h1', { hasText: '內湖區湖元里垃圾車時間' }).waitFor();
  await timing.close();
  // LINE in-app browser gets a hint to reopen in the system browser.
  const line = await browser.newPage({serviceWorkers:'block', userAgent:'Mozilla/5.0 (iPhone) AppleWebKit Mobile Line/14.0.0'});
  await useLocalData(line);
  await line.goto((process.env.TEST_URL || 'http://localhost/') + '#' + encodeURIComponent('大安區'));
  await line.locator('button.stop-item').first().click();
  assert.match(await line.locator('.inapp a').getAttribute('href'), /openExternalBrowser=1/);
  await browser.close(); console.log('PASS: translated pages, today page, citywide search, page alert, tab title, offline banner, static today/filter, mobile layout, citywide geolocation, grouped stops, grace period, normalized search, fav countdown/rename, reminder options, Google Calendar, LINE hint, static district pages, selection, storage recovery, favorites, stable focus, calendar, empty district, retry and search');
})().catch(e=>{console.error(e);process.exit(1)});
