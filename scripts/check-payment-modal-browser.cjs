const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
 for(const mobile of [false,true]){
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000}});
 const user={id:6,role:'User',buildingMember:true,currentBuildingId:7,firstName:'Test',lastName:'Resident'};
 await context.addInitScript(user=>{localStorage.setItem('oikio.language','en');localStorage.setItem('currentUser',JSON.stringify(user));localStorage.setItem('token','test-token');localStorage.setItem('buildingId','7');},user);
 let remaining=17,fail=false;const writes=[];
 const preview=()=>({statementId:23,apartmentId:10,code:'NOV-26',month:'2026-11',buildingName:'Athena',apartment:'A1',issueDate:'2026-11-01',dueDate:'2026-11-30',totalAmount:100,paidAmount:100-remaining,remainingAmount:remaining,payable:remaining>0,onlineAvailable:false,managerName:'Test Manager',managerPhone:'2101234567',managerEmail:'manager@example.test',charges:[{id:1,category:'COMMON',description:'Cleaning',amount:100,paid:100-remaining,remaining}]});
 await context.route('**/api/**',route=>{
 const r=route.request(),p=new URL(r.url()).pathname;
 if(r.method()!=='GET')writes.push(r.method()+' '+p);
 if(p.endsWith('/payments/preview')){if(fail){fail=false;return route.fulfill({status:500,contentType:'application/json',body:'{}'});}return route.fulfill({json:preview()});}
 let body=[];
 if(p.endsWith('/auth/me'))body=user;
 if(p.endsWith('/dashboard/user')||p.endsWith('/statement-mini-chart'))body=null;
 if(p.endsWith('/dashboard/user/statements'))body=[{statementId:23,apartmentId:10,code:'NOV-26',month:'2026-11',totalForApartment:100,paidAmount:83,remainingAmount:17,isPaid:false}];
 return route.fulfill({json:body});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4303/dashboard/default');
 const open=async()=>{await page.locator('.actions-card').getByRole('button',{name:'Payment',exact:true}).click();await expect(page.locator('.payment-summary')).toBeVisible();};
 await open();const modal=page.locator('app-payment-modal'),amount=modal.getByRole('spinbutton'),next=modal.getByRole('button',{name:'Payment instructions',exact:true});
 await expect(amount).toHaveValue('17');await expect(modal.locator('input[value="online"]')).toBeDisabled();
 await modal.getByRole('button',{name:'Other amount',exact:true}).click();
 for(const invalid of ['0','18','5.001']){await amount.fill(invalid);await expect(next).toBeDisabled();}
 await amount.fill('5');await next.click();await expect(modal.locator('.cash-instructions')).toContainText('Test Manager');await expect(modal.locator('.selected-amount')).toContainText('5.00');
 await modal.getByRole('button',{name:'Back',exact:true}).click();await amount.fill('17');remaining=10;await next.click();await expect(modal.getByRole('alert')).toContainText('The balance changed');await expect(next).toBeDisabled();
 await modal.getByRole('button',{name:'Full amount',exact:true}).click();await expect(amount).toHaveValue('10');
 const overflow=await modal.evaluate(e=>e.scrollWidth>e.clientWidth);assert.equal(overflow,false,'Modal horizontal overflow');
 await page.screenshot({path:'tmp/payment-modal-'+(mobile?'mobile':'desktop')+'.png',fullPage:true});
 await modal.getByRole('button',{name:'Close',exact:true}).last().click();await expect(modal).toHaveCount(0);
 remaining=0;await open();await expect(modal.locator('.paid-state')).toBeVisible();await expect(modal.getByRole('spinbutton')).toHaveCount(0);await modal.getByRole('button',{name:'Close',exact:true}).last().click();
 remaining=17;fail=true;await page.locator('.actions-card').getByRole('button',{name:'Payment',exact:true}).click();await expect(modal.getByRole('alert')).toBeVisible();await modal.getByRole('button',{name:'Retry',exact:true}).click();await expect(modal.getByRole('spinbutton')).toHaveValue('17');
 assert.deepEqual(writes,[],'Opening/closing cash instructions must never write a payment');assert.deepEqual(errors,[],'Runtime errors');
 console.log('PASS '+(mobile?'mobile':'desktop')+': authoritative balance, partial amount, validation, balance change, paid, retry, no financial writes');await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
