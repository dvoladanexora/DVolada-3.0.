const {_electron:electron}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'nexpunto-ui-'));
(async()=>{
 let app=await electron.launch({executablePath:require('electron'),args:['--headless','--ozone-platform=headless','--disable-gpu','--no-sandbox','.'],env:{...process.env,NODE_ENV:'test',NEXPUNTO_TEST_DATA:root}});
 let page=await app.firstWindow(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.stack);}); const cdp=await page.context().newCDPSession(page);await cdp.send('Runtime.enable');cdp.on('Runtime.exceptionThrown',e=>console.log('EXCEPTION',JSON.stringify(e.exceptionDetails))); 
 await page.locator('#name').fill('Gerardo');await page.locator('#password').fill('prueba123');await page.locator('#repeat').fill('prueba123');await page.locator('#enter').click();await page.waitForURL('**/index.html');
 await page.waitForFunction(()=>typeof desktopShowDialog==='function');
 assert.equal(await page.evaluate(()=>db.demo),false);
 assert.equal(await page.evaluate(()=>db.products.length),0);
 assert.equal(await page.evaluate(()=>DvoladaAndroid.localAccount()),JSON.stringify({name:'Gerardo',role:'admin',permissions:[]}));
 for(const id of await page.evaluate(()=>navs.map(n=>n[0]).concat(['nube','actualizaciones','suscripcion','alertas']))){console.log('NAV',id);await page.evaluate(id=>go(id),id);assert.ok(await page.locator('#main').innerText());}
 await page.evaluate(()=>{go('productos');openProduct();});
 await page.locator('#modalform [name=name]').fill('Arroz de prueba');await page.locator('#modalform [name=code]').fill('7501234567893');await page.locator('#modalform [name=cost]').fill('10');await page.locator('#modalform [name=price]').fill('20');await page.locator('#modalform [name=stock]').fill('10');await page.locator('#modalform button[type=submit]').click();
 assert.equal(await page.evaluate(()=>db.products.length),1);
 await page.evaluate(()=>{go('caja');openCash();});await page.locator('#desktopOverlay [name=password]').fill('prueba123');await page.locator('#desktopOverlay [name=amount]').fill('100');await page.locator('#desktopOverlay button[type=submit]').click();await page.waitForFunction(()=>!!db.cash.find(c=>!c.closed));
 assert.equal(await page.evaluate(()=>cashCalc(cashCurrent()).expected),100);
 await page.evaluate(()=>{go('ventas');addCart(db.products[0].id);checkout();});
 console.log('checkout fields',await page.locator('#modalform').innerText());
 await page.locator('#modalform [name=method]').selectOption('Efectivo');await page.locator('#modalform [name=received]').fill('50');await page.locator('#modalform button[type=submit]').click();assert.equal(await page.evaluate(()=>db.sales.length),1);assert.equal(await page.evaluate(()=>db.products[0].stock),9);assert.equal(await page.evaluate(()=>cashCalc(cashCurrent()).expected),120);

 await page.evaluate(()=>{closeModal();go('ventas');});
 await page.locator('body').click({position:{x:700,y:100}});await page.keyboard.type('7501234567893',{delay:5});await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>cart.length),1);await page.evaluate(()=>{cart=[];closeModal();go('caja');closeCash();});
 await page.locator('#modalform [name=den_b100]').fill('1');await page.locator('#modalform [name=den_b20]').fill('1');await page.locator('#modalform button[type=submit]').click();await page.locator('#desktopOverlay [name=password]').fill('prueba123');await page.locator('#desktopOverlay button[type=submit]').click();await page.waitForFunction(()=>!cashCurrent());assert.equal(await page.evaluate(()=>db.cash[0].diff),0);assert.equal(await page.evaluate(()=>db.cash[0].counted),120);
 const scan=await page.evaluate(async()=>{let m=new ZXing.QRCodeWriter().encode('NEXPUNTO-TEST-123',ZXing.BarcodeFormat.QR_CODE,250,250,new Map()),c=document.createElement('canvas');c.width=m.getWidth();c.height=m.getHeight();let ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#000';for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(m.get(x,y))ctx.fillRect(x,y,1,1);return new BarcodeDetector().detect(c);});assert.equal(scan[0].rawValue,'NEXPUNTO-TEST-123');
 await page.screenshot({path:path.join(root,'cash-closed.png')});
 await app.close();
 app=await electron.launch({executablePath:require('electron'),args:['--headless','--ozone-platform=headless','--disable-gpu','--no-sandbox','.'],env:{...process.env,NODE_ENV:'test',NEXPUNTO_TEST_DATA:root}});page=await app.firstWindow();await page.locator('#name').fill('Gerardo');await page.locator('#password').fill('prueba123');await page.locator('#enter').click();await page.waitForURL('**/index.html');assert.equal(await page.evaluate(()=>db.sales.length),1);assert.equal(await page.evaluate(()=>db.products[0].stock),9);assert.equal(await page.evaluate(()=>db.cash[0].counted),120);

 console.log('ERRORS',errors);assert.deepEqual(errors,[]);
 console.log('UI phase 1 passed. Test data:',root);
 await app.close();
})().catch(error=>{console.error(error);process.exit(1)});
