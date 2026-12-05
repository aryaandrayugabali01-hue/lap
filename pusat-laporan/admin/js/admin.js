"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const $=id=>document.getElementById(id);
 const loginView=$("login-view"),dashboard=$("dashboard-view"),account=$("admin-account"),loginForm=$("admin-login");
 let reports=[],selectedId=null,queryTimer=null,listRequest=0,detailRequest=0,attachmentUrls=[];
 const escapeHTML=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const date=value=>{if(!value)return"-";const d=new Date(value);return Number.isNaN(d.getTime())?value:d.toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"});};
 function message(target,text,type="danger"){target.innerHTML='<div class="alert alert-'+type+' py-2 small mb-0">'+escapeHTML(text)+'</div>';}
 function releaseAttachmentUrls(){attachmentUrls.forEach(url=>URL.revokeObjectURL(url));attachmentUrls=[];}
 function clearAdminData(){
  reports=[];selectedId=null;renderList();updateCounts({});
  ["detail-ticket","detail-created","detail-status-badge","report-description","detail-ip","detail-device","detail-device-sub","detail-ua","response-message"].forEach(id=>{const el=$(id);if(el)el.textContent="";});
  ["reporter-data","report-data","network-data","device-data","admin-history","admin-responses","attachment-grid"].forEach(id=>{const el=$(id);if(el)el.replaceChildren();});
  $("report-detail").classList.add("d-none");$("detail-empty").classList.remove("d-none");
 }
 async function api(path,options={}){
  const headers=new Headers(options.headers||{});headers.set("Accept","application/json");
  if(options.body&&typeof options.body==="string")headers.set("Content-Type","application/json");
  const response=await fetch(path,{...options,headers,credentials:"same-origin",cache:"no-store"});
  const data=await response.json().catch(()=>({}));
  if(response.status===401){await logout();throw new Error(data.error||"Sesi admin berakhir. Silakan masuk kembali.");}
  if(!response.ok)throw new Error(data.error||"Permintaan gagal.");
  return data;
 }
 function setLoggedIn(value){loginView.classList.toggle("d-none",value);dashboard.classList.toggle("d-none",!value);account.classList.toggle("d-none",!value);}
 async function logout(){
  ++listRequest;++detailRequest;releaseAttachmentUrls();
  try{await fetch("/api/admin/logout",{method:"POST",headers:{"Accept":"application/json"},credentials:"same-origin",cache:"no-store"});}catch(_){}
  clearAdminData();setLoggedIn(false);$("admin-id").value="";
 }
 async function login(adminId){
  await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},credentials:"same-origin",body:JSON.stringify({id:adminId}),cache:"no-store"}).then(async r=>{const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Autentikasi gagal.");return j;});
  $("admin-id").value="";setLoggedIn(true);await loadReports();
 }
 loginForm.addEventListener("submit",async e=>{e.preventDefault();const btn=$("login-button");btn.disabled=true;btn.textContent="Memeriksa...";try{await login($("admin-id").value.trim());}catch(err){message($("login-message"),err.message);}finally{btn.disabled=false;btn.textContent="Masuk";}});
 $("logout-button").addEventListener("click",logout);
 $("refresh-button").addEventListener("click",loadReports);
 $("status-filter").addEventListener("change",loadReports);
 $("report-search").addEventListener("input",()=>{clearTimeout(queryTimer);queryTimer=setTimeout(loadReports,300);});
 async function loadReports(){
  const requestId=++listRequest;
  try{
   const params=new URLSearchParams();if($("status-filter").value)params.set("status",$("status-filter").value);if($("report-search").value.trim())params.set("q",$("report-search").value.trim());
   const data=await api("/api/admin/reports?"+params.toString());
   if(requestId!==listRequest)return;
   reports=data.reports||[];renderList();updateCounts(data.counts||{});
   if(selectedId&&!reports.some(r=>r.id===selectedId)){++detailRequest;releaseAttachmentUrls();selectedId=null;$("report-detail").classList.add("d-none");$("detail-empty").classList.remove("d-none");}
  }catch(err){if(requestId===listRequest)message($("detail-message"),err.message);}
 }
 function updateCounts(c){$("count-total").textContent=c.total??reports.length;$("count-new").textContent=c.baru??0;$("count-process").textContent=c.diproses??0;$("count-done").textContent=c.selesai??0;}
 function statusBadge(status){return '<span class="admin-status-badge" data-status="'+escapeHTML(status)+'">'+escapeHTML(status)+'</span>';}
 function renderList(){
  const list=$("report-list");list.replaceChildren();
  if(!reports.length){list.innerHTML='<div class="admin-empty">Belum ada laporan yang cocok dengan filter.</div>';return;}
  reports.forEach(r=>{
   const b=document.createElement("button");b.type="button";b.className="report-list-item"+(selectedId===r.id?" active":"");
   b.innerHTML='<span class="d-flex justify-content-between align-items-center gap-2"><span class="ticket-line">'+escapeHTML(r.ticket)+'</span>'+statusBadge(r.status)+'</span><strong>'+escapeHTML(r.title)+'</strong><span class="date-line">'+escapeHTML(r.full_name)+' · '+escapeHTML(date(r.created_at))+'</span>';
   b.addEventListener("click",()=>openReport(r.id));list.append(b);
  });
 }
 function dataCells(target,items){target.replaceChildren();items.forEach(([label,value])=>{const cell=document.createElement("div");cell.className="data-cell";cell.innerHTML='<span>'+escapeHTML(label)+'</span><strong>'+escapeHTML(value||"-")+'</strong>';target.append(cell);});}
 async function openReport(id){
  const requestId=++detailRequest;
  selectedId=id;releaseAttachmentUrls();renderList();$("detail-empty").classList.add("d-none");$("report-detail").classList.remove("d-none");$("detail-message").replaceChildren();
  $("detail-ticket").textContent="Memuat detail...";
  try{
   const data=await api("/api/admin/reports/"+encodeURIComponent(id));
   if(requestId!==detailRequest||selectedId!==id)return;
   await renderDetail(data.report,requestId);
  }catch(err){if(requestId===detailRequest&&selectedId===id)message($("detail-message"),err.message);}
 }
 async function renderDetail(r,requestId){
  if(requestId!==detailRequest||selectedId!==r.id)return;
  selectedId=r.id;$("detail-ticket").textContent=r.ticket;$("detail-created").textContent="Diterima "+date(r.created_at);
  const badge=$("detail-status-badge");badge.textContent=r.status;badge.dataset.status=r.status;
  dataCells($("reporter-data"),[["Nama lengkap",r.full_name],["WhatsApp",r.phone],["Email",r.email],["Tanggal kejadian",r.incident_date],["Kategori",r.category]]);
  dataCells($("report-data"),[["Judul",r.title],["Lokasi kejadian",r.incident_location],["Waktu diterima",date(r.created_at)]]);
  $("report-description").textContent=r.description||"-";
  $("detail-ip").textContent=r.ip_address||"Tidak tersedia";
  dataCells($("network-data"),[["Negara",r.country],["Provinsi / Region",r.region],["Kota",r.city],["Kode pos",r.postal_code],["Provider / Organisasi ASN",r.as_organization],["ASN",r.asn],["Zona waktu",r.timezone],["Waktu IP tercatat",date(r.created_at)]]);
  const brand=r.device_brand||"",model=r.device_model||"";
  $("detail-device").textContent=[brand,model].filter(Boolean).join(" ")||"Tidak teridentifikasi";
  $("detail-device-sub").textContent=[r.device_type,r.os_name,r.browser_name].filter(Boolean).join(" · ")||"Informasi perangkat dari browser";
  dataCells($("device-data"),[["Merek",brand],["Model / Tipe",model],["Jenis",r.device_type],["Sistem operasi",r.os_name],["Browser",r.browser_name],["Platform browser",r.device_platform],["Versi platform",r.device_platform_version],["Sumber deteksi",r.device_source]]);
  $("detail-ua").textContent=r.user_agent||"-";
  const history=$("admin-history");history.replaceChildren();
  (r.history||[]).forEach(item=>{const el=document.createElement("div");el.className="admin-history-item";el.innerHTML='<strong>'+escapeHTML(item.status)+'</strong><p>'+escapeHTML(item.note||"")+'</p><time>'+escapeHTML(date(item.created_at))+'</time>';history.append(el);});
  if(!history.children.length)history.innerHTML='<div class="admin-empty">Belum ada riwayat.</div>';
  const responses=$("admin-responses");responses.replaceChildren();
  (r.responses||[]).forEach(item=>{const el=document.createElement("div");el.className="response-card";el.innerHTML='<p>'+escapeHTML(item.message)+'</p><time>'+escapeHTML(date(item.created_at))+'</time>';responses.append(el);});
  if(!responses.children.length)responses.innerHTML='<div class="admin-empty">Belum ada tanggapan.</div>';
  const grid=$("attachment-grid");grid.replaceChildren();
  if(!(r.attachments||[]).length)grid.innerHTML='<div class="admin-empty">Tidak ada gambar lampiran.</div>';
  for(const attachment of (r.attachments||[])){
    const el=document.createElement("div");el.className="attachment-item";el.innerHTML='<div class="admin-empty">Memuat gambar...</div><span>'+escapeHTML(attachment.original_name)+'</span>';grid.append(el);
    try{
     const response=await fetch("/api/admin/attachments/"+encodeURIComponent(attachment.id),{credentials:"same-origin",cache:"no-store"});
     if(response.status===401){await logout();return;}
     if(!response.ok)throw new Error();
     const blob=await response.blob(),objectUrl=URL.createObjectURL(blob);
     if(requestId!==detailRequest||selectedId!==r.id){URL.revokeObjectURL(objectUrl);return;}
     attachmentUrls.push(objectUrl);
     const img=document.createElement("img");img.src=objectUrl;img.alt=attachment.original_name;el.replaceChildren(img);
     const label=document.createElement("span");label.textContent=attachment.original_name;el.append(label);
    }catch(_){
     if(requestId!==detailRequest||selectedId!==r.id)return;
     el.innerHTML='<div class="admin-empty">Gambar gagal dimuat</div><span>'+escapeHTML(attachment.original_name)+'</span>';
    }
  }
  $("update-status").value=r.status;
  $("response-message").value="";
 }
 $("save-response").addEventListener("click",async()=>{
  if(!selectedId)return;
  const status=$("update-status").value,response=$("response-message").value.trim();
  if(!response&&!status){return;}
  const btn=$("save-response");btn.disabled=true;btn.textContent="Menyimpan...";
  try{
   const result=await api("/api/admin/reports/"+encodeURIComponent(selectedId),{method:"PATCH",body:JSON.stringify({status,response})});
   $("response-message").value="";message($("detail-message"),"Perubahan berhasil disimpan.","success");
   await loadReports();await openReport(selectedId);
  }catch(err){message($("detail-message"),err.message);}
  finally{btn.disabled=false;btn.innerHTML='<i class="bi bi-send me-2"></i>Simpan Perubahan dan Tanggapan';}
 });
 async function restoreSession(){try{await api("/api/admin/session");setLoggedIn(true);await loadReports();}catch(_){setLoggedIn(false);}}
 window.addEventListener("pagehide",releaseAttachmentUrls);
 setLoggedIn(false);restoreSession();
});