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
  ["reporter-data","report-data","structured-report-data","network-data","device-data","admin-history","retention-history","admin-responses","attachment-grid"].forEach(id=>{const el=$(id);if(el)el.replaceChildren();});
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
 function renderStructuredReport(target,raw){
  target.replaceChildren();
  let data=null;
  try{data=raw?JSON.parse(raw):null;}catch(_){}
  if(!data||typeof data!=="object"){target.innerHTML='<div class="admin-empty">Rincian tambahan tidak tersedia pada laporan ini.</div>';return;}
  const grid=(title,items)=>{
   const section=document.createElement("section");section.className="structured-subsection";
   const heading=document.createElement("h4");heading.textContent=title;section.append(heading);
   const cells=document.createElement("div");cells.className="data-grid";
   items.forEach(([label,value])=>{
    const cell=document.createElement("div");cell.className="data-cell";
    const name=document.createElement("span");name.textContent=label;
    const content=document.createElement("strong");content.textContent=value===undefined||value===null||value===""?"-":String(value);
    cell.append(name,content);cells.append(cell);
   });
   section.append(cells);target.append(section);
  };
  const direct=data.is_direct_victim===true?"Ya":data.is_direct_victim===false?"Tidak":"-";
  const reportedParty=[
   ["Pelapor korban langsung",direct],["Nama korban",data.victim_name],["Hubungan dengan korban",data.victim_relationship],
   ["Nama platform / situs / aplikasi",data.platform_name],["Individu / admin / mentor",data.reported_person],
   ["Tanggal & waktu kejadian pertama",data.incident_datetime]
  ];
  if(data.reported_links)reportedParty.push(["Link / URL / kontak terlapor",data.reported_links]);
  grid("Data pelapor & terlapor",reportedParty);
  grid("Kronologi dan sumber dana",[
   ["Sumber asal dana deposit / transfer",data.source_funds]
  ]);
  grid("Rekening / akun pengirim",[
   ["Nama bank / PJP pengirim",data.sender_bank],["Nomor rekening / akun / wallet pengirim",data.sender_account],
   ["Nama pemilik rekening / akun pengirim",data.sender_account_name]
  ]);
  grid("Rekening / akun tujuan",[
   ["Bank / PJP / penyedia tujuan",data.reported_account_provider],
   ["Nomor rekening / ID merchant / identitas QRIS tujuan",data.reported_account_identifier],
   ["Nama pemilik rekening / merchant",data.reported_account_owner]
  ]);
  const transactions=Array.isArray(data.transactions)?data.transactions:[];
  const section=document.createElement("section");section.className="structured-subsection";
  const heading=document.createElement("h4");heading.textContent="Rincian transaksi / deposit ("+transactions.length+")";section.append(heading);
  if(transactions.length){
   const wrap=document.createElement("div");wrap.className="table-responsive";
   const table=document.createElement("table");table.className="table table-sm table-bordered align-middle admin-transactions-table";
   const thead=document.createElement("thead"),headRow=document.createElement("tr");
   ["#","Tanggal & waktu","Nominal","Metode","Penyedia tujuan","Rekening / akun tujuan","Pemilik / merchant","Referensi"].forEach(label=>{const th=document.createElement("th");th.textContent=label;headRow.append(th);});
   thead.append(headRow);table.append(thead);
   const tbody=document.createElement("tbody");
   const rupiah=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
   transactions.forEach((tx,index)=>{
    const tr=document.createElement("tr");
    [String(index+1),tx.date_time||"-",Number.isFinite(Number(tx.amount))?rupiah.format(Number(tx.amount)):"-",tx.payment_method||"-",tx.destination_provider||"-",tx.destination_account||"-",tx.destination_owner||"-",tx.reference||"-"].forEach(value=>{const td=document.createElement("td");td.textContent=String(value);tr.append(td);});
    tbody.append(tr);
   });
   table.append(tbody);wrap.append(table);section.append(wrap);
  }else{
   const empty=document.createElement("p");empty.className="technical-note";
   empty.textContent="Pelapor menyampaikan total kerugian keseluruhan tanpa rincian transaksi satu per satu.";
   section.append(empty);
  }
  const rupiah=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
  const mode=data.loss_mode==="total"?"Total kerugian keseluruhan":data.loss_mode==="itemized"?"Rincian setiap transaksi":transactions.length?"Rincian transaksi":"-";
  const modeLine=document.createElement("p");modeLine.className="technical-note";modeLine.textContent="Metode pelaporan: "+mode;section.append(modeLine);
  const total=document.createElement("p");total.className="structured-total";
  total.textContent="Total kerugian yang dilaporkan: "+rupiah.format(Number(data.total_loss||data.declared_total_loss||0));
  section.append(total);target.append(section);
  grid("Status dan bukti akses akun",[
   ["Status akses akun",data.account_access==="accessible"?"Masih bisa diakses":data.account_access==="blocked"?"Sudah diblokir atau tidak bisa diakses":data.account_access],
   ["ID akun platform",data.platform_account_id],["Keterangan pemutusan akses",data.blocked_access_details]
  ]);
  grid("Pertanyaan refleksi & dukungan",[
   ["Jika dana terverifikasi dan kembali, apa hal pertama yang dilakukan?",data.reflection_return],
   ["Dukungan untuk sesama korban atau lembaga",data.reflection_support]
  ]);
 }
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
  dataCells($("report-data"),[["Judul",r.title],["Lokasi kejadian",r.incident_location],["Waktu diterima",date(r.created_at)],["Versi persetujuan",r.consent_version],["Waktu persetujuan",date(r.consent_at)]]);
  $("report-description").textContent=r.description||"-";
  renderStructuredReport($("structured-report-data"),r.report_details_json);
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
  const retentionHistory=$("retention-history");retentionHistory.replaceChildren();
  (r.retention_events||[]).forEach(item=>{
   const el=document.createElement("div");el.className="admin-history-item";
   el.innerHTML='<strong>'+(Number(item.retention_hold)===1?"Penahanan diaktifkan":"Penahanan dilepas")+'</strong><p>'+escapeHTML(item.reason||"")+'</p><time>'+escapeHTML(date(item.created_at))+' · '+escapeHTML(item.actor||"admin")+'</time>';
   retentionHistory.append(el);
  });
  if(!retentionHistory.children.length)retentionHistory.innerHTML='<div class="admin-empty">Belum ada perubahan retensi.</div>';
  const responses=$("admin-responses");responses.replaceChildren();
  (r.responses||[]).forEach(item=>{const el=document.createElement("div");el.className="response-card";el.innerHTML='<p>'+escapeHTML(item.message)+'</p><time>'+escapeHTML(date(item.created_at))+'</time>';responses.append(el);});
  if(!responses.children.length)responses.innerHTML='<div class="admin-empty">Belum ada tanggapan.</div>';
  const grid=$("attachment-grid");grid.replaceChildren();
  if(!(r.attachments||[]).length)grid.innerHTML='<div class="admin-empty">Tidak ada gambar lampiran.</div>';
  const attachmentLabels={
   reporter_identity:"Identitas pelapor",victim_identity:"Identitas korban",
   representation_authorization:"Surat kuasa / kewenangan mewakili korban",
   source_information:"Bukti awal mengenal platform",transaction_history_evidence:"Bukti riwayat transaksi / mutasi / transfer",transaction_proof:"Bukti transaksi (format lama)",
   accessible_account_proof:"Bukti akun masih dapat diakses",blocked_chat_proof:"Bukti chat pemblokiran"
  };
  for(const attachment of (r.attachments||[])){
    const el=document.createElement("div");el.className="attachment-item";
    const kind=document.createElement("small");kind.className="attachment-meta";kind.textContent=(attachmentLabels[attachment.document_type]||"Lampiran")+(attachment.document_type==="transaction_proof"&&Number.isInteger(attachment.transaction_index)?" · Transaksi "+(attachment.transaction_index+1):"");
    const name=document.createElement("span");name.textContent=attachment.original_name;
    el.append(kind,name);grid.append(el);
    try{
     const response=await fetch("/api/admin/attachments/"+encodeURIComponent(attachment.id),{credentials:"same-origin",cache:"no-store"});
     if(response.status===401){await logout();return;}
     if(!response.ok)throw new Error();
     const blob=await response.blob(),objectUrl=URL.createObjectURL(blob);
     if(requestId!==detailRequest||selectedId!==r.id){URL.revokeObjectURL(objectUrl);return;}
     attachmentUrls.push(objectUrl);
     if(attachment.content_type==="application/pdf"){
      const pdf=document.createElement("a");pdf.className="attachment-pdf";pdf.href=objectUrl;pdf.target="_blank";pdf.rel="noopener noreferrer";pdf.textContent="Buka dokumen PDF";el.insertBefore(pdf,kind);
     }else{
      const img=document.createElement("img");img.src=objectUrl;img.alt=attachment.original_name;el.insertBefore(img,kind);
     }
    }catch(_){
     if(requestId!==detailRequest||selectedId!==r.id)return;
     const error=document.createElement("div");error.className="admin-empty";error.textContent="Dokumen gagal dimuat";el.insertBefore(error,kind);
    }
  }
  $("update-status").value=r.status;
  $("retention-hold").checked=Number(r.retention_hold||0)===1;
  $("retention-hold").dataset.initial=String($("retention-hold").checked);
  $("retention-hold-reason").value="";
  $("response-message").value="";
 }
 $("save-response").addEventListener("click",async()=>{
  if(!selectedId)return;
  const status=$("update-status").value,response=$("response-message").value.trim();
  const retentionHold=$("retention-hold").checked;
  const holdChanged=String(retentionHold)!==$("retention-hold").dataset.initial;
  const retentionReason=$("retention-hold-reason").value.trim();
  if(holdChanged&&retentionReason.length<10){message($("detail-message"),"Alasan perubahan retensi wajib diisi minimal 10 karakter.");$("retention-hold-reason").focus();return;}
  if(!response&&!status&&!holdChanged){return;}
  const btn=$("save-response");btn.disabled=true;btn.textContent="Menyimpan...";
  try{
   const result=await api("/api/admin/reports/"+encodeURIComponent(selectedId),{method:"PATCH",body:JSON.stringify({status,response,retention_hold:retentionHold,retention_hold_reason:retentionReason})});
   $("response-message").value="";$("retention-hold-reason").value="";message($("detail-message"),"Perubahan berhasil disimpan.","success");
   await loadReports();await openReport(selectedId);
  }catch(err){message($("detail-message"),err.message);}
  finally{btn.disabled=false;btn.innerHTML='<i class="bi bi-send me-2"></i>Simpan Perubahan dan Tanggapan';}
 });
 async function restoreSession(){try{await api("/api/admin/session");setLoggedIn(true);await loadReports();}catch(_){setLoggedIn(false);}}
 window.addEventListener("pagehide",releaseAttachmentUrls);
 setLoggedIn(false);restoreSession();
});