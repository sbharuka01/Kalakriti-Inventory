/* Main screens. Edit labels, tables and forms here. */
"use strict";
const $=s=>document.querySelector(s),app=$("#app"),modal=$("#modal");
const {today,round,money,number,stats,rate}=Calc;
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const field=(label,html,wide=false)=>'<label class="field'+(wide?' wide':'')+'"><span>'+esc(label)+'</span>'+html+'</label>';
const input=(name,value="",type="text",extra="")=>'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value??"")+'" '+extra+'>';
const select=(name,options,value,extra="")=>'<select name="'+esc(name)+'" '+extra+'>'+options.map(o=>{const [v,l]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(v)+'" '+(v===value?"selected":"")+'>'+esc(l)+'</option>'}).join("")+'</select>';
const btn=(label,action,cls="",extra="")=>'<button type="button" class="button '+cls+'" data-action="'+action+'" '+extra+'>'+esc(label)+'</button>';
const pill=v=>'<span class="pill '+(/in stock|available/i.test(v)&&!/^unavailable$/i.test(v)?"good":/out of stock|dead stock|unavailable|negative/i.test(v)?"bad":"warn")+'">'+esc(v)+'</span>';
const sorted=()=>[...state.products].sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}));
const dropdown=(name,id,extra="")=>select(name,[["","Select product…"],...sorted().map(p=>[p.id,p.code+" · "+p.name])],id,extra);
const table=(head,rows)=>'<div class="table-scroll"><table><thead><tr>'+head.map(v=>'<th>'+esc(v)+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table>'+(!rows.length?'<div class="empty">No records found.</div>':'')+'</div>';
const row=cells=>'<tr>'+cells.map(x=>'<td>'+x+'</td>').join("")+'</tr>';
const heading=(title,description,actions="")=>'<div class="page-heading"><div><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p></div>'+actions+'</div>';
const formData=f=>Object.fromEntries(new FormData(f).entries());
const nl=()=>({productId:"",channel:"Retail",basis:"Unit",qty:"1",override:"",gst:""});
const newInvoice=()=>({number:"",date:today(),party:"",address:"",gstin:"",phone:"",taxMode:"No GST",lines:[nl()]});
let state=null,tab="Dashboard",busy=false,search="",filter="All statuses",page=0,salesView="Summary",draft=newInvoice(),message="",error="",user=null;
const owner=()=>state?.role==="owner"||DB.isDemo();
const tabs=()=>owner()?["Dashboard","Inventory","New invoice","Products & opening","Purchases","Suppliers","Sales","Customers","Settings","Team & access","My account"]:["Dashboard","New invoice","Inventory","Purchases","Sales","Customers","My account"];
const tabIcons={"Dashboard":"▦","Inventory":"▤","New invoice":"+","Products & opening":"▧","Purchases":"↳","Suppliers":"◇","Sales":"▥","Customers":"◉","Settings":"⚙","Team & access":"♙","My account":"○"};
const logo='<span class="brandmark"><img src="assets/logo.png" alt="The Kalakriti logo"></span>';
const photoFor=p=>{const src=state?.photos?.[p?.id];return typeof src==="string"&&/^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src)?src:""};
const thumb=p=>photoFor(p)?'<button type="button" class="product-thumb" data-action="show-photo" data-id="'+esc(p.id)+'" aria-label="Enlarge '+esc(p.name)+' photo"><img loading="lazy" src="'+photoFor(p)+'" alt=""></button>':'<span class="product-placeholder" aria-label="No product photo">—</span>';
const custRows=()=>Calc.customers(state);
const ensureTab=()=>{if(!tabs().includes(tab))tab="Dashboard"};
let teamData=[];
let supplierFilter="all",purchaseSupplierFilter="all",lastPartyName="",appliedCustomerKey="";
const supplierNames=()=>Calc.suppliers(state);
const supplierInput=(name,v="",extra="")=>input(name,v,"text",'list="supplier-options" placeholder="Type or choose a supplier" '+extra)+
 '<datalist id="supplier-options">'+supplierNames().map(s=>'<option value="'+esc(s.name)+'"></option>').join("")+'</datalist>';
const supplierOptions=()=>[["all","All suppliers"],["unassigned","Not assigned"],...supplierNames().map(s=>["s:"+s.key,s.name])];
function supplierMatches(value,filter){return filter==="all"||(filter==="unassigned"?!String(value||"").trim():("s:"+Calc.normalizeName(value))===filter)}
function movementTable(xs){
 const heads=["Date","Product / SKU","Type","Packs","Loose units","Net units","Supplier",...(owner()?["Cost/pack","Remarks",""] : [])];
 return table(heads,[...xs].reverse().map(x=>{
 const p=state.products.find(p=>p.id===x.productId);
 return row([esc(x.date),p?prodCell(p):esc(x.productId),esc(x.kind),number(x.packs),number(x.loose),number(x.qty)+" "+esc(p?.unit||""),esc(x.supplier||"Not assigned"),...(owner()?[money(x.cost),esc(x.notes),x.kind==="Purchase"?btn(x.cost==null?"Add cost":"Edit cost","purchase-cost","compact",'data-id="'+esc(x.id)+'"'):""]:[])]);
 }));
}
function customerResults(){
 const f=$("#invoice-form");if(!f)return;
 const q=Calc.normalizeName(f.querySelector("[name=party]").value),box=$("#customer-suggestions");
 if(!q){box.innerHTML="";return}
 const candidates=Calc.customers(state).filter(c=>Calc.normalizeName([c.party,c.phone,c.gstin].join(" ")).includes(q));
 if(appliedCustomerKey&&candidates.some(c=>c.key===appliedCustomerKey&&Calc.normalizeName(c.party)===q)){box.innerHTML='<small class="customer-success">Saved customer details loaded. Edit if needed.</small>';return}
 if(!candidates.length){box.innerHTML='<small class="muted">New customer — enter details once.</small>';return}
 box.innerHTML='<div class="customer-results" aria-label="Saved customers">'+candidates.slice(0,12).map(c=>'<button type="button" data-action="choose-customer" data-key="'+esc(c.key)+'"><strong>'+esc(c.party)+'</strong><span>'+esc([c.phone,c.gstin,c.address].filter(Boolean).join(" · ")||"Saved customer")+'</span></button>').join("")+'</div>';
}
function applyCustomer(c,choose=false){
 const f=$("#invoice-form");if(!f||!c)return;
 if(choose)f.querySelector("[name=party]").value=c.party;
 for(const k of ["address","gstin","phone"]) f.querySelector('[name="'+k+'"]').value=c[k]||"";
 appliedCustomerKey=c.key;lastPartyName=Calc.normalizeName(f.querySelector("[name=party]").value);
 customerResults();invoicePreview();
}
function matchCustomer(){
 const f=$("#invoice-form");if(!f)return;
 const name=Calc.normalizeName(f.querySelector("[name=party]").value);
 if(name!==lastPartyName){
   // Never carry auto-filled address/phone/GST details into another client's bill.
   if(appliedCustomerKey){for(const k of ["address","gstin","phone"])f.querySelector('[name="'+k+'"]').value="";}
   appliedCustomerKey="";lastPartyName=name;
   const exact=Calc.customers(state).filter(c=>Calc.normalizeName(c.party)===name);
   if(name&&exact.length===1){applyCustomer(exact[0]);return}
 }
 customerResults();
}
function notify(msg,err=false){error=err?msg:"";message=err?"":msg;const box=$("#notice");if(box)box.innerHTML=notice()}
function notice(){return error?'<div role="alert" class="alert error">'+esc(error)+'</div>':message?'<div role="status" class="alert success">'+esc(message)+'</div>':""}
function screenLogin(msg=""){
  app.innerHTML='<main class="signin login-page"><div class="login-card">'+logo+'<h1>The Kalakriti</h1><p>Inventory & billing workspace</p>'+(msg?'<div class="alert error">'+esc(msg)+'</div>':"")+(DB.configured?'<form id="login-form">'+field("Email",input("email","","email","required autocomplete=email"))+field("Password",input("password","","password","required autocomplete=current-password"))+'<button class="button primary full">Sign in</button></form>':'<div class="alert warn">Setup is pending. Set your project URL and publishable key in config.js and run 01-database.sql before using real stock.</div>')+'<button class="button full" type="button" data-action="demo">Try local demo</button><p class="tiny">Demo uses sample data only. It is not connected to cloud stock.</p></div></main>';
}
async function initialize(){try{user=await DB.restore();if(user){state=await DB.load();render()}else screenLogin()}catch(e){screenLogin(e.message)}}
function render(){
 if(!state)return screenLogin();
 ensureTab();
 app.innerHTML='<div class="app-shell"><aside class="sidebar"><div class="brand">'+logo+'<div><strong>'+esc(state.settings.store)+'</strong><span>Inventory & billing</span></div></div><nav>'+tabs().map((v,i)=>'<button data-action="nav" data-tab="'+esc(v)+'" class="'+(tab===v?"active":"")+'"><span class="nav-icon">'+(tabIcons[v]||"•")+'</span>'+esc(v)+'</button>').join("")+'</nav><div class="sidebar-bottom"><span class="cloud-dot"></span>'+ (DB.isDemo()?"Local demo (not saved)":"Private cloud workspace")+'<button class="signout" data-action="logout">Sign out</button></div></aside><main class="main"><header class="topbar"><div class="crumb">Workspace / '+esc(tab)+'</div><div class="top-actions"><span class="role-badge">'+(owner()?"Owner":"Staff")+'</span>'+btn("Refresh","refresh","ghost")+'<span class="avatar">'+(DB.isDemo()?"D":esc((user?.email||"K")[0].toUpperCase()))+'</span></div></header><div class="content"><div id="notice">'+notice()+'</div>'+(DB.isDemo()?'<div class="alert warn">Demo only — stock is temporary and will not sync.</div>':"")+'<div id="screen"></div></div></main></div>';
 renderTab();
}
function renderTab(){
 const el=$("#screen");if(!el)return;
 if(tab==="Dashboard")renderDashboard(el);
 else if(tab==="Inventory"||tab==="Products & opening")renderProducts(el);
 else if(tab==="Purchases")renderPurchases(el);
 else if(tab==="Suppliers")renderSuppliers(el);
 else if(tab==="Sales")renderSales(el);
 else if(tab==="New invoice")renderInvoice(el);
 else if(tab==="Customers")renderCustomers(el);
 else if(tab==="Team & access")renderTeam(el);
 else if(tab==="My account")renderAccount(el);
 else renderSettings(el);
}

function renderDashboard(el){
 const all=state.products.map(p=>({p,...stats(p,state)})),tracked=all.filter(x=>x.stock!==null),untracked=all.length-tracked.length;
 const low=tracked.filter(x=>x.low&&x.stock>0),out=tracked.filter(x=>x.stock===0),dead=tracked.filter(x=>x.dead);
 const now=today(),month=now.slice(0,7),daily=state.invoices.filter(i=>i.date===now),monthly=state.invoices.filter(i=>i.date.slice(0,7)===month);
 const sum=(a,k)=>a.reduce((v,x)=>v+Number(x[k]||0),0),valueRows=tracked.filter(x=>x.p.cost!=null&&x.p.pack);
 const valuation=valueRows.reduce((v,x)=>v+x.stock*x.p.cost/x.p.pack,0);
 const ml=monthly.flatMap(i=>i.lines),hasCost=ml.every(l=>l.unitCost!=null),gross=hasCost?ml.reduce((v,l)=>v+l.taxable-l.baseQty*l.unitCost,0):null;
 const pendingCosts=state.purchases.filter(m=>m.kind==="Purchase"&&m.cost==null).length;
 const metric=(label,v,hint,action="")=>'<'+(action?"button":"div")+' class="dashboard-metric" '+(action?'data-action="status" data-filter="'+esc(action)+'"':'')+'><small>'+esc(label)+'</small><strong>'+esc(v)+'</strong><span>'+esc(hint)+'</span></'+(action?"button":"div")+'>';
 const metrics=[metric("Products",all.length,untracked+" awaiting opening count","All statuses"),metric("Low stock",low.length,"Below configured limit","Low qty"),metric("Out of stock",out.length,"Confirmed zero stock","Out of stock"),metric("Dead stock",dead.length,"No sales for "+state.settings.dead+" days","Dead stock"),metric("Today’s invoices",daily.length,owner()?money(sum(daily,"total")):"Bills saved")];
 if(owner()){metrics.push(metric("Inventory value",valueRows.length?money(valuation):"—",valueRows.length+" priced, counted variants • current cost"));metrics.push(metric("Sales this month",money(sum(monthly,"taxable")),"Excluding GST"));metrics.push(metric("Gross profit this month",gross===null?"—":money(gross),gross===null?"Cost snapshots missing":"Invoice-time cost estimate; excludes expenses"));}
 const dates=Array.from({length:7},(_,i)=>{let d=new Date(now+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-6+i);return d.toISOString().slice(0,10)}),days=dates.map(d=>({d,v:sum(state.invoices.filter(i=>i.date===d),"taxable")})),max=Math.max(1,...days.map(d=>d.v));
 const chart='<div class="trend-chart">'+days.map(d=>'<div><span>'+money(d.v)+'</span><div class="bar-track"><i style="height:'+Math.max(2,100*d.v/max)+'%"></i></div><small>'+esc(d.d.slice(5).replace("-","/"))+'</small></div>').join("")+'</div>';
 el.innerHTML=heading("Dashboard",owner()?"Business overview · "+now:"Stock and billing · "+now,btn("+ New invoice","new-invoice","primary"))+
 '<div class="dashboard-grid">'+metrics.join("")+'</div>'+
 (untracked?'<div class="alert warn">'+untracked+' products need opening counts before billing. '+(owner()?btn("Enter opening stock","nav","compact",'data-tab="Products &amp; opening"'):"Ask the owner to confirm counts.")+'</div>':"")+
 (owner()&&pendingCosts?'<div class="alert warn">'+pendingCosts+' purchase entries need purchase cost. '+btn("Review purchases","nav","compact",'data-tab="Purchases"')+'</div>':"")+
 '<div class="dashboard-columns"><section class="panel dashboard-panel"><div class="section-heading"><h2>Stock attention</h2>'+btn("All stock","nav","compact",'data-tab="Inventory"')+'</div>'+table(["Product","Available","Remark"],[...out,...low,...dead.filter(x=>!low.includes(x))].slice(0,6).map(x=>row([prodCell(x.p),number(x.stock)+" "+esc(x.p.unit),pill(x.remark)])))+(!out.length&&!low.length&&!dead.length?'<p class="hint">No confirmed stock alerts. Enter opening quantities to monitor all items.</p>':"")+'</section>'+
 (owner()?'<section class="panel dashboard-panel"><div class="section-heading"><h2>Sales · last 7 days</h2></div>'+chart+'<p class="hint">Sales before GST. Excludes operating expenses.</p></section>':'<section class="panel dashboard-panel"><h2>Quick actions</h2><div class="stack-actions">'+btn("New invoice","new-invoice","primary")+btn("Receive purchase","nav","",'data-tab="Purchases"')+btn("Find customer","nav","",'data-tab="Customers"')+'</div></section>')+'</div>'+
 '<section class="panel"><div class="section-heading"><h2>Recent invoices</h2>'+btn("Sales history","nav","compact",'data-tab="Sales"')+'</div>'+table(["Invoice","Date","Party","Total",""],[...state.invoices].reverse().slice(0,8).map(i=>row([esc(i.number),esc(i.date),esc(i.party),money(i.total),btn("View / print","receipt","compact",'data-id="'+esc(i.id)+'"')])))+'</section>';
}
function renderCustomers(el){
 const cs=custRows();
 el.innerHTML=heading("Customers","Contact details saved from previous invoices.",btn("+ New invoice","new-invoice","primary"))+'<section class="panel">'+table(["Party name","Phone","GSTIN","Address","Last invoice date"],cs.map(c=>row([esc(c.party),esc(c.phone||"—"),esc(c.gstin||"—"),esc(c.address||"—"),esc(c.date||"—")])))+'</section>';
}
async function renderTeam(el){
 if(!owner())return;
 el.innerHTML=heading("Team & access","Individual staff logins share this store’s inventory.")+'<section class="panel form-panel"><h2>Enable a staff login</h2><p>Create a confirmed user in Supabase Authentication first. Enter the same email here; do not share passwords or use a shared account.</p><form id="team-form" class="form-grid">'+field("Staff email",input("email","","email","required"))+'<div class="form-actions"><button class="button primary">Enable staff</button></div></form></section><section class="panel"><div class="section-heading"><h2>People with access</h2></div><div id="team-list">Loading…</div></section><section class="panel dashboard-panel"><h2>Staff permissions</h2><p>Billing, available stock, previous customer details and recording purchases without supplier cost. Owner only: cost and markup, stock adjustments, settings, reports with profit, staff access and backup.</p></section>';
 try{teamData=await DB.team("list");if(tab==="Team & access"&&$("#team-list"))$("#team-list").innerHTML=table(["Email","Access",""],teamData.map(m=>row([esc(m.email),esc(m.role),m.role==="staff"?btn("Remove access","revoke-staff","compact",'data-email="'+esc(m.email)+'"'):""])))}
 catch(e){if($("#team-list"))$("#team-list").textContent=e.message}
}
function renderAccount(el){
 el.innerHTML=heading("My account","Your individual login and password.")+'<section class="panel form-panel"><h2>'+esc(user?.email||"Demo account")+'</h2><p>Role: '+(owner()?"Owner":"Staff")+'</p><form id="password-form" class="form-grid">'+field("New password",input("password","","password",'required minlength="10" autocomplete="new-password"'))+field("Confirm new password",input("confirm","","password",'required minlength="10" autocomplete="new-password"'))+'<div class="form-actions"><button class="button primary">Change password</button></div></form></section>';
}
function filtered(){
 return sorted().map(p=>({p,...stats(p,state)})).filter(x=>(x.p.name+" "+x.p.code+" "+(x.p.supplierCode||"")+" "+(x.p.supplierName||"")).toLowerCase().includes(search.toLowerCase())&&(filter==="All statuses"||x.remark===filter||filter==="Low qty"&&x.low&&x.stock!==0||filter==="Dead stock"&&x.dead));
}
function toolbar(){
 return '<div class="toolbar"><div class="search"><span>⌕</span><input id="product-search" placeholder="Search product, SKU or supplier" value="'+esc(search)+'"></div>'+select("filter",["All statuses","In stock","Low qty","Out of stock","Dead stock","Count opening stock","Confirm unit / pack"],filter,'id="stock-filter"')+btn("Export CSV","export-stock")+'</div>';
}
function pageRows(rows){return rows.slice(page*30,page*30+30)}
function pager(rows){return '<div class="pagination"><span>'+ (rows.length?page*30+1:0)+'–'+Math.min((page+1)*30,rows.length)+' of '+rows.length+'</span>'+btn("Previous","prev","",page===0?"disabled":"")+btn("Next","next","",((page+1)*30>=rows.length)?"disabled":"")+'</div>'}
const prodCell=p=>'<div class="product-cell with-photo">'+thumb(p)+'<div><strong>'+esc(p.name)+'</strong><small>'+esc(p.code)+'</small></div></div>';
function renderProducts(el){
 const all=sorted().map(p=>({p,...stats(p,state)})),view=tab==="Inventory",rows=filtered();
 const metrics=[["Total products",all.length,"All statuses"],["Awaiting count",all.filter(x=>x.stock===null).length,"Count opening stock"],["Low stock",all.filter(x=>x.low&&x.stock!==0).length,"Low qty"],["Out of stock",all.filter(x=>x.stock===0).length,"Out of stock"],["Dead stock",all.filter(x=>x.dead).length,"Dead stock"]];
 el.innerHTML=heading(tab,view?"Current stock in the smallest selling unit.":"Change product codes, pack sizes, opening quantities and prices.",(owner()?btn("+ Add product","add-product","primary"):""))+(view?'<div class="metrics">'+metrics.map(m=>'<button class="metric" data-action="status" data-filter="'+esc(m[2])+'"><small>'+m[0]+'</small><strong>'+m[1]+'</strong></button>').join("")+'</div>':"")+'<section class="panel">'+toolbar()+'<div id="stock-list">'+productsTable(rows,view)+'</div></section>';
}
function productsTable(rows,view){
 return table(view?["Product / SKU","Stock unit","Current stock","Pack equivalent","Remark",""]:["Product / SKU","Supplier","Unit / pack","Opening stock / date","Cost / pack","Retail unit / pack","Wholesale unit / pack",""],pageRows(rows).map(x=>row([prodCell(x.p),...(view?[esc(x.p.unit||"—"),'<b>'+number(x.stock)+'</b>',x.stock===null||!x.p.pack?"—":Math.floor(x.stock/x.p.pack)+" pk + "+number(round(x.stock%x.p.pack))+" loose",pill(x.remark)]:[esc(x.p.supplierName||"Not assigned"),esc(x.p.unit)+" / "+number(x.p.pack),number(x.p.opening)+'<small>'+esc(x.p.openingDate||"Not counted")+'</small>',money(x.p.cost),money(rate(x.p,"Retail","Unit"))+" / "+money(rate(x.p,"Retail","Pack"))+'<small>'+number(x.p.retailMarkup)+'% markup</small>',money(rate(x.p,"Wholesale","Unit"))+" / "+money(rate(x.p,"Wholesale","Pack"))+'<small>'+number(x.p.wholesaleMarkup)+'% markup</small>']),(owner()?btn("Edit","edit-product","compact",'data-id="'+esc(x.p.id)+'"'):"")])) )+pager(rows);
}
function updateList(){if(tab==="Sales")$("#stock-list").innerHTML=salesTable(filtered());else $("#stock-list").innerHTML=productsTable(filtered(),tab==="Inventory")}
function modalBox(title,body,footer=""){modal.innerHTML='<div class="overlay"><div class="dialog"><div class="dialog-head"><h2>'+esc(title)+'</h2><button type="button" data-action="close" class="iconbutton" aria-label="Close">✕</button></div><div class="dialog-body" id="modal-body">'+body+'</div>'+footer+'</div></div>'}
function productEditor(id){
 if(!owner())return;
 const p=state.products.find(p=>p.id===id)||{id:"",code:"",supplierCode:"",supplierName:"",name:"",unit:"PCS",pack:1,cost:null,retailMarkup:45,wholesaleMarkup:null,hsn:"",reorder:null,opening:null,openingDate:today(),gst:null};
 const packs=p.opening===null?"":Math.floor(p.opening/(p.pack||1)),loose=p.opening===null?"":round(p.opening%(p.pack||1));
 modalBox(id?"Edit product":"Add product",'<form id="product-form"><input type="hidden" name="id" value="'+esc(p.id)+'"><div class="form-grid">'+field("Your product code",input("code",p.code,"text","required"))+field("Supplier code",input("supplierCode",p.supplierCode))+field("Opening / preferred supplier",supplierInput("supplierName",p.supplierName||""),true)+field("Product name / variant",input("name",p.name,"text","required"),true)+field("Stock unit",input("unit",p.unit,"text","required"))+field("Units per pack",input("pack",p.pack,"number",'min="1" step="1" required'))+'</div><div class="photo-field">'+thumb(p)+field("Product photo (optional)",'<input type="file" name="photoFile" accept="image/jpeg,image/png,image/gif,image/webp"><small>Choose a photo up to 2 MB.</small>')+'</div><h3>Opening stock</h3><div class="form-grid">'+field("Opening date",input("openingDate",p.openingDate||today(),"date",'max="'+today()+'"'))+field("Complete packs",input("packs",packs,"number",'min="0" step="1"'))+field("Loose units",input("loose",loose,"number",'min="0" step="any"'))+'<div class="metric mini"><small>Total opening units</small><strong id="opening-preview">'+number(p.opening)+'</strong></div></div><p class="hint">Leave both quantities empty if the stock has not been counted; enter 0 for confirmed zero. Use corrections after transactions.</p><h3>Pricing</h3><div class="form-grid">'+field("Cost per source pack (₹)",input("cost",p.cost,"number",'min="0" step="any"'))+field("Retail markup %",input("retailMarkup",p.retailMarkup,"number",'min="0" step="any"'))+field("Wholesale markup %",input("wholesaleMarkup",p.wholesaleMarkup,"number",'min="0" step="any"'))+field("HSN",input("hsn",p.hsn))+field("GST %",input("gst",p.gst,"number",'min="0" max="100" step="any"'))+field("Custom low stock limit",input("reorder",p.reorder,"number",'min="0" step="any"'))+'</div><div class="price-preview" id="price-preview"></div><div id="modal-error"></div><div class="form-actions">'+btn("Cancel","close")+'<button class="button primary">Save product</button></div></form>');
 productPreview();
}
function productPreview(){const f=$("#product-form");if(!f)return;const x=formData(f),opening=x.packs===""&&x.loose===""?null:Number(x.packs||0)*Number(x.pack||0)+Number(x.loose||0),p={...x,pack:x.pack?Number(x.pack):null,cost:x.cost===""?null:Number(x.cost),retailMarkup:x.retailMarkup===""?null:Number(x.retailMarkup),wholesaleMarkup:x.wholesaleMarkup===""?null:Number(x.wholesaleMarkup)};$("#opening-preview").textContent=number(opening);$("#price-preview").innerHTML='<div><small>Retail unit / pack</small><b>'+money(rate(p,"Retail","Unit"))+' / '+money(rate(p,"Retail","Pack"))+'</b></div><div><small>Wholesale unit / pack</small><b>'+money(rate(p,"Wholesale","Unit"))+' / '+money(rate(p,"Wholesale","Pack"))+'</b></div>'}
function renderPurchases(el){
 el.innerHTML=heading("Purchases","Receive stock, record adjustments and supplier returns.")+'<section class="panel form-panel"><h2>New stock movement</h2><form id="purchase-form"><div class="form-grid three">'+field("Product",dropdown("productId","",'required'),true)+field("Date",input("date",today(),"date",'required max="'+today()+'"'))+field("Movement",select("kind",owner()?["Purchase","Add stock","Remove stock","Supplier return"]:["Purchase"],"Purchase"))+field("Supplier name",supplierInput("supplier","",'required'))+field("Complete packs",input("packs",0,"number",'required min="0" step="1"'))+field("Loose units",input("loose",0,"number",'required min="0" step="any"'))+(owner()?field("Cost/pack (₹)",input("cost","","number",'min="0" step="any"')):"")+field("Remarks",input("notes"),true)+'</div><div class="form-actions">'+(owner()?'<label class="check"><input name="updateCost" type="checkbox" checked> Update current cost for purchases</label>':'<span class="muted">Owner will complete purchase cost.</span>')+'<strong id="movement-preview">0 base units</strong><button class="button primary">Save movement</button></div></form></section><section class="panel"><div class="section-heading"><h2>Stock movement history</h2>'+select("purchaseSupplierFilter",supplierOptions(),purchaseSupplierFilter,'id="purchase-supplier-filter" aria-label="Filter movement history by supplier"')+'</div><div id="purchase-history">'+movementTable(state.purchases.filter(m=>supplierMatches(m.supplier,purchaseSupplierFilter)))+'</div></section>';
}
function renderSuppliers(el){
 const suppliers=supplierNames(),products=state.products.filter(p=>supplierMatches(p.supplierName,supplierFilter)),movements=state.purchases.filter(m=>supplierMatches(m.supplier,supplierFilter));
 const unknownProducts=state.products.filter(p=>!String(p.supplierName||"").trim()).length,unknownMovements=state.purchases.filter(m=>!String(m.supplier||"").trim()).length;
 el.innerHTML=heading("Suppliers","Review opening / preferred suppliers and actual supplier-wise stock movements.")+
 '<div class="metrics"><div class="metric"><small>Registered supplier names</small><strong>'+suppliers.length+'</strong></div><div class="metric"><small>Unassigned products</small><strong>'+unknownProducts+'</strong></div><div class="metric"><small>Unassigned movements</small><strong>'+unknownMovements+'</strong></div></div>'+
 '<section class="panel"><div class="section-heading"><h2>Supplier overview</h2></div>'+table(["Supplier","Assigned products","Purchase / movement records","Last movement",""],suppliers.map(x=>row([esc(x.name),number(x.products.size),number(x.movements.length),esc(state.purchases.filter(m=>Calc.normalizeName(m.supplier)===x.key).map(m=>m.date).sort().at(-1)||"—"),btn("View","view-supplier","compact",'data-key="'+esc("s:"+x.key)+'"')])) )+'</section>'+
 '<section class="panel"><div class="section-heading"><h2>Filter supplier records</h2>'+select("supplierFilter",supplierOptions(),supplierFilter,'id="supplier-filter" aria-label="Filter supplier records"')+'</div><div class="supplier-heading"><h3>Opening / assigned products</h3><p>Supplier assignment is the opening/preferred source, not a separate current stock balance.</p></div>'+
 table(["Product / SKU","Supplier","Opening units","Opening date","Current stock (all suppliers)","Cost / pack"],products.map(p=>row([prodCell(p),esc(p.supplierName||"Not assigned"),number(p.opening)+" "+esc(p.unit||""),esc(p.openingDate||"—"),number(stats(p,state).stock)+" "+esc(p.unit||""),money(p.cost)])))+
 '<div class="supplier-heading"><h3>Actual stock movements</h3>'+btn("Export supplier movements","export-supplier","compact")+'</div>'+movementTable(movements)+'</section>';

}
function renderSales(el){
 el.innerHTML=heading("Sales","Units sold, last sale date and saved invoices.",btn("+ New invoice","new-invoice","primary"))+'<div class="segmented">'+["Summary","Invoices"].map(v=>'<button data-action="sales-view" data-view="'+v+'" class="'+(salesView===v?"selected":"")+'">'+v+'</button>').join("")+'</div>'+(salesView==="Summary"?'<section class="panel">'+toolbar()+'<div id="stock-list">'+salesTable(filtered())+'</div></section>':'<section class="panel"><div class="section-heading"><h2>Saved invoices</h2>'+btn("Export invoices","export-invoices")+'</div>'+table(["Invoice","Date","Party","Items","GST","Total",""],[...state.invoices].reverse().map(i=>row([esc(i.number),esc(i.date),esc(i.party),i.lines.length,money(i.tax),money(i.total),btn("View / print","receipt","compact",'data-id="'+esc(i.id)+'"')])))+'</section>');
}
function salesTable(rows){return table(["Product / SKU","Sold units","Current stock","Last sale date","Days without sale","Remark"],pageRows(rows).map(x=>row([prodCell(x.p),number(x.sales)+" "+esc(x.p.unit),number(x.stock),esc(x.latest||"—"),number(x.age),pill(x.remark)])))+pager(rows)}
function invoiceRows(){return draft.lines.map((l,i)=>row([String(i+1),dropdown("productId",l.productId,'data-line="'+i+'" required')+'<div class="line-photo"></div><small class="line-stock"></small>',select("channel",["Retail","Wholesale"],l.channel),select("basis",[["Unit","Per pc/unit"],["Pack","Per pack"]],l.basis),input("qty",l.qty,"number",'min="0.001" step="any" required'),'<span class="availability"></span>',input("override",l.override,"number",'min="0" step="any" placeholder="Auto" '+(owner()?"":"readonly")),input("gst",l.gst,"number",'min="0" max="100" step="any" placeholder="Auto" '+(owner()?"":"readonly")),'<b class="line-total"></b>',btn("×","remove-line","compact",'data-index="'+i+'" '+(draft.lines.length===1?"disabled":""))])).join("")}
function nextInvoiceNumber(){const prefix="TK-"+today().replaceAll("-","")+"-";let n=1;const seen=new Set(state.invoices.map(i=>i.number.toLowerCase()));while(seen.has((prefix+String(n).padStart(3,"0")).toLowerCase()))n++;return prefix+String(n).padStart(3,"0")}
function renderInvoice(el){
 if(!draft.number||state.invoices.some(i=>i.number.toLowerCase()===draft.number.toLowerCase()))draft.number=nextInvoiceNumber();
 el.innerHTML=heading("New invoice","Save a bill to deduct stock immediately and keep a permanent record.")+'<form id="invoice-form"><section class="panel invoice-head"><div><div class="invoice-brand">'+logo+'<h2>'+esc(state.settings.store)+'</h2></div><p>'+esc(state.settings.address||"Set store address in Settings")+'</p><p>GSTIN: '+esc(state.settings.gstin||"Not entered")+'</p><p>'+esc(state.settings.phone)+'</p></div><div class="form-grid">'+field("Invoice number",input("number",draft.number,"text","required"))+field("Invoice date",input("date",draft.date,"date",'max="'+today()+'" required'))+field("Party name",input("party",draft.party,"text",'required autocomplete="off" placeholder="Type customer name or phone"')+'<div id="customer-suggestions" aria-live="polite"></div>',true)+field("Party address",input("address",draft.address),true)+field("Party GSTIN",input("gstin",draft.gstin))+field("Party phone",input("phone",draft.phone))+field("GST treatment",select("taxMode",["No GST","CGST + SGST","IGST"],draft.taxMode),true)+'</div></section><section class="panel"><div class="section-heading"><h2>Invoice items</h2>'+btn("+ Add line","add-line")+'</div><div class="table-scroll invoice-scroll"><table class="invoice-table"><thead><tr>'+["Sr.","Product / SKU","Channel","Unit / pack","Qty","Availability","Rate (₹)","GST %","Total",""].map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody id="invoice-lines">'+invoiceRows()+'</tbody></table></div><div class="invoice-total"><div>Taxable <b id="taxable">₹0</b></div><div>GST <b id="tax">₹0</b></div><div class="total-due">Total <b id="total">₹0</b></div><button id="save-invoice" class="button primary">Save invoice & deduct stock</button></div></section></form>';
 lastPartyName=Calc.normalizeName(draft.party);customerResults();invoicePreview();
}
function collectInvoice(){const f=$("#invoice-form");if(!f)return draft;const x={};["number","date","party","address","gstin","phone","taxMode"].forEach(k=>x[k]=f.querySelector('[name="'+k+'"]').value);x.lines=[...f.querySelectorAll("#invoice-lines tr")].map(tr=>Object.fromEntries(["productId","channel","basis","qty","override","gst"].map(k=>[k,tr.querySelector('[name="'+k+'"]').value])));return x}
function invoicePreview(){
 const f=$("#invoice-form");if(!f)return;draft=collectInvoice();const needs={},all=draft.lines.map(l=>{const p=state.products.find(p=>p.id===l.productId),qty=Number(l.qty||0),base=qty*(l.basis==="Pack"?p?.pack||0:1);if(p)needs[p.id]=(needs[p.id]||0)+base;return {p,base,l,qty}});let taxable=0,tax=0,ready=true;
 f.querySelectorAll("#invoice-lines tr").forEach((tr,i)=>{
 const {p,base,l,qty}=all[i],stock=p?stats(p,state).stock:null,available=p&&p.pack&&stock!==null&&qty>0&&needs[p.id]<=stock+1e-8;let remark=!p?"Select item":stock===null||!p.pack?"Count stock":qty<=0?"Enter qty":available?"Available":"Unavailable";
 tr.querySelector(".line-photo").innerHTML=p?thumb(p):"";
 tr.querySelector(".line-stock").textContent=p?number(p.pack)+" "+p.unit+"/pack · "+number(stock)+" in stock":"";
 tr.querySelector(".availability").innerHTML=pill(remark);
 const r=l.override!==""?Number(l.override):p?rate(p,l.channel,l.basis):null,gst=draft.taxMode==="No GST"?0:l.gst!==""?Number(l.gst):p?.gst??null;
 tr.querySelector('[name=override]').placeholder=r===null?"Set rate":String(r);tr.querySelector('[name=gst]').placeholder=gst===null?"Set %":String(gst);
 tr.querySelector('[name=gst]').disabled=draft.taxMode==="No GST";
 const amount=r===null?0:round(qty*r),t=gst===null?0:round(amount*gst/100);taxable+=amount;tax+=t;tr.querySelector(".line-total").textContent=money(amount+t);if(!available||r===null||gst===null||gst>100)ready=false;
 });$("#taxable").textContent=money(taxable);$("#tax").textContent=money(tax);$("#total").textContent=money(taxable+tax);$("#save-invoice").disabled=!ready||busy;
}
function renderSettings(el){
 const s=state.settings;
 el.innerHTML=heading("Settings","Store details, stock alerts and private data import.")+'<section class="panel form-panel"><h2>Store details</h2><form id="settings-form"><div class="form-grid">'+field("Store name",input("store",s.store,"text","required"))+field("Phone",input("phone",s.phone))+field("Address",'<textarea name="address" required rows="3">'+esc(s.address)+'</textarea>',true)+field("GSTIN",input("gstin",s.gstin))+'</div><h2>Inventory alerts</h2><div class="form-grid">'+field("Low stock below (base units)",input("low",s.low,"number",'min="0" step="any" required'))+field("Dead stock days",input("dead",s.dead,"number",'min="1" step="1" required'))+'</div><div class="form-actions"><button class="button primary">Save settings</button></div></form></section><section class="panel form-panel"><h2>Private data</h2><p>Import the supplied product JSON into a new empty inventory. Never upload that file into a public repository.</p><div class="form-actions"><input id="import-file" type="file" accept=".json,application/json" '+(state.products.length?"disabled":"")+'>'+btn("Import products","import","primary",state.products.length?"disabled":"")+btn("Download data backup","backup")+'</div><p class="hint">Export includes the current products, stock movements, invoice history and settings. Product import is not a full transaction restore.</p></section>';
}
function printReceipt(id){
 const i=state.invoices.find(i=>i.id===id);if(!i)return;
 modal.innerHTML='<div class="overlay receipt-overlay"><div class="dialog receipt"><div class="dialog-head no-print"><h2>Saved invoice</h2><div>'+btn("Print invoice","print","primary")+btn("Close","close")+'</div></div><div class="printable"><div class="receipt-header"><div>'+logo+'<h2>'+esc(i.store.store)+'</h2><div>'+esc(i.store.address)+'</div><div>GSTIN: '+esc(i.store.gstin||"—")+'</div><div>'+esc(i.store.phone)+'</div></div><div><h2>Invoice #'+esc(i.number)+'</h2><div>'+esc(i.date)+'</div></div></div><div class="bill-to"><b>Bill to</b><div>'+esc(i.party)+'</div><div>'+esc(i.address)+'</div><div>'+esc(i.gstin)+" "+esc(i.phone)+'</div></div>'+table(["#","Item/HSN","Channel","Qty","Rate","GST","Amount"],i.lines.map((l,n)=>row([n+1,esc(l.code+" · "+l.name)+'<small>'+esc(l.hsn)+'</small>',esc(l.channel),number(l.qty)+" "+esc(l.basis==="Pack"?"pack":l.unit),money(l.rate),number(l.gst)+"%",money(l.total)])))+'<div class="receipt-total"><div>Taxable <b>'+money(i.taxable)+'</b></div>'+(i.taxMode==="CGST + SGST"?'<div>CGST <b>'+money(round(i.tax/2))+'</b></div><div>SGST <b>'+money(i.tax-round(i.tax/2))+'</b></div>':'<div>'+esc(i.taxMode==="IGST"?"IGST":"GST")+' <b>'+money(i.tax)+'</b></div>')+'<div class="total-due">Total <b>'+money(i.total)+'</b></div></div></div></div></div>';
}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csv(name,rows){download(name,"\ufeff"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/^[=+@-]/,m=>typeof v==="number"?m:"'"+m).replaceAll('"','""')+'"').join(",")).join("\r\n"),"text/csv")}
async function mutate(action,payload){
 if(busy)return false;if(!owner()&&!["invoice","purchase"].includes(action)){notify("Owner access required.",true);return false}busy=true;notify("");
 try{Calc.apply(state,action,payload);state=await DB.save(state.revision,action,payload);busy=false;message=action==="invoice"?"Invoice saved and stock updated.":"Changes saved.";return true}
 catch(e){notify(e.message,true);if($("#modal-error"))$("#modal-error").innerHTML='<div class="alert error">'+esc(e.message)+'</div>';return false}finally{busy=false}
}
document.addEventListener("submit",async e=>{
 e.preventDefault();const f=e.target;
 if(f.id==="login-form"){try{const x=formData(f);user=await DB.login(x.email,x.password);state=await DB.load();tab="Dashboard";render()}catch(err){screenLogin(err.message)}return}
 if(!state)return;
 if(f.id==="product-form"){if(!owner())return;const x=formData(f),file=f.querySelector('[name=photoFile]')?.files[0];delete x.photoFile;if(file){if(file.size>2000000||!["image/jpeg","image/png","image/gif","image/webp"].includes(file.type)){notify("Choose JPG, PNG, GIF or WebP up to 2 MB.",true);return}x.photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)})}x.opening=x.packs===""&&x.loose===""?null:Number(x.packs||0)*Number(x.pack||0)+Number(x.loose||0);if(await mutate("product",x)){modal.innerHTML="";render()}return}
 if(f.id==="purchase-form"){const x=formData(f);x.updateCost=!!f.querySelector("[name=updateCost]")?.checked;if(await mutate("purchase",x))render();return}
 if(f.id==="purchase-cost-form"){const x=formData(f);x.updateCost=!!f.querySelector("[name=updateCost]")?.checked;if(await mutate("purchase-cost",x)){modal.innerHTML="";render()}return}
 if(f.id==="team-form"){try{teamData=await DB.team("add",formData(f).email);notify("Staff access enabled.");renderTeam($("#screen"))}catch(e){notify(e.message,true)}return}
 if(f.id==="password-form"){const x=formData(f);if(x.password!==x.confirm){notify("Passwords do not match.",true);return}try{await DB.changePassword(x.password);f.reset();notify("Password changed.")}catch(e){notify(e.message,true)}return}
 if(f.id==="settings-form"){if(await mutate("settings",formData(f)))render();return}
 if(f.id==="invoice-form"){const x=collectInvoice();if(await mutate("invoice",x)){const i=state.invoices.find(i=>i.number.toLowerCase()===x.number.trim().toLowerCase());draft=newInvoice();appliedCustomerKey=lastPartyName="";render();if(i)printReceipt(i.id)}}
});
document.addEventListener("input",e=>{
 const t=e.target;if(t.id==="product-search"){search=t.value;page=0;updateList()}
 if(t.closest("#product-form"))productPreview();
 if(t.closest("#invoice-form")){if(t.name==="party")matchCustomer();invoicePreview();}
 if(t.closest("#purchase-form")){const f=$("#purchase-form"),x=formData(f),p=state.products.find(p=>p.id===x.productId);$("#movement-preview").textContent=number(Number(x.packs||0)*(p?.pack||0)+Number(x.loose||0))+" base units"}
});
document.addEventListener("change",e=>{const t=e.target;
 if(t.id==="stock-filter"){filter=t.value;page=0;updateList()}
 if(t.closest("#purchase-form")&&t.name==="productId"){const p=state.products.find(p=>p.id===t.value);if($("#purchase-form [name=cost]"))$("#purchase-form [name=cost]").value=p?.cost??"";const last=[...state.purchases].reverse().find(m=>m.productId===t.value&&m.kind==="Purchase"&&m.supplier);$("#purchase-form [name=supplier]").value=p?.supplierName||last?.supplier||""}
 if(t.closest("#purchase-form")&&t.name==="kind")$("#purchase-form [name=supplier]").required=["Purchase","Supplier return"].includes(t.value);
 if(t.id==="purchase-supplier-filter"){purchaseSupplierFilter=t.value;$("#purchase-history").innerHTML=movementTable(state.purchases.filter(m=>supplierMatches(m.supplier,purchaseSupplierFilter)))}
 if(t.id==="supplier-filter"){supplierFilter=t.value;renderTab()}
 if(t.closest("#invoice-form")&&t.name==="party"){matchCustomer();invoicePreview();}
 if(t.closest("#invoice-form")&&["productId","basis","channel"].includes(t.name)){const tr=t.closest("tr");if(tr){tr.querySelector('[name=override]').value="";if(t.name==="productId")tr.querySelector('[name=gst]').value="";invoicePreview()}}
});
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b||busy)return;const a=b.dataset.action;
 if(a==="demo"){DB.startDemo();state=await DB.load();user=null;tab="Dashboard";render();return}
 if(a==="logout"){await DB.logout();state=null;draft=newInvoice();appliedCustomerKey=lastPartyName="";modal.innerHTML="";screenLogin();return}
 if(!state)return;
 if(a==="nav"||a==="new-invoice"){if(a==="nav"&&!tabs().includes(b.dataset.tab))return;if(tab==="New invoice")draft=collectInvoice();tab=a==="new-invoice"?"New invoice":b.dataset.tab;page=0;search="";filter="All statuses";message=error="";render()}
 if(a==="refresh"){try{if(tab==="New invoice")draft=collectInvoice();state=await DB.load();notify("Inventory refreshed.");render()}catch(err){if(/not been enabled|sign in first|token|jwt/i.test(err.message)){await DB.logout();state=null;screenLogin(err.message)}else notify(err.message,true)}}
 if(a==="status"){tab="Inventory";filter=b.dataset.filter;page=0;render()}
 if(a==="prev"||a==="next"){page=Math.max(0,page+(a==="next"?1:-1));updateList()}
 if(a==="add-product"||a==="edit-product")productEditor(b.dataset.id);
 if(a==="close")modal.innerHTML="";
 if(a==="show-photo"){const p=state.products.find(p=>p.id===b.dataset.id),src=photoFor(p);if(src)modalBox(p.name,'<img class="large-product-photo" alt="'+esc(p.name)+'" src="'+src+'">')}
 if(a==="purchase-cost"&&owner()){const m=state.purchases.find(x=>x.id===b.dataset.id);if(m)modalBox("Purchase cost",'<form id="purchase-cost-form"><input type="hidden" name="id" value="'+esc(m.id)+'">'+field("Cost per source pack (₹)",input("cost",m.cost,"number",'required min="0" step="any"'))+'<label class="check"><input type="checkbox" name="updateCost"> Also update current product cost</label><div id="modal-error"></div><button class="button primary">Save cost</button></form>')}
 if(a==="revoke-staff"&&owner()){if(!confirm("Remove this staff member’s access to the inventory?"))return;try{teamData=await DB.team("remove",b.dataset.email);notify("Staff access removed.");renderTeam($("#screen"))}catch(e){notify(e.message,true)}}

 if(a==="choose-customer"){const c=Calc.customers(state).find(x=>x.key===b.dataset.key);applyCustomer(c,true)}
 if(a==="view-supplier"){supplierFilter=b.dataset.key;renderTab();$("#supplier-filter")?.focus()}
 if(a==="export-supplier"&&owner())csv("supplier-movements.csv",[["Date","SKU","Product","Supplier","Movement","Packs","Loose units","Net units","Unit","Cost/pack"],...state.purchases.filter(m=>supplierMatches(m.supplier,supplierFilter)).map(m=>{const p=state.products.find(p=>p.id===m.productId);return [m.date,p?.code,p?.name,m.supplier,m.kind,m.packs,m.loose,m.qty,p?.unit,m.cost]})]);
 if(a==="sales-view"){salesView=b.dataset.view;page=0;renderTab()}
 if(a==="add-line"){draft=collectInvoice();if(draft.lines.length<50)draft.lines.push(nl());$("#invoice-lines").innerHTML=invoiceRows();invoicePreview()}
 if(a==="remove-line"){draft=collectInvoice();draft.lines.splice(Number(b.dataset.index),1);$("#invoice-lines").innerHTML=invoiceRows();invoicePreview()}
 if(a==="receipt")printReceipt(b.dataset.id);
 if(a==="print")window.print();
 if(a==="backup"&&owner())download("kalakriti-data-"+today()+".json",JSON.stringify(state,null,2),"application/json");
 if(a==="export-stock")csv("stock.csv",[["Code","Product","Unit","Stock","Units/pack","Last sale","Remark"],...filtered().map(x=>[x.p.code,x.p.name,x.p.unit,x.stock,x.p.pack,x.latest,x.remark])]);
 if(a==="export-invoices")csv("invoices.csv",[["Invoice","Date","Party","Taxable","Tax","Total"],...state.invoices.map(i=>[i.number,i.date,i.party,i.taxable,i.tax,i.total])]);
 if(a==="import"&&owner()){const file=$("#import-file").files[0];if(!file){notify("Choose products-with-photos.json from the private setup package.",true);return}try{const data=JSON.parse(await file.text());if(await mutate("import",Array.isArray(data)?data:data.products))render()}catch(err){notify(err.message,true)}}
});
initialize();

// Returning to a read-only view refreshes shared stock; active forms are not overwritten.
document.addEventListener("visibilitychange",async()=>{
  if(document.visibilityState!=="visible"||!state||busy||DB.isDemo()||modal.innerHTML||!["Dashboard","Inventory","Sales","Products & opening","Customers"].includes(tab))return;
  try {state=await DB.load();render()} catch(err){if(/not been enabled|sign in first|sign in again|token|jwt/i.test(err.message)){await DB.logout();state=null;draft=newInvoice();appliedCustomerKey=lastPartyName="";modal.innerHTML="";screenLogin(err.message)}else notify("Refresh needed: "+err.message,true)}
});
