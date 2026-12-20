/* Product, stock and invoice calculations. Used by the UI and the local demo. */
(function (root) {
  "use strict";
  const today = () => {const fields=Object.fromEntries(new Intl.DateTimeFormat("en",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).map(x=>[x.type,x.value]));return fields.year+"-"+fields.month+"-"+fields.day;};
  const round = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const number = n => n == null ? "—" : new Intl.NumberFormat("en-IN", {maximumFractionDigits:3}).format(n);
  const money = n => n == null ? "—" : new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(n);
  const bankFields = [["accountName","Account holder name",120],["bankName","Bank name",120],["accountNumber","Account number",40],["ifsc","IFSC code",20],["branch","Branch",100],["upi","UPI ID (optional)",120]];
  const defaults = {store:"The Kalakriti",address:"",gstin:"",phone:"",low:5,dead:90,...Object.fromEntries(bankFields.map(([key])=>[key,""]))};
  function nextInvoiceNumber(invoices){let max=0n;for(const i of invoices){const match=/^INV-(\d+)$/i.exec(String(i.number??"").trim());if(match){const n=BigInt(match[1]);if(n>max)max=n}}return "INV-"+String(max+1n).padStart(2,"0");}
  const invoiceNumbers=s=>[...s.invoices,...(s.voidedInvoices||[]).filter(i=>!i.numberReleased),...(s.voidedInvoiceNumbers||[]).map(number=>({number}))];
  const allInvoiceProducts=s=>[...s.invoices,...(s.voidedInvoices||[]),...(s.invoiceAudit||[]).map(a=>a.before)];
  const empty = () => ({revision:0,settings:{...defaults,logoKey:""},products:[],purchases:[],voidedPurchases:[],invoices:[],voidedInvoices:[],invoiceAudit:[]});
  const stockRound=n=>Number(Number(n).toFixed(6));
  function packBalance(stock,pack){if(stock==null||!Number.isFinite(Number(stock))||!pack||stock<0)return null;const normalized=stockRound(stock),packs=Math.floor(normalized/Number(pack));return {packs,loose:stockRound(normalized-packs*Number(pack))}}
  function packText(stock,pack){const v=packBalance(stock,pack);return v?number(v.packs)+" pk + "+number(v.loose)+" loose":"—";}
  function validLogo(src){return typeof src==="string"&&src.length<=350000&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src)}
  const uid = () => typeof crypto!=="undefined"&&crypto.randomUUID ? crypto.randomUUID() : String(Date.now())+"-"+Math.random().toString(36).slice(2);
  const fail = msg => { throw new Error(msg); };
  const text = (x,max=300) => String(x??"").trim().slice(0,max);
  const value = (x,label,nullable=true,whole=false) => {
    if(x===""||x==null){if(nullable)return null;fail(label+" is required.");}
    const n=Number(x); if(!Number.isFinite(n)||n<0||n>1e10||(whole&&!Number.isInteger(n))) fail("Invalid "+label+"."); return n;
  };
  function date(x){const s=text(x,10); if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s||s>today()) fail("Enter a valid date, not in the future.");return s}
  function stats(p,s) {
    const movements=s.purchases.filter(x=>x.productId===p.id);
    const lines=s.invoices.flatMap(i=>i.lines.filter(l=>l.productId===p.id).map(l=>({date:i.date,qty:l.baseQty})));
    const sales=lines.reduce((a,b)=>a+Number(b.qty),0), latest=lines.map(l=>l.date).sort().at(-1)||"";
    const stock=p.opening===null?null:stockRound(Number(p.opening)+movements.reduce((a,x)=>a+Number(x.qty),0)-sales);
    const base=latest||p.openingDate, age=base?Math.max(0,Math.floor((Date.parse(today())-Date.parse(base))/86400000)):null;
    const low=stock!==null&&stock<(p.reorder??s.settings.low), dead=stock!==null&&stock>0&&age!==null&&age>=s.settings.dead;
    const remark=!p.pack||!p.unit?"Confirm unit / pack":stock===null?"Count opening stock":stock<0?"Check stock":stock===0?"Out of stock":low&&dead?"Low / dead stock":low?"Low qty":dead?"Dead stock":"In stock";
    return {stock,sales,latest,age,low,dead,remark};
  }
  function rate(p,channel,basis) {
    const projected=(channel==="Wholesale"?"wholesale":"retail")+(basis==="Pack"?"Pack":"Unit");
    if(Object.hasOwn(p,projected))return p[projected];
    const markup=channel==="Wholesale"?p.wholesaleMarkup:p.retailMarkup;
    return p.cost==null||!p.pack||markup==null?null:round(p.cost*(1+markup/100)/(basis==="Pack"?1:p.pack));
  }
  function normalizeProduct(x,allowIncomplete=false) {
    const p={id:text(x.id,100)||uid(),code:text(x.code,65),supplierCode:text(x.supplierCode,65),supplierName:text(x.supplierName,200),name:text(x.name,200),unit:text(x.unit,30),pack:value(x.pack,"pack size",allowIncomplete,true),cost:value(x.cost,"purchase cost"),retailMarkup:value(x.retailMarkup,"retail markup"),wholesaleMarkup:value(x.wholesaleMarkup,"wholesale markup"),hsn:text(x.hsn,20),reorder:value(x.reorder,"low stock threshold"),opening:value(x.opening,"opening stock"),openingDate:"",gst:value(x.gst,"GST rate")};
    if(!p.code||!p.name||(!allowIncomplete&&!p.unit)||p.pack!==null&&(p.pack<1||p.pack>100000))fail("Product name, unique code, stock unit and valid pack size are required.");
    if(p.opening!==null){p.openingDate=date(x.openingDate);if(p.unit.toUpperCase()!=="KG"&&!Number.isInteger(p.opening))fail("Opening stock must be whole units, except KG.");}
    if(p.gst!=null&&p.gst>100)fail("GST must be between 0 and 100.");
    return p;
  }
  function correctStock(s,p,target,reason,allowSame=false){
    if(!p||!p.pack||p.opening==null||!p.unit)fail("Confirm opening stock and pack size in Edit product first.");
    const q=value(target,"actual stock count",false,p.unit.toUpperCase()!=="KG");
    if(q!==stockRound(q))fail("Enter stock with up to 6 decimal places.");
    const before=stats(p,s).stock,qty=stockRound(q-before);
    if(!qty){if(allowSame)return;fail("The stock count is already correct.");}
    const {packs,loose}=packBalance(Math.abs(qty),p.pack);
    s.purchases.push({id:uid(),productId:p.id,date:today(),supplier:"",kind:"Stock correction",packs,loose,qty,cost:null,notes:reason,stockBefore:before,stockAfter:q});
  }
  function apply(current,action,payload) {
    const s=structuredClone(current);
    if(action==="import") {
      if(s.products.length||s.purchases.length||invoiceNumbers(s).length)fail("Import is allowed only into a new, empty inventory.");
      if(!Array.isArray(payload)||payload.length<1||payload.length>3000)fail("Select a valid product JSON file (1–3000 products).");
      s.products=payload.map(x=>normalizeProduct(x,true));
      if(new Set(s.products.map(p=>p.code.toLowerCase())).size!==s.products.length||new Set(s.products.map(p=>p.id)).size!==s.products.length)fail("Imported products contain duplicate codes or IDs.");
    } else if(action==="product"){
      const old=s.products.find(p=>p.id===payload.id), p=normalizeProduct(payload);
      if(s.products.some(x=>x.id!==p.id&&x.code.toLowerCase()===p.code.toLowerCase()))fail("Product code already exists.");
      const used=old&&([...s.purchases,...(s.voidedPurchases||[])].some(x=>x.productId===p.id)||allInvoiceProducts(s).some(i=>i.lines.some(l=>l.productId===p.id)));
      if(used&&(old.pack!==p.pack||old.unit!==p.unit||old.opening!==p.opening||old.openingDate!==p.openingDate))fail("After transactions, use stock adjustments; unit, pack and opening stock are locked.");
      if(old)s.products=s.products.map(x=>x.id===p.id?p:x);else s.products.push(p);
      if(Object.hasOwn(payload,"currentStock")){if(!old)fail("Set opening quantity for a new product.");correctStock(s,p,payload.currentStock,"Physical stock count from product editor",true);}
    } else if(action==="purchase"){
      const x=payload,p=s.products.find(p=>p.id===x.productId);if(!p||!p.pack||p.opening===null)fail("Count opening stock and confirm the pack size first.");
      const kind=text(x.kind,20),packs=value(x.packs,"packs",false,true),loose=value(x.loose,"loose units",false,p.unit.toUpperCase()!=="KG"),amount=packs*p.pack+loose,d=date(x.date);
      if(!["Purchase","Add stock","Remove stock","Supplier return"].includes(kind)||amount<=0||d<p.openingDate)fail("Enter valid movement and date.");
      const qty=["Remove stock","Supplier return"].includes(kind)?-amount:amount,cost=value(x.cost,"cost per pack"),supplier=text(x.supplier,200);
      if(["Purchase","Supplier return"].includes(kind)&&!supplier)fail("Enter supplier name for this purchase or supplier return.");
      if(stats(p,s).stock+qty<0)fail("Insufficient stock for this movement.");
      s.purchases.push({id:uid(),productId:p.id,date:d,supplier,kind,packs,loose,qty,cost,notes:text(x.notes,500)});
      if(kind==="Purchase"&&x.updateCost&&cost!==null)p.cost=cost;
    } else if(action==="stock-set"){
      const p=s.products.find(p=>p.id===payload.productId),reason=text(payload.reason,500);
      if(!reason)fail("Enter a stock correction reason.");
      correctStock(s,p,payload.target,reason);
    } else if(action==="purchase-void"){
      const mv=s.purchases.find(m=>m.id===payload.id),reason=text(payload.reason,500);
      if(!mv||!reason)fail("Select a stock movement and enter its deletion reason.");
      const p=s.products.find(p=>p.id===mv.productId);
      if(!p||stockRound(stats(p,s).stock-Number(mv.qty))<0)fail("Cannot delete this movement because available stock would become negative. Correct the related sale or stock count first.");
      s.purchases=s.purchases.filter(m=>m.id!==mv.id);
      s.voidedPurchases=[...(s.voidedPurchases||[]),{...mv,voidedAt:new Date().toISOString(),voidReason:reason}];
    } else if(action==="purchase-cost"){
      const m=s.purchases.find(x=>x.id===payload.id&&x.kind==="Purchase");if(!m)fail("Purchase not found.");
      m.cost=value(payload.cost,"cost per pack",false);if(payload.updateCost){const p=s.products.find(x=>x.id===m.productId);if(p)p.cost=m.cost;}
    } else if(action==="invoice-void"){
      const i=s.invoices.find(i=>i.id===payload.id),reason=text(payload.reason,500);if(!i||!reason)fail("Select an invoice and enter a cancellation reason.");
      s.voidedInvoices=[...(s.voidedInvoices||[]),{...i,voidedAt:new Date().toISOString(),voidReason:reason,numberReleased:payload.releaseNumber===true}];s.invoices=s.invoices.filter(v=>v.id!==i.id);
    } else if(action==="invoice-release"){
      const i=(s.voidedInvoices||[]).find(i=>i.id===payload.id);
      if(!payload.confirmUnissued||!i||i.numberReleased)fail("Confirm this invoice was never issued or reported and its number is reserved.");
      i.numberReleased=true;i.numberReleasedAt=new Date().toISOString();
    } else if(action==="invoice-clear"){
      s.voidedInvoices=(s.voidedInvoices||[]).map(i=>i.clearedAt?i:{...i,clearedAt:new Date().toISOString()});
    } else if(action==="bank-settings"){
      for(const [key,,limit] of bankFields)s.settings[key]=text(payload[key],limit);
    } else if(action==="invoice"||action==="invoice-edit"){
      const prior=action==="invoice-edit"?s.invoices.find(i=>i.id===payload.id):null,originalInvoices=s.invoices,reason=text(payload.reason,500);
      if(action==="invoice-edit"&&(!prior||!reason))fail("Select an invoice and enter a revision reason.");
      if(prior){if(prior.number!==text(payload.number,65))fail("Saved invoice numbers cannot be changed.");s.invoices=s.invoices.filter(i=>i.id!==prior.id);}
      const store=prior?.store??s.settings;
      const x=payload,number=text(x.number,65),party=text(x.party,200),d=date(x.date),taxMode=text(x.taxMode,25);
      if(!number||!party||!store.address)fail("Enter invoice no., party and your store address in Settings.");
      if(invoiceNumbers(s).some(i=>i.number.toLowerCase()===number.toLowerCase()))fail("Invoice number already exists.");
      if(!["No GST","CGST + SGST","IGST"].includes(taxMode)||taxMode!=="No GST"&&!store.gstin)fail("Set valid GST treatment and store GSTIN.");
      if(!Array.isArray(x.lines)||!x.lines.length||x.lines.length>50)fail("Add 1–50 items.");
      const requested={};const lines=x.lines.map(l=>{
        const p=s.products.find(p=>p.id===l.productId);if(!p||!p.pack||p.opening===null||d<p.openingDate)fail("Confirm opening stock for selected product.");
        const channel=l.channel,basis=l.basis;if(!["Retail","Wholesale"].includes(channel)||!["Unit","Pack"].includes(basis))fail("Select retail/wholesale and unit/pack.");
        const qty=value(l.qty,"quantity",false,basis==="Pack"||p.unit.toUpperCase()!=="KG"),baseQty=qty*(basis==="Pack"?p.pack:1);
        if(!qty)fail("Enter positive quantity.");requested[p.id]=(requested[p.id]||0)+baseQty;if(requested[p.id]>stats(p,s).stock+1e-8)fail("Insufficient stock: "+p.name);
        const r=value(l.override,"rate")??rate(p,channel,basis),gst=taxMode==="No GST"?0:value(l.gst,"GST rate")??p.gst;
        if(r==null||gst==null||gst>100)fail("Set selling rate and GST for "+p.name);
        const taxable=round(qty*r),tax=round(taxable*gst/100);
        const prev=prior&&l.originalLine!==""&&l.originalLine!=null?prior.lines[Number(l.originalLine)]:null,matched=prev&&prev.productId===p.id&&prev.channel===channel&&prev.basis===basis;
        return {productId:p.id,code:matched?prev.code:p.code,name:matched?prev.name:p.name,hsn:matched?prev.hsn:p.hsn,unit:matched?prev.unit:p.unit,channel,basis,qty,baseQty,unitCost:matched?prev.unitCost:p.cost==null?null:p.cost/p.pack,rate:r,gst,taxable,tax,total:round(taxable+tax)};
      });
      const bill={id:prior?.id||uid(),number,party,date:d,address:text(x.address,400),gstin:text(x.gstin,30),phone:text(x.phone,40),taxMode,lines,store:{...store},taxable:round(lines.reduce((a,l)=>a+l.taxable,0)),tax:round(lines.reduce((a,l)=>a+l.tax,0)),total:round(lines.reduce((a,l)=>a+l.total,0))};
      if(prior){bill.updatedAt=new Date().toISOString();s.invoices=originalInvoices.map(i=>i.id===prior.id?bill:i);s.invoiceAudit=[...(s.invoiceAudit||[]),{invoiceId:prior.id,before:prior,reason,changedAt:bill.updatedAt}];}else s.invoices.push(bill);
    } else if(action==="settings"){
      const x=payload;const oldSettings=s.settings;s.settings={store:text(x.store,120),address:text(x.address,500),gstin:text(x.gstin,30),phone:text(x.phone,40),low:value(x.low,"low limit",false),dead:value(x.dead,"dead stock days",false,true)};if(!s.settings.store||s.settings.dead<1)fail("Enter store name and positive dead stock days.");for(const [key,,limit] of bankFields)s.settings[key]=text(Object.hasOwn(x,key)?x[key]:oldSettings[key],limit);
      s.settings.logoKey=oldSettings.logoKey||"";if(Object.hasOwn(x,"logoImage")){if(x.logoImage==="")s.settings.logoKey="";else{if(!validLogo(x.logoImage))fail("Choose a valid PNG, JPG or WebP logo under 250 KB.");s.settings.logoKey="__logo__:"+uid();s.photos={...(s.photos||{}),[s.settings.logoKey]:x.logoImage};}}
    } else fail("Invalid action.");
    s.revision++;return s;
  }
  const normalizeName=x=>String(x??"").trim().replace(/\s+/g," ").toLowerCase();
  function customers(s){
    const found=new Map();
    for(const i of [...s.invoices].reverse()){
      const name=normalizeName(i.party);if(!name)continue;
      const gst=normalizeName(i.gstin),phone=String(i.phone??"").replace(/[^0-9+]/g,""),address=normalizeName(i.address);
      const identity=gst?"gst:"+gst:phone?"phone:"+phone:"address:"+address;
      const key=JSON.stringify([name,identity]);
      if(!found.has(key))found.set(key,{key,party:i.party,address:i.address||"",gstin:i.gstin||"",phone:i.phone||"",date:i.date});
    }
    return [...found.values()].sort((a,b)=>a.party.localeCompare(b.party));
  }
  function suppliers(s){
    const list=new Map();
    const add=(name,kind,id)=>{
      const label=String(name??"").trim();if(!label)return;
      const key=normalizeName(label);if(!list.has(key))list.set(key,{key,name:label,products:new Set(),movements:[]});
      const x=list.get(key);if(kind==="product")x.products.add(id);else x.movements.push(id);
    };
    s.products.forEach(p=>add(p.supplierName,"product",p.id));
    s.purchases.forEach(m=>add(m.supplier,"movement",m.id));
    return [...list.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  root.Calc={today,round,number,money,defaults,bankFields,nextInvoiceNumber,invoiceNumbers,allInvoiceProducts,packText,packBalance,stockRound,validLogo,empty,stats,rate,apply,normalizeProduct,normalizeName,customers,suppliers};
})(typeof window!=="undefined"?window:globalThis);
