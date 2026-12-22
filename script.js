/* Main screens. Edit labels, tables and forms here. */
"use strict";
const $=s=>document.querySelector(s),app=$("#app"),modal=$("#modal");
const {today,round,money,number,stats,rate}=Calc;
let theme="light";
try{if(localStorage.getItem("kalakriti-theme")==="dark")theme="dark"}catch{}
document.documentElement.dataset.theme=theme;
function themeLabel(){return theme==="dark"?"☀ Light mode":"☾ Dark mode"}
function toggleTheme(){theme=theme==="dark"?"light":"dark";document.documentElement.dataset.theme=theme;try{localStorage.setItem("kalakriti-theme",theme)}catch{}for(const b of document.querySelectorAll('[data-action="theme"]')){b.textContent=themeLabel();b.setAttribute("aria-pressed",String(theme==="dark"))}}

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
const nl=()=>({productId:"",channel:"Retail",basis:"Unit",qty:"1",override:"",gst:"",originalLine:""});
let autoInvoiceNumber="",editingInvoice=null;
const newInvoice=()=>{autoInvoiceNumber="";editingInvoice=null;return {number:"",date:today(),party:"",address:"",gstin:"",phone:"",taxMode:"No GST",lines:[nl()]}};
let state=null,tab="Dashboard",busy=false,search="",filter="All statuses",page=0,salesView="Summary",showClearedInvoices=false,draft=newInvoice(),message="",error="",user=null;
const owner=()=>state?.role==="owner"||DB.isDemo();
const tabs=()=>owner()?["Dashboard","Inventory","New invoice","Products & opening","Purchases","Suppliers","Sales","Customers","Settings","Team & access","My account"]:["Dashboard","New invoice","Inventory","Purchases","Sales","Customers","My account"];
const tabIcons={"Dashboard":"▦","Inventory":"▤","New invoice":"+","Products & opening":"▧","Purchases":"↳","Suppliers":"◇","Sales":"▥","Customers":"◉","Settings":"⚙","Team & access":"♙","My account":"○"};
function logoMarkup(settings=state?.settings){const src=state?.photos?.[settings?.logoKey];return '<span class="brandmark"><img src="'+(Calc.validLogo(src)?src:"assets/logo.png")+'" alt="The Kalakriti logo"></span>'}
const packText=Calc.packText;
async function logoFile(file){
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5000000)throw Error("Choose a PNG, JPG or WebP logo up to 5 MB.");
 const bitmap=await createImageBitmap(file),ratio=Math.min(1,512/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
 canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const data=canvas.toDataURL("image/webp",.9);if(!Calc.validLogo(data))throw Error("Logo is too large after resizing. Choose a smaller image.");return data;
}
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
 return row([esc(x.date),p?prodCell(p):esc(x.productId),esc(x.kind),number(x.packs),number(x.loose),number(x.qty)+" "+esc(p?.unit||""),esc(x.supplier||"Not assigned"),...(owner()?[money(x.cost),esc(x.notes),'<div class="invoice-actions">'+(x.kind==="Purchase"?btn(x.cost==null?"Add cost":"Edit cost","purchase-cost","compact",'data-id="'+esc(x.id)+'"'):"")+btn("Delete","void-purchase","compact danger",'data-id="'+esc(x.id)+'"')+'</div>' ]:[])]);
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
  app.innerHTML='<main class="signin login-page"><div class="login-card">'+logoMarkup()+'<h1>The Kalakriti</h1><p>Inventory & billing workspace</p>'+(msg?'<div class="alert error">'+esc(msg)+'</div>':"")+(DB.configured?'<form id="login-form">'+field("Email",input("email","","email","required autocomplete=email"))+field("Password",input("password","","password","required autocomplete=current-password"))+'<button class="button primary full">Sign in</button></form>':'<div class="alert warn">Setup is pending. Set your project URL and publishable key in config.js and run 01-database.sql before using real stock.</div>')+'<button class="button full" type="button" data-action="demo">Try local demo</button><p class="tiny">Demo uses sample data only. It is not connected to cloud stock.</p></div></main>';
}
async function initialize(){try{user=await DB.restore();if(user){state=await DB.load();render()}else screenLogin()}catch(e){screenLogin(e.message)}}
let screenFormEdited=false;
function render(){
 if(!state)return screenLogin();
 ensureTab();
 // Rebuilding a screen must not reset the mobile tab strip or leave the user
 // halfway down the previous screen. Retain the tab position on refresh.
 const oldNav=$(".sidebar nav"),oldActive=oldNav?.querySelector(".active");
 const navScroll=oldNav?.scrollLeft||0,navScrollTop=oldNav?.scrollTop||0,previousTab=oldActive?.dataset.tab;
 const tabChanged=previousTab!==tab,navHadFocus=oldNav?.contains(document.activeElement),pageScroll=window.scrollY;
 const tablePositions=tabChanged?[]:[...app.querySelectorAll(".table-scroll")].map(el=>[el.scrollLeft,el.scrollTop]);
 app.innerHTML='<div class="app-shell"><aside class="sidebar"><div class="brand">'+logoMarkup()+'<div><strong>'+esc(state.settings.store)+'</strong><span>Inventory & billing</span></div></div><nav aria-label="Workspace sections">'+tabs().map(v=>'<button type="button" data-action="nav" data-tab="'+esc(v)+'" class="'+(tab===v?"active":"")+'"'+(tab===v?' aria-current="page"':'')+'><span class="nav-icon">'+(tabIcons[v]||"•")+'</span>'+esc(v)+'</button>').join("")+'</nav><div class="sidebar-bottom"><span class="cloud-dot"></span>'+ (DB.isDemo()?"Local demo (not saved)":"Private cloud workspace")+'<button class="signout" data-action="logout">Sign out</button></div></aside><main class="main"><header class="topbar" style="flex-wrap:wrap"><div class="crumb">Workspace / '+esc(tab)+'</div><div class="top-actions" style="flex-wrap:wrap"><span class="role-badge">'+(owner()?"Owner":"Staff")+'</span>'+btn(themeLabel(),"theme","ghost",'aria-pressed="'+String(theme==="dark")+'"')+btn("Refresh","refresh","ghost")+btn("Log out","logout","primary compact")+'</div></header><div class="content"><div id="notice">'+notice()+'</div>'+(DB.isDemo()?'<div class="alert warn">Demo only — stock is temporary and will not sync.</div>':"")+'<div id="screen"></div></div></main></div>';
 renderTab();
 const nav=$(".sidebar nav"),active=nav?.querySelector(".active");
 if(nav&&active){
   nav.scrollLeft=navScroll;nav.scrollTop=navScrollTop;
   // Scroll the tab strip only (scrollIntoView can move the whole document).
   if(tabChanged){
     const bar=nav.getBoundingClientRect(),item=active.getBoundingClientRect();
     if(nav.scrollWidth>nav.clientWidth){
       if(item.left<bar.left+8)nav.scrollLeft-=bar.left+8-item.left;
       else if(item.right>bar.right-8)nav.scrollLeft+=item.right-bar.right+8;
     }
     if(nav.scrollHeight>nav.clientHeight){
       if(item.top<bar.top)nav.scrollTop-=bar.top-item.top;
       else if(item.bottom>bar.bottom)nav.scrollTop+=item.bottom-bar.bottom;
     }
   }
   if(navHadFocus)active.focus({preventScroll:true});
 }
 if(tabChanged)window.scrollTo(0,0);
 else {
   app.querySelectorAll(".table-scroll").forEach((el,i)=>{if(tablePositions[i])[el.scrollLeft,el.scrollTop]=tablePositions[i]});
   window.scrollTo(0,pageScroll);
 }
}
function renderTab(){
 const el=$("#screen");if(!el)return;
 screenFormEdited=false;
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
 '<section class="panel"><div class="section-heading"><h2>Recent invoices</h2>'+btn("Sales history","nav","compact",'data-tab="Sales"')+'</div>'+table(["Invoice","Date","Party","Total",""],[...state.invoices].reverse().slice(0,8).map(i=>row([esc(i.number),esc(i.date),esc(i.party),money(i.total),invoiceActions(i)])))+'</section>';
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
 el.innerHTML=heading(tab,view?"Current stock in the smallest selling unit. Click Edit stock beside a quantity to correct it directly.":"Change product codes, pack sizes, opening quantities and prices.",(owner()?btn("+ Add new product","add-product","primary"):""))+(view?'<div class="metrics">'+metrics.map(m=>'<button class="metric" data-action="status" data-filter="'+esc(m[2])+'"><small>'+m[0]+'</small><strong>'+m[1]+'</strong></button>').join("")+'</div>':"")+'<section class="panel">'+toolbar()+'<div id="stock-list">'+productsTable(rows,view)+'</div></section>';
}
function stockCell(x){
 return '<div class="stock-cell"><b>'+number(x.stock)+'</b>'+(owner()?btn(x.stock===null||!x.p.pack?"Count stock":"Edit stock","set-stock","compact stock-edit",'data-id="'+esc(x.p.id)+'"'):"")+'</div>';
}
function productsTable(rows,view){
 return table(view?["Product / SKU","Stock unit","Current stock","Pack equivalent","Retail unit / pack","Wholesale unit / pack","Remark",""]:["Product / SKU","Supplier","Unit / pack","Opening stock / date","Current stock","Pack equivalent","Cost / pack","Retail unit / pack","Wholesale unit / pack",""],pageRows(rows).map(x=>row([prodCell(x.p),...(view?[esc(x.p.unit||"—"),stockCell(x),packText(x.stock,x.p.pack),money(rate(x.p,"Retail","Unit"))+" / "+money(rate(x.p,"Retail","Pack")),money(rate(x.p,"Wholesale","Unit"))+" / "+money(rate(x.p,"Wholesale","Pack")),pill(x.remark)]:[esc(x.p.supplierName||"Not assigned"),esc(x.p.unit)+" / "+number(x.p.pack),number(x.p.opening)+'<small>'+esc(x.p.openingDate||"Not counted")+'</small>',stockCell(x),packText(x.stock,x.p.pack),money(x.p.cost),money(rate(x.p,"Retail","Unit"))+" / "+money(rate(x.p,"Retail","Pack"))+'<small>'+number(x.p.retailMarkup)+'% markup</small>',money(rate(x.p,"Wholesale","Unit"))+" / "+money(rate(x.p,"Wholesale","Pack"))+'<small>'+number(x.p.wholesaleMarkup)+'% markup</small>']),(owner()?'<div class="invoice-actions">'+btn("Edit product","edit-product","compact",'data-id="'+esc(x.p.id)+'"')+'</div>':"")])) )+pager(rows);
}
function updateList(){if(tab==="Sales")$("#stock-list").innerHTML=salesTable(filtered());else $("#stock-list").innerHTML=productsTable(filtered(),tab==="Inventory")}
function modalBox(title,body,footer=""){modal.innerHTML='<div class="overlay"><div class="dialog"><div class="dialog-head"><h2>'+esc(title)+'</h2><button type="button" data-action="close" class="iconbutton" aria-label="Close">✕</button></div><div class="dialog-body" id="modal-body">'+body+'</div>'+footer+'</div></div>'}
function productEditor(id){
 if(!owner())return;
 const p=state.products.find(p=>p.id===id)||{id:"",code:"",supplierCode:"",supplierName:"",name:"",unit:"PCS",pack:1,cost:null,retailMarkup:60,wholesaleMarkup:40,hsn:"",reorder:null,opening:tab==="Purchases"?0:null,openingDate:tab==="Purchases"?$("#purchase-form [name=date]")?.value||today():today(),gst:null};
 const packs=p.opening===null?"":Math.floor(Number(p.opening)/(p.pack||1)),loose=p.opening===null?"":Calc.stockRound(Number(p.opening)-packs*(p.pack||1));
 const locked=!!p.id&&([...state.purchases,...(state.voidedPurchases||[])].some(m=>m.productId===p.id)||Calc.allInvoiceProducts(state).some(i=>i.lines.some(l=>l.productId===p.id)));
 const lock=locked?' readonly aria-readonly="true"':'';
 const image=photoFor(p);
 const editorThumb=image?'<span class="product-thumb"><img src="'+image+'" alt="Current product photo"></span>':'<span class="product-placeholder">—</span>';
 modalBox(id?"Edit product":"Add product",'<form id="product-form" novalidate><input type="hidden" name="id" value="'+esc(p.id)+'"><div class="form-grid">'+field("Your product code",input("code",p.code,"text","required"))+field("Supplier code",input("supplierCode",p.supplierCode))+field("Opening / preferred supplier",supplierInput("supplierName",p.supplierName||""),true)+field("Product name / variant",input("name",p.name,"text","required"),true)+field("Stock unit",input("unit",p.unit,"text","required"+lock))+field("Units per pack",input("pack",p.pack,"number",'min="1" max="100000" step="1" required'+lock))+'</div><section class="stock-readout"><div><small>Available stock after save</small><strong id="current-stock-preview">'+number(stats(p,state).stock)+'</strong><small id="current-pack-preview">'+packText(stats(p,state).stock,p.pack)+'</small></div>'+(p.id&&p.pack&&p.opening!==null?'<div class="stock-input">'+field("Edit current stock ("+p.unit+")",input("currentStock",stats(p,state).stock,"number",'min="0" max="10000000000" step="'+(p.unit.toUpperCase()==="KG"?"0.000001":"1")+'" required'))+'<small>Enter the actual available quantity, not the difference. Save product to apply.</small></div>':"")+'</section><h3>Original opening stock</h3><div class="form-grid">'+field("Opening date",input("openingDate",p.openingDate||today(),"date",'max="'+today()+'"'+lock))+field("Complete packs",input("packs",packs,"number",'min="0" step="1"'+lock))+field("Loose units",input("loose",loose,"number",'min="0" step="any"'+lock))+'<div class="metric mini"><small>Total opening units</small><strong id="opening-preview">'+number(p.opening)+'</strong></div></div><p class="hint">Leave both quantities empty if the stock has not been counted; enter 0 for confirmed zero.'+(locked?' Stock unit, pack and opening count are locked after transactions. Use the editable current stock field above instead.':'')+'</p><h3>Pricing</h3>'+field("Cost per source pack (₹)",input("cost",p.cost,"number",'min="0" step="any"'))+'<div class="pricing-columns"><section class="pricing-box"><h4>Retail pricing</h4>'+field("Retail markup %",input("retailMarkup",p.retailMarkup,"number",'min="0" step="any"'))+field("Retail selling price / pack (₹)",input("retailPrice",rate(p,"Retail","Pack"),"number",'min="0" step="0.01"'))+'<div id="retail-preview" class="pricing-result"></div></section><section class="pricing-box"><h4>Wholesale pricing</h4>'+field("Wholesale markup %",input("wholesaleMarkup",p.wholesaleMarkup,"number",'min="0" step="any"'))+field("Wholesale selling price / pack (₹)",input("wholesalePrice",rate(p,"Wholesale","Pack"),"number",'min="0" step="0.01"'))+'<div id="wholesale-preview" class="pricing-result"></div></section></div><p class="hint">Edit the markup or selling price per pack to recalculate the other field.</p><h3>Tax & stock alerts</h3><div class="form-grid">'+field("HSN",input("hsn",p.hsn))+field("GST %",input("gst",p.gst,"number",'min="0" max="100" step="any"'))+field("Custom low stock limit",input("reorder",p.reorder,"number",'min="0" step="any"'))+'</div><h3>Product photo</h3><div class="photo-field">'+editorThumb+field("Product photo (optional)",'<input type="file" name="photoFile" accept="image/jpeg,image/png,image/gif,image/webp"><small>Choose a photo up to 2 MB.</small>')+'</div></form>','<div class="dialog-footer" style="display:block;flex-shrink:0"><div id="modal-error" role="alert"></div><div class="form-actions" style="margin-top:0">'+btn("Cancel","close")+'<button id="save-product" type="submit" form="product-form" class="button primary">Save product</button></div></div>');
 productPreview();
}
function productOpening(x,original){
 if(x.packs===""&&x.loose==="")return null;
 if(original&&original.opening!==null&&Number(x.pack)===original.pack){
   const packs=Math.floor(original.opening/original.pack), loose=Number((original.opening-packs*original.pack).toFixed(9));
   if(Number(x.packs||0)===packs&&Number(x.loose||0)===loose)return original.opening;
 }
 return Number((Number(x.packs||0)*Number(x.pack||0)+Number(x.loose||0)).toFixed(9));
}
function updatePriceFields(f,edited){
 for(const channel of ["retail","wholesale"]){
   const price=f.elements[channel+"Price"],markup=f.elements[channel+"Markup"],cost=Number(f.elements.cost.value);
   if(edited===price.name){
     const amount=price.valueAsNumber;
     if(price.value===""&&!price.validity.badInput){markup.value="";price.setCustomValidity("");continue}
     if(!Number.isFinite(amount)||!f.elements.cost.value||cost<=0||amount<cost){
       price.setCustomValidity("Enter a positive pack cost first. Selling price must be at least the pack cost.");continue;
     }
     price.setCustomValidity("");
     markup.value=String(Number(((amount/cost-1)*100).toFixed(10)));
   }else if(!edited||["cost","pack",channel+"Markup"].includes(edited)){
     price.setCustomValidity("");
     const m=markup.valueAsNumber;
     price.value=f.elements.cost.value!==""&&Number.isFinite(cost)&&markup.value!==""&&Number.isFinite(m)?round(cost*(1+m/100)):"";
   }
 }
}
function productPreview(edited=""){
 const f=$("#product-form");if(!f)return;
 updatePriceFields(f,edited);
 const x=formData(f),original=state.products.find(p=>p.id===x.id),opening=productOpening(x,original),p={...x,pack:x.pack?Number(x.pack):null,cost:x.cost===""?null:Number(x.cost),retailMarkup:x.retailMarkup===""?null:Number(x.retailMarkup),wholesaleMarkup:x.wholesaleMarkup===""?null:Number(x.wholesaleMarkup)};
 $("#opening-preview").textContent=number(opening);
 const live=original?stats(original,state).stock:null,changed=opening==null?null:original&&original.opening!=null&&live!=null?Calc.stockRound(live+opening-original.opening):opening;
 const count=f.elements.currentStock;
 if(count){if(edited==="currentStock")f.dataset.stockEdited="1";count.step=String(x.unit||"").toUpperCase()==="KG"?"0.000001":"1";if(f.dataset.stockEdited!=="1")count.value=changed??"";}
 const actual=count&&f.dataset.stockEdited==="1"?(count.value!==""&&Number.isFinite(count.valueAsNumber)?count.valueAsNumber:null):changed;
 $("#current-stock-preview").textContent=number(actual);$("#current-pack-preview").textContent=packText(actual,Number(x.pack));
 $("#retail-preview").innerHTML='<small>Per unit / pack</small><b>'+money(rate(p,"Retail","Unit"))+' / '+money(rate(p,"Retail","Pack"))+'</b>';
 $("#wholesale-preview").innerHTML='<small>Per unit / pack</small><b>'+money(rate(p,"Wholesale","Unit"))+' / '+money(rate(p,"Wholesale","Pack"))+'</b>';
}
function productError(message){const el=$("#modal-error");if(el)el.innerHTML=message?'<div class="alert error">'+esc(message)+'</div>':"";}
function validateProductForm(f){
 const invalid=[...f.elements].find(el=>el.willValidate&&!el.validity.valid);
 if(!invalid)return true;
 const label=invalid.closest(".field")?.querySelector("span")?.textContent||invalid.name;
 productError(label+": "+invalid.validationMessage);invalid.focus();invalid.reportValidity();return false;
}
function updateMovementPreview(){const f=$("#purchase-form");if(!f)return;const x=formData(f),p=state.products.find(p=>p.id===x.productId),amount=Number(x.packs||0)*(p?.pack||0)+Number(x.loose||0),current=p?stats(p,state).stock:null,delta=["Remove stock","Supplier return"].includes(x.kind)?-amount:amount;
 $("#movement-preview").textContent=p&&current!=null?"Current "+number(current)+" ("+packText(current,p.pack)+") → after movement "+number(Calc.stockRound(current+delta))+" ("+packText(Calc.stockRound(current+delta),p.pack)+")":number(amount)+" base units";
}
function setStockEditor(id){
 if(!owner())return;const p=state.products.find(p=>p.id===id);if(!p)return;
 const current=stats(p,state).stock;
 if(current===null||!p.pack||!p.unit){productEditor(id);return;}
 modalBox("Set current stock",'<form id="set-stock-form"><input type="hidden" name="productId" value="'+esc(p.id)+'"><p><strong>'+esc(p.code+" · "+p.name)+'</strong></p><div class="stock-readout"><div><small>Current available stock</small><strong>'+number(current)+' '+esc(p.unit)+'</strong><small>'+packText(current,p.pack)+'</small></div></div>'+field("Actual stock count ("+p.unit+")",input("target",current,"number",'min="0" max="10000000000" step="'+(p.unit.toUpperCase()==="KG"?"0.000001":"1")+'" required'))+'<div class="metric mini"><small>New stock / change</small><strong id="stock-set-preview"></strong></div>'+field("Reason (optional)",'<textarea name="reason" maxlength="500" rows="2" placeholder="Physical stock count"></textarea>')+'<p class="hint">The difference will be recorded as a stock correction. Original opening stock and saved invoices remain unchanged.</p><div id="modal-error" role="alert"></div><div class="form-actions">'+btn("Cancel","close")+'<button class="button primary" id="save-stock-count">Save stock count</button></div></form>');
 updateStockSetPreview();
}
function updateStockSetPreview(){
 const f=$("#set-stock-form");if(!f)return;const x=formData(f),p=state.products.find(p=>p.id===x.productId),old=p?stats(p,state).stock:null,target=x.target===""?null:Number(x.target),valid=p&&old!==null&&target!==null&&Number.isFinite(target)&&target>=0&&target===Calc.stockRound(target)&&(p.unit.toUpperCase()==="KG"||Number.isInteger(target));
 const delta=valid?Calc.stockRound(target-old):0;
 $("#stock-set-preview").textContent=valid?number(target)+" "+p.unit+" · "+packText(target,p.pack)+" · "+(delta>0?"+":"")+number(delta)+" units":"Enter valid non-negative stock";
 $("#save-stock-count").disabled=!valid||delta===0||busy;
}
function showPurchaseVoid(id){
 if(!owner())return;const m=state.purchases.find(m=>m.id===id),p=state.products.find(p=>p.id===m?.productId);if(!m||!p)return;
 const before=stats(p,state).stock,after=Calc.stockRound(before-Number(m.qty)),allowed=after>=0;
 modalBox("Delete stock movement",'<form id="void-purchase-form"><input type="hidden" name="id" value="'+esc(id)+'"><p><strong>'+esc(p.code+" · "+p.name)+'</strong> · '+esc(m.kind)+' · '+esc(m.date)+'</p><div class="stock-readout"><div><small>Current stock</small><strong>'+number(before)+' '+esc(p.unit)+'</strong><small>After deletion: '+number(after)+' '+esc(p.unit)+' · '+packText(after,p.pack)+'</small></div></div>'+(allowed?'<p>The original movement is removed from current stock, but retained in Deleted stock movements. Product prices are not changed.</p>':'<div class="alert error">This deletion would make stock negative. Correct the related sale or stock count first.</div>')+field("Deletion reason",'<textarea name="reason" required maxlength="500" rows="2"></textarea>')+'<div id="modal-error" role="alert"></div><div class="form-actions">'+btn("Keep movement","close")+'<button class="button danger" '+(allowed?"":"disabled")+'>Delete &amp; adjust stock</button></div></form>');
}
function choosePurchaseProduct(id){
 const f=$("#purchase-form"),p=state.products.find(p=>p.id===id);if(!f)return;
 f.querySelector('[name=productId]').value=p?.id||"";
 if(f.querySelector('[name=cost]'))f.querySelector('[name=cost]').value=p?.cost??"";
 const last=[...state.purchases].reverse().find(m=>m.productId===id&&m.kind==="Purchase"&&m.supplier);
 f.querySelector('[name=supplier]').value=p?.supplierName||last?.supplier||"";
 updateMovementPreview();
}
function renderPurchases(el){
 el.innerHTML=heading("Purchases","Receive stock, record adjustments and supplier returns.",owner()?btn("+ Add new product","add-product","primary"):"")+'<section class="panel form-panel"><h2>New stock movement</h2><form id="purchase-form"><div class="form-grid three">'+field("Product",dropdown("productId","",'required'),true)+field("Date",input("date",today(),"date",'required max="'+today()+'"'))+field("Movement",select("kind",owner()?["Purchase","Add stock","Remove stock","Supplier return"]:["Purchase"],"Purchase"))+field("Supplier name",supplierInput("supplier","",'required'))+field("Complete packs",input("packs",0,"number",'required min="0" step="1"'))+field("Loose units",input("loose",0,"number",'required min="0" step="any"'))+(owner()?field("Cost/pack (₹)",input("cost","","number",'min="0" step="any"')):"")+field("Remarks",input("notes"),true)+'</div><div class="form-actions">'+(owner()?'<label class="check"><input name="updateCost" type="checkbox" checked> Update current cost for purchases</label>':'<span class="muted">Owner will complete purchase cost.</span>')+'<strong id="movement-preview">0 base units</strong><button class="button primary">Save movement</button></div></form></section><section class="panel"><div class="section-heading"><h2>Stock movement history</h2>'+select("purchaseSupplierFilter",supplierOptions(),purchaseSupplierFilter,'id="purchase-supplier-filter" aria-label="Filter movement history by supplier"')+'</div><div id="purchase-history">'+movementTable(state.purchases.filter(m=>supplierMatches(m.supplier,purchaseSupplierFilter)))+'</div></section>'+(owner()&&(state.voidedPurchases||[]).length?'<section class="panel"><h2>Deleted stock movements</h2>'+table(["Date","Product / SKU","Movement","Original net units","Deleted on","Reason"],[...state.voidedPurchases].reverse().map(m=>{const p=state.products.find(p=>p.id===m.productId);return row([esc(m.date),p?prodCell(p):esc(m.productId),esc(m.kind),number(m.qty),esc(String(m.voidedAt||"").slice(0,10)),esc(m.voidReason)])}))+'</section>':"");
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
function invoiceActions(i){return '<div class="invoice-actions">'+btn("View / print","receipt","compact",'data-id="'+esc(i.id)+'"')+(owner()?btn("Edit","edit-invoice","compact",'data-id="'+esc(i.id)+'"')+btn("Delete","void-invoice","compact danger",'data-id="'+esc(i.id)+'"'):"")+'</div>'}
function renderSales(el){
 const views=owner()?["Summary","Invoices","Cancelled","Revisions"]:["Summary","Invoices"];
 if(!views.includes(salesView))salesView="Summary";
 let content;
 if(salesView==="Summary")content='<section class="panel">'+toolbar()+'<div id="stock-list">'+salesTable(filtered())+'</div></section>';
 else if(salesView==="Cancelled"){
   const records=(state.voidedInvoices||[]),visible=records.filter(i=>showClearedInvoices?!!i.clearedAt:!i.clearedAt);
   content='<section class="panel"><div class="section-heading"><h2>'+(showClearedInvoices?"Cleared invoice history":"Cancelled invoices")+'</h2><div class="invoice-actions">'+btn(showClearedInvoices?"Back to cancelled":"Show cleared history","toggle-cleared","compact")+(!showClearedInvoices&&visible.length?btn("Clear cancelled invoices","clear-cancelled","compact danger"):"")+'</div></div><p class="hint">Suggested next invoice: <strong>'+esc(nextInvoiceNumber())+'</strong>. Release unused numbers only for invoices never issued or reported. Clearing hides records, but does not change stock or release issued numbers.</p>'+table(["Invoice","Date","Party","Total","Number","Reason",""],[...visible].reverse().map(i=>row([esc(i.number),esc(i.date),esc(i.party),money(i.total),i.numberReleased?'<span class="pill good">Released</span>':'<span class="pill warn">Reserved</span>',esc(i.voidReason),'<div class="invoice-actions">'+btn("View copy","receipt","compact",'data-id="'+esc(i.id)+'" data-scope="void"')+(!i.numberReleased?btn("Release number","release-invoice-number","compact",'data-id="'+esc(i.id)+'"'):"")+'</div>'])))+'</section>';
 }
 else if(salesView==="Revisions")content='<section class="panel"><div class="section-heading"><h2>Previous invoice versions</h2></div>'+table(["Invoice","Changed","Reason","Previous total",""],(state.invoiceAudit||[]).map((a,index)=>({a,index})).reverse().map(({a,index})=>row([esc(a.before.number),esc(String(a.changedAt||"").slice(0,10)),esc(a.reason),money(a.before.total),btn("View previous version","receipt","compact",'data-id="'+index+'" data-scope="audit"')])))+'</section>';
 else content='<section class="panel"><div class="section-heading"><h2>Saved invoices</h2>'+btn("Export invoices","export-invoices")+'</div>'+table(["Invoice","Date","Party","Items","GST","Total",""],[...state.invoices].reverse().map(i=>row([esc(i.number)+(i.updatedAt?'<small>Revised</small>':""),esc(i.date),esc(i.party),i.lines.length,money(i.tax),money(i.total),invoiceActions(i)])))+'</section>';
 el.innerHTML=heading("Sales","Units sold, last sale date and saved invoices.",btn("+ New invoice","new-invoice","primary"))+'<div class="segmented">'+views.map(v=>'<button data-action="sales-view" data-view="'+v+'" class="'+(salesView===v?"selected":"")+'">'+v+'</button>').join("")+'</div>'+content;
}
function salesTable(rows){return table(["Product / SKU","Sold units","Current stock","Last sale date","Days without sale","Remark"],pageRows(rows).map(x=>row([prodCell(x.p),number(x.sales)+" "+esc(x.p.unit),number(x.stock),esc(x.latest||"—"),number(x.age),pill(x.remark)])))+pager(rows)}
function invoiceRateInput(l){
 const p=state.products.find(p=>p.id===l.productId),manual=owner()&&l.override!==""&&l.override!=null,automatic=p?rate(p,l.channel,l.basis):null;
 return input("override",manual?l.override:automatic??"","number",'min="0" step="any" placeholder="Select item" aria-label="Item price for selected unit or pack" data-rate-mode="'+(manual?"manual":"auto")+'" '+(owner()?'title="Automatically filled. Edit to override; clear to restore automatic price."':"readonly"));
}
function invoiceRows(){return draft.lines.map((l,i)=>row([String(i+1),dropdown("productId",l.productId,'data-line="'+i+'" required')+input("originalLine",l.originalLine??"","hidden")+'<div class="line-photo"></div><small class="line-stock"></small>',select("channel",["Retail","Wholesale"],l.channel),select("basis",[["Unit","Per pc/unit"],["Pack","Per pack"]],l.basis),input("qty",l.qty,"number",'min="0.001" step="any" required'),'<span class="availability"></span>',invoiceRateInput(l),input("gst",l.gst,"number",'min="0" max="100" step="any" placeholder="Auto" '+(owner()?"":"readonly")),'<b class="line-total"></b>',btn("×","remove-line","compact",'data-index="'+i+'" aria-label="Remove invoice item" title="Remove or clear item"')])).join("")}
function nextInvoiceNumber(){return Calc.nextInvoiceNumber(Calc.invoiceNumbers(state))}
function editingConflict(){if(!editingInvoice)return false;const latest=state.invoices.find(i=>i.id===editingInvoice.id);return !latest||JSON.stringify(latest)!==JSON.stringify(editingInvoice);}
function beginInvoiceEdit(id){
 if(!owner())return;const i=state.invoices.find(i=>i.id===id);if(!i)return;
 if(tab==="New invoice"&&$("#invoice-form")&&(collectInvoice().party||collectInvoice().lines.some(l=>l.productId))&&!confirm("Replace the current unsaved invoice draft?"))return;
 editingInvoice=structuredClone(i);autoInvoiceNumber="";
 draft={number:i.number,date:i.date,party:i.party,address:i.address||"",gstin:i.gstin||"",phone:i.phone||"",taxMode:i.taxMode,reason:"",lines:i.lines.map((l,n)=>({productId:l.productId,channel:l.channel,basis:l.basis,qty:String(l.qty),override:String(l.rate),gst:i.taxMode==="No GST"?"":String(l.gst),originalLine:String(n)}))};
 appliedCustomerKey="";lastPartyName=Calc.normalizeName(i.party);modal.innerHTML="";tab="New invoice";message=error="";render();
}
function showInvoiceVoid(id){
 if(!owner())return;const i=state.invoices.find(i=>i.id===id);if(!i)return;
 modalBox("Delete / cancel "+i.number,'<form id="void-invoice-form"><input type="hidden" name="invoiceId" value="'+esc(i.id)+'"><p>Stock will be restored and the original entry kept for your records.</p><fieldset class="void-options"><legend>Was this invoice issued?</legend><label class="check"><input type="radio" name="releaseNumber" value="true" required> <span><strong>No — delete an unissued/test invoice</strong><small>Release its invoice number for reuse. Only choose if it was never sent, given to a customer or reported.</small></span></label><label class="check"><input type="radio" name="releaseNumber" value="false" required> <span><strong>Yes — cancel an issued invoice</strong><small>Keep its number reserved. For issued tax invoices, check the proper correction with your accountant.</small></span></label></fieldset>'+field("Reason (optional)",'<textarea name="reason" maxlength="500" rows="2" placeholder="Optional"></textarea>')+'<div id="modal-error" role="alert"></div><div class="form-actions">'+btn("Keep invoice","close")+'<button class="button danger">Delete / cancel & restore stock</button></div></form>');
}
function showReleaseNumber(id){
 if(!owner())return;const i=(state.voidedInvoices||[]).find(i=>i.id===id);if(!i||i.numberReleased)return;
 modalBox("Release "+i.number,'<form id="release-number-form"><input type="hidden" name="id" value="'+esc(id)+'"><p>Release this number for future use without changing stock or removing the cancellation history.</p><label class="check"><input type="checkbox" name="confirmUnissued" required> I confirm this invoice was never sent, given to a customer or reported.</label><div id="modal-error" role="alert"></div><div class="form-actions">'+btn("Keep reserved","close")+'<button class="button primary">Release number</button></div></form>');
}
function bankSource(store,allowCurrent=true){
 const has=Calc.bankFields.some(([key])=>String(store?.[key]||"").trim());
 return has||!allowCurrent?store||{}:state.settings;
}
function bankDetailsMarkup(store,allowCurrent=true,printed=false){
 const bank=bankSource(store,allowCurrent),fields=Calc.bankFields.filter(([key])=>String(bank?.[key]||"").trim());
 if(!fields.length)return printed?"":'<p class="muted">Bank details are not set. Add your bank information to show it at the bottom of the printed invoice.</p>';
 return '<dl>'+fields.map(([key,label])=>'<div><dt>'+esc(label.replace(" (optional)",""))+'</dt><dd>'+esc(bank[key])+'</dd></div>').join("")+'</dl>';
}
function bankEditor(id="",scope="active"){
 if(!owner())return;if($("#invoice-form"))draft=collectInvoice();
 const s=state.settings;
 modalBox("Invoice bank details",'<form id="bank-form"><input type="hidden" name="receiptId" value="'+esc(id)+'"><input type="hidden" name="receiptScope" value="'+esc(scope)+'"><p>Save your shop payment details once. They appear in new invoices and on active saved invoices without a previous bank snapshot.</p><div class="form-grid">'+Calc.bankFields.map(([key,label,limit])=>field(label,input(key,s[key]||"","text",'maxlength="'+limit+'" autocomplete="off"'))).join("")+'</div><div id="modal-error" role="alert"></div><div class="form-actions">'+btn("Cancel","close")+'<button class="button primary">Save bank details</button></div></form>');
}
function renderInvoice(el){
 if(!editingInvoice&&(!draft.number||draft.number===autoInvoiceNumber)){draft.number=nextInvoiceNumber();autoInvoiceNumber=draft.number;}
 const store=editingInvoice?.store??state.settings;
 el.innerHTML=heading(editingInvoice?"Edit invoice "+editingInvoice.number:"New invoice",editingInvoice?"Revise the saved bill and adjust only the stock difference. Original invoice is retained.":"Save a bill to deduct stock immediately and keep a permanent record.",editingInvoice?btn("Cancel edit","cancel-invoice-edit"):"")+'<form id="invoice-form"><section class="panel invoice-head"><div><div class="invoice-brand">'+logoMarkup(store)+'<h2>'+esc(store.store)+'</h2></div><p>'+esc(store.address||"Set store address in Settings")+'</p><p>GSTIN: '+esc(store.gstin||"Not entered")+'</p><p>'+esc(store.phone)+'</p></div><div class="form-grid">'+field("Invoice number",input("number",draft.number,"text",'required maxlength="65"'+(editingInvoice?" readonly":""))+'<small id="invoice-number-status" aria-live="polite">Editable · next number is suggested automatically.</small>')+field("Invoice date",input("date",draft.date,"date",'max="'+today()+'" required'))+field("Party name",input("party",draft.party,"text",'required autocomplete="off" placeholder="Type customer name or phone"')+'<div id="customer-suggestions" aria-live="polite"></div>',true)+field("Party address",input("address",draft.address),true)+field("Party GSTIN",input("gstin",draft.gstin))+field("Party phone",input("phone",draft.phone))+field("GST treatment",select("taxMode",["No GST","CGST + SGST","IGST"],draft.taxMode),true)+(editingInvoice?field("Revision reason",'<textarea name="reason" required maxlength="500" rows="2">'+esc(draft.reason||"")+'</textarea>',true):"")+'</div></section><section class="panel"><div class="section-heading"><h2>Invoice items</h2>'+btn("+ Add line","add-line")+'</div><div class="table-scroll invoice-scroll"><table class="invoice-table"><thead><tr>'+["Sr.","Product / SKU","Channel","Unit / pack","Qty","Availability","Unit / pack price (₹)","GST %","Total",""].map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody id="invoice-lines">'+invoiceRows()+'</tbody></table></div><div class="invoice-total"><div>Taxable <b id="taxable">₹0</b></div><div>GST <b id="tax">₹0</b></div><div class="total-due">Total <b id="total">₹0</b></div><button id="save-invoice" class="button primary">'+(editingInvoice?"Save revised invoice":"Save invoice & deduct stock")+'</button></div></section></form>';
 lastPartyName=Calc.normalizeName(draft.party);customerResults();invoicePreview();
}
function collectInvoice(){const f=$("#invoice-form");if(!f)return draft;const x={};if(editingInvoice){x.id=editingInvoice.id;x.reason=f.querySelector("[name=reason]")?.value||"";}["number","date","party","address","gstin","phone","taxMode"].forEach(k=>x[k]=f.querySelector('[name="'+k+'"]').value);x.lines=[...f.querySelectorAll("#invoice-lines tr")].map(tr=>Object.fromEntries(["productId","channel","basis","qty","override","gst","originalLine"].map(k=>{const field=tr.querySelector('[name="'+k+'"]');return [k,k==="override"&&(!owner()||field.dataset.rateMode!=="manual")?"":field.value]})));return x}
function invoicePreview(activeRate=null){
 const f=$("#invoice-form");if(!f)return;draft=collectInvoice();const stockState=editingInvoice?{...state,invoices:state.invoices.filter(i=>i.id!==editingInvoice.id)}:state;const needs={},all=draft.lines.map(l=>{const p=state.products.find(p=>p.id===l.productId),qty=Number(l.qty||0),base=qty*(l.basis==="Pack"?p?.pack||0:1);if(p)needs[p.id]=(needs[p.id]||0)+base;return {p,base,l,qty}});let taxable=0,tax=0,ready=true;
 f.querySelectorAll("#invoice-lines tr").forEach((tr,i)=>{
 const {p,base,l,qty}=all[i],stock=p?stats(p,stockState).stock:null,available=p&&p.pack&&stock!==null&&qty>0&&needs[p.id]<=stock+1e-8;let remark=!p?"Select item":stock===null||!p.pack?"Count stock":qty<=0?"Enter qty":available?"Available":"Unavailable";
 tr.querySelector(".line-photo").innerHTML=p?thumb(p):"";
 tr.querySelector(".line-stock").textContent=p?number(p.pack)+" "+p.unit+"/pack · "+number(stock)+(editingInvoice?" available for edit":" in stock")+" · "+packText(stock,p.pack):"";
 tr.querySelector(".availability").innerHTML=pill(remark);
 const r=l.override!==""?Number(l.override):p?rate(p,l.channel,l.basis):null,gst=draft.taxMode==="No GST"?0:l.gst!==""?Number(l.gst):p?.gst??null;
 const priceInput=tr.querySelector('[name=override]');
 if(priceInput.dataset.rateMode!=="manual"&&priceInput!==activeRate)priceInput.value=r===null?"":String(r);
 priceInput.placeholder=r===null?(p?"Set price":"Select item"):String(r);
 priceInput.title=priceInput.dataset.rateMode==="manual"?"Custom price. Clear the field and leave it to restore the product price.":"Automatic product price"+(owner()?". Edit if needed.":"");
 tr.querySelector('[name=gst]').placeholder=gst===null?"Set %":String(gst);
 tr.querySelector('[name=gst]').disabled=draft.taxMode==="No GST";
 const amount=r===null?0:round(qty*r),t=gst===null?0:round(amount*gst/100);taxable+=amount;tax+=t;tr.querySelector(".line-total").textContent=money(amount+t);if(!available||r===null||!Number.isFinite(r)||r<0||priceInput.validity?.badInput||gst===null||gst>100)ready=false;
 });const invNo=draft.number.trim().toLowerCase(),duplicate=Calc.invoiceNumbers(state).some(i=>(!editingInvoice||i.id!==editingInvoice.id)&&i.number.trim().toLowerCase()===invNo),conflict=editingConflict();$("#invoice-number-status").textContent=conflict?"This invoice changed on another device. Cancel edit and reopen it.":duplicate?"This invoice number is already used or cancelled. Suggested: "+nextInvoiceNumber():editingInvoice?"Original invoice number is preserved.":"Editable · next number is suggested automatically.";$("#invoice-number-status").classList.toggle("number-warning",duplicate||conflict);ready=ready&&!!invNo&&!duplicate&&!conflict;$("#taxable").textContent=money(taxable);$("#tax").textContent=money(tax);$("#total").textContent=money(taxable+tax);$("#save-invoice").disabled=!ready||busy;
}
function renderSettings(el){
 const s=state.settings;
 el.innerHTML=heading("Settings","Store details, stock alerts and private data import.")+'<section class="panel form-panel"><h2>Store details</h2><form id="settings-form"><div class="form-grid">'+field("Store name",input("store",s.store,"text","required"))+field("Phone",input("phone",s.phone))+field("Address",'<textarea name="address" required rows="3">'+esc(s.address)+'</textarea>',true)+field("GSTIN",input("gstin",s.gstin))+'</div><h2>Store logo</h2><div class="logo-editor">'+logoMarkup(s)+field("Upload new logo",'<input name="logoFile" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPG or WebP up to 5 MB; resized for the website and invoices.</small>')+'</div><label class="check logo-reset"><input type="checkbox" name="resetLogo"> Use original Kalakriti logo</label><h2>Invoice bank details</h2><p class="hint settings-hint">Enter your business payment details. Only filled fields appear in the invoice footer; they are saved with each new invoice.</p><div class="form-grid">'+Calc.bankFields.map(([key,label,limit])=>field(label,input(key,s[key]||"","text",'maxlength="'+limit+'"'))).join("")+'</div><h2>Inventory alerts</h2><div class="form-grid">'+field("Low stock below (base units)",input("low",s.low,"number",'min="0" step="any" required'))+field("Dead stock days",input("dead",s.dead,"number",'min="1" step="1" required'))+'</div><div class="form-actions"><button class="button primary">Save settings</button></div></form></section><section class="panel form-panel"><h2>Private data</h2><p>Import the supplied product JSON into a new empty inventory. Never upload that file into a public repository.</p><div class="form-actions"><input id="import-file" type="file" accept=".json,application/json" '+(state.products.length?"disabled":"")+'>'+btn("Import products","import","primary",state.products.length?"disabled":"")+btn("Download data backup","backup")+'</div><p class="hint">Export includes the current products, stock movements, invoice history and settings. Product import is not a full transaction restore.</p></section>';
}
function printReceipt(id,scope="active"){
 const i=scope==="void"&&owner()?(state.voidedInvoices||[]).find(i=>i.id===id):scope==="audit"&&owner()?(state.invoiceAudit||[])[Number(id)]?.before:state.invoices.find(i=>i.id===id);if(!i)return;
 const archive=scope==="void"?(i.numberReleased?"DELETED – unissued; number released":"CANCELLED – not a valid bill"):scope==="audit"?"PREVIOUS VERSION – superseded":"";

 const store=i.store||{},isGst=i.taxMode!=="No GST",bank=bankSource(store,scope==="active"),hasOldBank=Calc.bankFields.some(([key])=>String(store[key]||"").trim());
 const address=v=>esc(v||"").replace(/\n/g,"<br>");
 const bankMarkup=bankDetailsMarkup(bank,false,true);
 const bankFooter=bankMarkup?'<footer class="receipt-bank"><h3>Bank & payment details</h3>'+bankMarkup+'</footer>':"";
 const bankButton=owner()&&scope==="active"&&!hasOldBank?btn(bankMarkup?"Edit bank details":"Add bank details","bank-edit","compact",'data-id="'+esc(id)+'" data-scope="active"'):"";

 const taxRows=i.taxMode==="CGST + SGST"?'<div>CGST <b>'+money(round(i.tax/2))+'</b></div><div>SGST <b>'+money(round(i.tax-round(i.tax/2)))+'</b></div>':isGst?'<div>'+esc(i.taxMode==="IGST"?"IGST":"GST")+' <b>'+money(i.tax)+'</b></div>':"";
 const lines=i.lines.map((l,n)=>row([n+1,'<strong>'+esc(l.name)+'</strong><small>'+esc(l.code)+(l.hsn?' · HSN '+esc(l.hsn):"")+'</small>',esc(l.channel),number(l.qty)+" "+esc(l.basis==="Pack"?"pk":l.unit),money(l.rate),number(l.gst)+"%",money(l.total)]));
 modal.innerHTML='<div class="overlay receipt-overlay"><div class="dialog receipt"><div class="dialog-head no-print"><h2>'+(archive?esc(archive):"Saved invoice")+'</h2><div class="receipt-actions">'+bankButton+btn("Print invoice","print","primary")+btn("Close","close")+'</div></div><article class="printable'+(bankFooter?' has-bank-footer':'')+'">'+(archive?'<div class="archive-mark">'+esc(archive)+'</div>':"")+'<header class="receipt-header"><div class="receipt-company">'+logoMarkup(store)+'<div><h2>'+esc(store.store)+'</h2><div>'+address(store.address)+'</div>'+(store.gstin?'<div>GSTIN: '+esc(store.gstin)+'</div>':"")+(store.phone?'<div>Phone: '+esc(store.phone)+'</div>':"")+'</div></div><div class="receipt-meta"><h1>'+ (isGst?"Tax invoice":"Invoice")+'</h1><dl><div><dt>Invoice no.</dt><dd>'+esc(i.number)+'</dd></div><div><dt>Date</dt><dd>'+esc(i.date)+'</dd></div>'+(isGst?'<div><dt>Tax</dt><dd>'+esc(i.taxMode)+'</dd></div>':"")+'</dl></div></header><section class="bill-to"><small>Bill to</small><strong>'+esc(i.party)+'</strong>'+(i.address?'<div>'+address(i.address)+'</div>':"")+(i.gstin?'<div>GSTIN: '+esc(i.gstin)+'</div>':"")+(i.phone?'<div>Phone: '+esc(i.phone)+'</div>':"")+'</section><div class="receipt-items">'+table(["#","Item / HSN","Type","Qty","Rate","GST","Amount"],lines)+'</div><div class="receipt-balance"><div class="receipt-total"><div>Subtotal <b>'+money(i.taxable)+'</b></div>'+taxRows+'<div class="total-due">Grand total <b>'+money(i.total)+'</b></div></div></div>'+bankFooter+'</article></div></div>';
}
function download(name,data,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function csv(name,rows){download(name,"\ufeff"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/^[=+@-]/,m=>typeof v==="number"?m:"'"+m).replaceAll('"','""')+'"').join(",")).join("\r\n"),"text/csv")}
function sameProduct(a,b){
 if(!a||!b)return a===b;
 const keys=["id","code","supplierCode","supplierName","name","unit","pack","cost","retailMarkup","wholesaleMarkup","hsn","reorder","opening","openingDate","gst"];
 return keys.every(k=>(a[k]??"")===(b[k]??""));
}
async function mutate(action,payload){
 if(busy)return false;
 if(!owner()&&!["invoice","purchase"].includes(action)){notify("Owner access required.",true);return false}
 busy=true;notify("");
 const before=state,original=action==="product"?before.products.find(p=>p.id===payload.id):null;
 try{
   Calc.apply(state,action,payload);
   try{state=await DB.save(state.revision,action,payload)}
   catch(e){
     if(action!=="product"||!/changed on another device|refresh your inventory/i.test(e.message))throw e;
     const latest=await DB.load(state.revision),current=latest.products.find(p=>p.id===payload.id);
     state=latest;
     if(!sameProduct(original,current)||(Object.hasOwn(payload,"currentStock")&&(!original||!current||stats(original,before).stock!==stats(current,latest).stock))||(Object.hasOwn(payload,"photo")&&before.photos?.[payload.id]!==latest.photos?.[payload.id])){
       const form=$("#product-form");if(form)form.dataset.conflict="1";
       throw Error("This product was changed on another device. Close and reopen the product to review the latest values. Your current entries are still here.");
     }
     Calc.apply(state,action,payload);
     state=await DB.save(state.revision,action,payload);
   }
   message=action==="invoice"?"Invoice saved and stock updated.":action==="invoice-edit"?"Invoice revised and stock adjusted.":action==="invoice-void"?(payload.releaseNumber?"Unissued invoice deleted. Stock restored and number released.":"Invoice cancelled and stock restored."):action==="invoice-release"?"Invoice number released. Next suggested number: "+nextInvoiceNumber()+".":action==="invoice-clear"?"Cancelled invoices cleared from the list. History retained.":action==="bank-settings"?"Invoice bank details saved.":action==="stock-set"?"Stock count saved. Inventory and billing updated.":action==="purchase-void"?"Stock movement deleted and balance adjusted.":action==="product"?"Product saved. Inventory and selling prices have been updated.":"Changes saved.";
   return true;
 }catch(e){notify(e.message,true);productError(e.message);return false}
 finally{busy=false}
}
function refreshInvoiceControls(){
 const f=$("#invoice-form");if(!f)return;
 const numberField=f.querySelector('[name="number"]');
 if(!editingInvoice&&(!numberField.value||numberField.value===autoInvoiceNumber)){autoInvoiceNumber=nextInvoiceNumber();numberField.value=autoInvoiceNumber;}
 for(const sel of f.querySelectorAll('[name="productId"]')){const selected=sel.value,options=[["","Select product…"],...sorted().map(p=>[p.id,p.code+" · "+p.name])];sel.innerHTML=options.map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join("");sel.value=selected;}
 invoicePreview();
}
function closeModal(){if(busy||$("#product-form")?.dataset.saving==="1")return;const wasProduct=!!$("#product-form");modal.innerHTML="";if(wasProduct&&state)render();}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&modal.innerHTML){e.preventDefault();closeModal();}});
let syncing=false;
async function syncWorkspace({force=false,redraw=true,navigation=false}={}){
 if(!state||busy||syncing||DB.isDemo()||modal.innerHTML)return false;
 syncing=true;const before=state;
 try{
   const latest=await DB.load(force?undefined:before.revision);
   // A late background request must never overwrite a newer saved revision or an active form.
   if(!state||busy||state!==before||modal.innerHTML)return false;
   const changed=latest.revision!==before.revision;
   if(changed||force){
     // Background sync may finish after the user has moved to another tab.
     // Never wipe a purchase/settings/account form being edited, or rebuild
     // a native select whilst the touch user is operating it.
     if(redraw&&!force){
       const screen=$("#screen"),focused=document.activeElement;
       if(screen?.querySelector("form")&&tab!=="New invoice"&&(screenFormEdited||screen.contains(focused)))return false;
       if(tab==="New invoice"&&focused?.matches("#invoice-form select"))return false;
       // Keep the search/filter focus on read-only lists rather than rebuilding it.
       if(focused?.matches("#screen input, #screen select")&&tab!=="New invoice")return false;
     }
     state=latest;if(redraw){if(tab==="New invoice"&&$("#invoice-form"))refreshInvoiceControls();else render();}
   }
   return true;
 }catch(err){
   if(!state||state!==before)return false;
   if(/not been enabled|sign in first|sign in again|token|jwt/i.test(err.message)){await DB.logout();state=null;draft=newInvoice();appliedCustomerKey=lastPartyName="";screenLogin(err.message)}
   else if(force||navigation)notify("Refresh failed: "+err.message,true);
   return false;
 }finally{syncing=false}
}
// Track edits to non-invoice forms so navigation refreshes cannot erase them.
for(const type of ["input","change"])document.addEventListener(type,e=>{
 if(e.target.closest?.("#screen form"))screenFormEdited=true;
},true);
document.addEventListener("submit",async e=>{
 e.preventDefault();const f=e.target,formId=f.getAttribute("id");
 if(formId==="login-form"){try{const x=formData(f);user=await DB.login(x.email,x.password);state=await DB.load();tab="Dashboard";render()}catch(err){screenLogin(err.message)}return}
 if(!state)return;
 if(formId==="product-form"){
   if(!owner()||busy||f.dataset.saving==="1"||f.dataset.conflict==="1")return;
   productError("");if(!validateProductForm(f))return;
   const x=formData(f),file=f.querySelector('[name=photoFile]')?.files[0],save=$("#save-product");
   delete x.photoFile;delete x.retailPrice;delete x.wholesalePrice;
   if(f.dataset.stockEdited!=="1")delete x.currentStock;
   x.opening=productOpening(x,state.products.find(p=>p.id===x.id));
   f.dataset.saving="1";save.disabled=true;save.textContent="Saving…";
   try{
     if(file){
       if(file.size>2000000||!["image/jpeg","image/png","image/gif","image/webp"].includes(file.type))throw Error("Choose JPG, PNG, GIF or WebP up to 2 MB.");
       x.photo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error("Could not read this photo."));reader.readAsDataURL(file)});
     }
     const purchaseDraft=tab==="Purchases"&&!x.id&&$("#purchase-form")?formData($("#purchase-form")):null;
     if(await mutate("product",x)){
       modal.innerHTML="";render();
       if(purchaseDraft){const saved=state.products.find(p=>p.code.toLowerCase()===x.code.trim().toLowerCase());if(saved){choosePurchaseProduct(saved.id);const f=$("#purchase-form");for(const key of ["date","kind","packs","loose","notes"])if(purchaseDraft[key]!=null)f.elements[key].value=purchaseDraft[key];if(purchaseDraft.supplier)f.elements.supplier.value=purchaseDraft.supplier;f.elements.supplier.required=["Purchase","Supplier return"].includes(f.elements.kind.value);if(f.elements.updateCost)f.elements.updateCost.checked=purchaseDraft.updateCost==="on";updateMovementPreview();}}
       $("#notice")?.scrollIntoView?.({block:"nearest"});
     }
   }catch(err){productError(err.message);}
   finally{if(save.isConnected){save.disabled=f.dataset.conflict==="1";save.textContent=save.disabled?"Reopen product to save":"Save product";f.dataset.saving="0";}}
   return
 }
 if(formId==="purchase-form"){const x=formData(f);x.updateCost=!!f.querySelector("[name=updateCost]")?.checked;if(await mutate("purchase",x))render();return}
 if(formId==="set-stock-form"){const x=formData(f);x.reason=x.reason.trim()||"Physical stock count";if(await mutate("stock-set",x)){modal.innerHTML="";render();}return}
 if(formId==="void-purchase-form"){const x=formData(f);if(await mutate("purchase-void",x)){modal.innerHTML="";render()}return}
 if(formId==="purchase-cost-form"){const x=formData(f);x.updateCost=!!f.querySelector("[name=updateCost]")?.checked;if(await mutate("purchase-cost",x)){modal.innerHTML="";render()}return}
 if(formId==="team-form"){try{teamData=await DB.team("add",formData(f).email);notify("Staff access enabled.");renderTeam($("#screen"))}catch(e){notify(e.message,true)}return}
 if(formId==="password-form"){const x=formData(f);if(x.password!==x.confirm){notify("Passwords do not match.",true);return}try{await DB.changePassword(x.password);f.reset();notify("Password changed.")}catch(e){notify(e.message,true)}return}
 if(formId==="settings-form"){
   if(!owner()||busy||f.dataset.saving==="1")return;f.dataset.saving="1";const x=formData(f),file=f.querySelector('[name=logoFile]')?.files[0];delete x.logoFile;delete x.resetLogo;
   try{if(file)x.logoImage=await logoFile(file);else if(f.querySelector('[name=resetLogo]')?.checked)x.logoImage="";if(await mutate("settings",x))render()}catch(err){notify(err.message,true)}finally{f.dataset.saving="0"}return
 }
 if(formId==="bank-form"){if(!owner())return;const x=formData(f),id=x.receiptId,scope=x.receiptScope;if($("#invoice-form"))draft=collectInvoice();delete x.receiptId;delete x.receiptScope;if(await mutate("bank-settings",x)){modal.innerHTML="";render();if(id)printReceipt(id,scope)}return}
 if(formId==="release-number-form"){const x=formData(f);if(x.confirmUnissued!=="on")return;if(await mutate("invoice-release",{id:x.id,confirmUnissued:true})){modal.innerHTML="";render()}return}
 if(formId==="void-invoice-form"){const x=formData(f);if(x.releaseNumber!=="true"&&x.releaseNumber!=="false")return;if(await mutate("invoice-void",{id:x.invoiceId,reason:String(x.reason||"").trim()||(x.releaseNumber==="true"?"Unissued invoice deleted":"Issued invoice cancelled"),releaseNumber:x.releaseNumber==="true"})){modal.innerHTML="";if(editingInvoice?.id===x.invoiceId)draft=newInvoice();tab="Sales";salesView="Invoices";render()}return}
 if(formId==="invoice-form"){
   if(busy||editingConflict())return;
   const previousRevision=state.revision;
   if(!DB.isDemo()){
     if(syncing){notify("Checking latest stock. Please try again in a moment.",true);return;}
     if(!(await syncWorkspace({force:false,redraw:true}))){notify("Could not verify current stock. Refresh and try again.",true);return;}
     if(tab!=="New invoice"||$("#invoice-form")!==f)return;
     if(state.revision!==previousRevision){notify("Stock and prices refreshed. Review the invoice before saving again.",true);return;}
   }
   const x=collectInvoice(),edit=!!editingInvoice;
   if(edit&&(!x.reason.trim()||!confirm("Save this invoice revision and adjust its stock? The previous version will remain in our records.")))return;
   if(await mutate(edit?"invoice-edit":"invoice",x)){const i=state.invoices.find(i=>i.number.toLowerCase()===x.number.trim().toLowerCase());draft=newInvoice();appliedCustomerKey=lastPartyName="";if(edit){tab="Sales";salesView="Invoices"}render();if(i)printReceipt(i.id)}
   else if(/changed on another device|refresh your inventory/i.test(error))syncWorkspace({force:true,redraw:true});
 }
});
document.addEventListener("input",e=>{
 const t=e.target;if(t.id==="product-search"){search=t.value;page=0;updateList()}
 if(t.closest("#product-form")){$("#product-form").dataset.dirty="1";if($("#product-form").dataset.conflict!=="1")productError("");productPreview(t.name);}
 if(t.closest("#invoice-form")){
   if(t.name==="party")matchCustomer();
   if(t.name==="override"&&owner()){t.dataset.rateMode=t.value!==""||t.validity.badInput?"manual":"auto";invoicePreview(t);}
   else invoicePreview();
 }
 if(t.closest("#purchase-form"))updateMovementPreview();
 if(t.closest("#set-stock-form")&&t.name==="target")updateStockSetPreview();
});
document.addEventListener("change",e=>{const t=e.target;
 if(t.id==="stock-filter"){filter=t.value;page=0;updateList()}
 if(t.closest("#purchase-form")&&t.name==="productId")choosePurchaseProduct(t.value);
 if(t.closest("#purchase-form")&&t.name==="kind")$("#purchase-form [name=supplier]").required=["Purchase","Supplier return"].includes(t.value);if(t.closest("#purchase-form"))updateMovementPreview();
 if(t.id==="purchase-supplier-filter"){purchaseSupplierFilter=t.value;$("#purchase-history").innerHTML=movementTable(state.purchases.filter(m=>supplierMatches(m.supplier,purchaseSupplierFilter)))}
 if(t.id==="supplier-filter"){supplierFilter=t.value;renderTab()}
 if(t.closest("#invoice-form")&&t.name==="party"){matchCustomer();invoicePreview();}
 if(t.closest("#invoice-form")&&["productId","basis","channel"].includes(t.name)){const tr=t.closest("tr");if(tr){const price=tr.querySelector('[name=override]');price.value="";price.dataset.rateMode="auto";if(t.name==="productId")tr.querySelector('[name=gst]').value="";tr.querySelector('[name=originalLine]').value="";invoicePreview()}}
});
document.addEventListener("focusout",e=>{const t=e.target;if(t.name==="override"&&t.closest("#invoice-form")&&owner()&&!t.validity.badInput){if(t.value==="")t.dataset.rateMode="auto";invoicePreview();}});
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b||busy||$("#product-form")?.dataset.saving==="1"||$("#settings-form")?.dataset.saving==="1")return;const a=b.dataset.action;
 if(a==="theme"){toggleTheme();return}
 if(a==="demo"){DB.startDemo();state=await DB.load();user=null;tab="Dashboard";render();return}
 if(a==="logout"){state=null;draft=newInvoice();appliedCustomerKey=lastPartyName="";modal.innerHTML="";busy=true;try{await DB.logout()}finally{busy=false;screenLogin()}return}
 if(!state)return;
 if(a==="nav"||a==="new-invoice"){
   if(a==="nav"&&!tabs().includes(b.dataset.tab))return;
   if(a==="new-invoice"&&editingInvoice){if(!confirm("Discard this unsaved invoice revision and start a new invoice?"))return;draft=newInvoice();appliedCustomerKey=lastPartyName="";}
   else if(tab==="New invoice")draft=collectInvoice();
   tab=a==="new-invoice"?"New invoice":b.dataset.tab;page=0;search="";filter="All statuses";message=error="";
   // Show the selected tab immediately; a slow cloud request must not
   // block subsequent taps. The existing revision guard protects saved data.
   render();
   if(!DB.isDemo())void syncWorkspace({navigation:true});
   return;
 }
 if(a==="refresh"){
   if(tab==="New invoice")draft=collectInvoice();
   if(DB.isDemo()){state=await DB.load();notify("Inventory refreshed.");render()}
   else if(await syncWorkspace({force:true,redraw:false})){notify("Inventory refreshed.");render()}
 }
 if(a==="status"){tab="Inventory";filter=b.dataset.filter;page=0;render()}
 if(a==="prev"||a==="next"){page=Math.max(0,page+(a==="next"?1:-1));updateList()}
 if(a==="add-product"||a==="edit-product"){const id=b.dataset.id;if(!DB.isDemo()&&!syncing){await syncWorkspace({redraw:false});}productEditor(id);}
 if(a==="set-stock"&&owner()){if($("#product-form")?.dataset.dirty==="1"&&!confirm("Set stock separately? Unsaved product changes will be discarded."))return;const id=b.dataset.id;if(!modal.innerHTML&&!DB.isDemo()&&!syncing)await syncWorkspace({redraw:false});setStockEditor(id);return;}
 if(a==="void-purchase"&&owner()){const id=b.dataset.id;if(!DB.isDemo()&&!syncing)await syncWorkspace({redraw:false});showPurchaseVoid(id);return;}
 if(a==="edit-invoice"){beginInvoiceEdit(b.dataset.id);return;}
 if(a==="void-invoice"){showInvoiceVoid(b.dataset.id);return;}
 if(a==="bank-edit"&&owner()){bankEditor(b.dataset.id||"",b.dataset.scope||"active");return;}
 if(a==="release-invoice-number"&&owner()){showReleaseNumber(b.dataset.id);return;}
 if(a==="toggle-cleared"&&owner()){showClearedInvoices=!showClearedInvoices;renderTab();return;}
 if(a==="clear-cancelled"&&owner()){if(confirm("Clear cancelled invoices from this list? The accounting history will remain in Show cleared history.")){if(await mutate("invoice-clear",{})){showClearedInvoices=false;render();}}return;}
 if(a==="cancel-invoice-edit"){draft=newInvoice();appliedCustomerKey=lastPartyName="";tab="Sales";salesView="Invoices";render();return;}
 if(a==="close")closeModal()
 if(a==="show-photo"){const p=state.products.find(p=>p.id===b.dataset.id),src=photoFor(p);if(src)modalBox(p.name,'<img class="large-product-photo" alt="'+esc(p.name)+'" src="'+src+'">')}
 if(a==="purchase-cost"&&owner()){const m=state.purchases.find(x=>x.id===b.dataset.id);if(m)modalBox("Purchase cost",'<form id="purchase-cost-form"><input type="hidden" name="id" value="'+esc(m.id)+'">'+field("Cost per source pack (₹)",input("cost",m.cost,"number",'required min="0" step="any"'))+'<label class="check"><input type="checkbox" name="updateCost"> Also update current product cost</label><div id="modal-error"></div><button class="button primary">Save cost</button></form>')}
 if(a==="revoke-staff"&&owner()){if(!confirm("Remove this staff member’s access to the inventory?"))return;try{teamData=await DB.team("remove",b.dataset.email);notify("Staff access removed.");renderTeam($("#screen"))}catch(e){notify(e.message,true)}}

 if(a==="choose-customer"){const c=Calc.customers(state).find(x=>x.key===b.dataset.key);applyCustomer(c,true)}
 if(a==="view-supplier"){supplierFilter=b.dataset.key;renderTab();$("#supplier-filter")?.focus()}
 if(a==="export-supplier"&&owner())csv("supplier-movements.csv",[["Date","SKU","Product","Supplier","Movement","Packs","Loose units","Net units","Unit","Cost/pack"],...state.purchases.filter(m=>supplierMatches(m.supplier,supplierFilter)).map(m=>{const p=state.products.find(p=>p.id===m.productId);return [m.date,p?.code,p?.name,m.supplier,m.kind,m.packs,m.loose,m.qty,p?.unit,m.cost]})]);
 if(a==="sales-view"){salesView=b.dataset.view;showClearedInvoices=false;page=0;renderTab()}
 if(a==="add-line"){draft=collectInvoice();if(draft.lines.length<50)draft.lines.push(nl());$("#invoice-lines").innerHTML=invoiceRows();invoicePreview()}
 if(a==="remove-line"){draft=collectInvoice();if(draft.lines.length===1)draft.lines=[nl()];else draft.lines.splice(Number(b.dataset.index),1);$("#invoice-lines").innerHTML=invoiceRows();invoicePreview()}
 if(a==="receipt")printReceipt(b.dataset.id,b.dataset.scope||"active");
 if(a==="print")window.print();
 if(a==="backup"&&owner())download("kalakriti-data-"+today()+".json",JSON.stringify(state,null,2),"application/json");
 if(a==="export-stock")csv("stock.csv",[["Code","Product","Unit","Stock","Units/pack","Last sale","Remark"],...filtered().map(x=>[x.p.code,x.p.name,x.p.unit,x.stock,x.p.pack,x.latest,x.remark])]);
 if(a==="export-invoices")csv("invoices.csv",[["Invoice","Date","Party","Taxable","Tax","Total"],...state.invoices.map(i=>[i.number,i.date,i.party,i.taxable,i.tax,i.total])]);
 if(a==="import"&&owner()){const file=$("#import-file").files[0];if(!file){notify("Choose products-with-photos.json from the private setup package.",true);return}try{const data=JSON.parse(await file.text());if(await mutate("import",Array.isArray(data)?data:data.products))render()}catch(err){notify(err.message,true)}}
});
initialize();

// Keep read-only screens synchronized without overwriting active billing or purchase forms.
const autoSync=()=>{if(document.visibilityState==="visible"&&state&&!busy&&!DB.isDemo()&&!modal.innerHTML&&["Dashboard","Inventory","Sales","Products & opening","Customers","Suppliers","New invoice"].includes(tab))syncWorkspace()};
document.addEventListener("visibilitychange",autoSync);
setInterval(autoSync,30000);
