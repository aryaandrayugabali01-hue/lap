"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const form=document.getElementById("report-form");
 if(!form)return;
 const $=id=>document.getElementById(id);
 const transactionList=$("transaction-list"),submit=$("submit-report"),message=$("form-message"),success=$("ticket-success");
 const phoneInput=$("phone");
 function syncPhoneValidity(){
  if(!phoneInput)return;
  const value=phoneInput.value.trim();
  const digits=value.replace(/\D/g,"").length;
  phoneInput.setCustomValidity(value&&(digits<7||digits>20)?"Nomor WhatsApp harus memuat 7 sampai 20 digit.":"");
 }
 phoneInput?.addEventListener("input",syncPhoneValidity);
 syncPhoneValidity();
 const MAX_TRANSACTIONS=10,MAX_FILES=20,MAX_FILE_SIZE=1000000,MAX_TOTAL_SIZE=10000000;
 const money=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0});
 let transactionSequence=0,previewUrls=[];
 function notify(text,type="warning"){
  if(window.PusatLaporan?.notify)PusatLaporan.notify(text,type);
  else window.alert(text);
 }
 function showMessage(text,type="danger"){
  const alert=document.createElement("div");
  alert.className="alert alert-"+(type==="warning"?"warning":"danger")+" mb-0";
  alert.textContent=String(text);message.replaceChildren(alert);
 }
 function selectedRadio(name){return form.querySelector('input[name="'+name+'"]:checked')?.value||"";}
 function field(id){return $(id)?.value?.trim()||"";}
 function fileList(id){return Array.from($(id)?.files||[]);}
 function setRequired(id,required){const el=$(id);if(el)el.required=required;}
 function setPanelEnabled(id,enabled){
  const panel=$(id);if(!panel)return;
  panel.hidden=!enabled;
  panel.querySelectorAll("input,select,textarea,button").forEach(el=>{el.disabled=!enabled;});
 }
 function updateTotal(){
  const mode=selectedRadio("loss_mode");
  let total=0;
  if(mode==="total") total=Number(field("declared_total_loss")||0);
  else if(mode==="itemized"){
   transactionList.querySelectorAll(".transaction-card").forEach(card=>{
    const amount=Number(card.querySelector(".tx-amount")?.value||0);
    if(Number.isSafeInteger(amount)&&amount>0)total+=amount;
   });
  }
  if(!Number.isFinite(total)||total<0)total=0;
  $("total-loss").textContent=money.format(total);
  $("total-loss").dataset.amount=String(total);
  if($("reflection-total-inline"))$("reflection-total-inline").textContent=money.format(total);
  return total;
 }
 function updateConditionalSections(){
  const direct=selectedRadio("is_direct_victim");
  setPanelEnabled("representative-fields",direct==="no");
  setRequired("victim_name",direct==="no");
  setRequired("victim_relationship",direct==="no");
  setRequired("victim_identity",direct==="no");
  setRequired("authorization_letter",direct==="no");
  $("reporter_identity").required=direct==="yes";
  $("reporter-id-required").hidden=direct!=="yes";

  const access=selectedRadio("account_access");
  setPanelEnabled("accessible-fields",access==="accessible");
  setPanelEnabled("blocked-fields",access==="blocked");
  setRequired("platform_account_id",access==="accessible");
  setRequired("account_access_evidence",access==="accessible");
  setRequired("blocked_access_details",access==="blocked");
  setRequired("blocked_chat_evidence",access==="blocked");

  const lossMode=selectedRadio("loss_mode");
  setPanelEnabled("total-loss-fields",lossMode==="total");
  setPanelEnabled("itemized-loss-fields",lossMode==="itemized");
  setRequired("declared_total_loss",lossMode==="total");
  setRequired("reported_account_provider",lossMode==="total");
  setRequired("reported_account_identifier",lossMode==="total");
  if(transactionList){
   transactionList.querySelectorAll(".tx-datetime,.tx-amount,.tx-method").forEach(el=>{
    el.required=lossMode==="itemized";el.disabled=lossMode!=="itemized";
   });
   transactionList.querySelectorAll(".tx-provider,.tx-destination,.tx-owner,.tx-reference").forEach(el=>{el.disabled=lossMode!=="itemized";});
  }
  updateTotal();
 }
 form.querySelectorAll('input[name="is_direct_victim"],input[name="account_access"],input[name="loss_mode"]').forEach(el=>el.addEventListener("change",updateConditionalSections));
 $("declared_total_loss").addEventListener("input",updateTotal);

 const wizardPanels=Array.from(form.querySelectorAll("[data-wizard-step]"));
 const stepperButtons=Array.from(form.querySelectorAll("[data-wizard-target]"));
 const stepCount=$("wizard-step-count"),stepTitle=$("wizard-step-title");
 let currentStep=1,highestStepReached=1;
 function setWizardStep(step,scroll=true){
  const target=Math.max(1,Math.min(wizardPanels.length,Number(step)||1));
  currentStep=target;
  wizardPanels.forEach((panel,index)=>{
   panel.hidden=index+1!==target;panel.classList.toggle("is-active",index+1===target);
  });
  stepperButtons.forEach((button,index)=>{
   const number=index+1;
   button.disabled=number>highestStepReached;
   button.classList.toggle("is-active",number===target);
   button.classList.toggle("is-complete",number<target);
   if(number===target)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");
  });
  if(stepCount)stepCount.textContent="LANGKAH "+target+" DARI "+wizardPanels.length;
  if(stepTitle)stepTitle.textContent=stepperButtons[target-1]?.querySelector(".step-name")?.textContent||"";
  if(scroll){
   const header=document.querySelector(".site-header");
   const top=form.getBoundingClientRect().top+window.scrollY-(header?.offsetHeight||0)-10;
   window.scrollTo({top:Math.max(0,top),behavior:"smooth"});
  }
 }
 function validateWizardStep(step){
  const panel=wizardPanels[step-1];if(!panel)return false;
  for(const control of panel.querySelectorAll("input,select,textarea")){
   if(control.disabled)continue;
   if(!control.checkValidity()){control.reportValidity();return false;}
  }
  if(step===2&&selectedRadio("loss_mode")==="itemized"&&!transactionList.querySelector(".transaction-card")){
   showMessage("Tambahkan minimal satu transaksi sebelum melanjutkan.","warning");
   return false;
  }
  return true;
 }
 function validateAllWizardSteps(){
  for(let step=1;step<=wizardPanels.length;step++){
   const panel=wizardPanels[step-1];
   for(const control of panel.querySelectorAll("input,select,textarea")){
    if(control.disabled)continue;
    if(!control.checkValidity()){setWizardStep(step);control.reportValidity();return false;}
   }
  }
  return true;
 }
 form.querySelectorAll("[data-wizard-next]").forEach(button=>button.addEventListener("click",()=>{
  message.replaceChildren();updateConditionalSections();
  if(!validateWizardStep(currentStep))return;
  highestStepReached=Math.max(highestStepReached,Math.min(wizardPanels.length,currentStep+1));
  setWizardStep(currentStep+1);
 }));
 form.querySelectorAll("[data-wizard-prev]").forEach(button=>button.addEventListener("click",()=>{
  message.replaceChildren();setWizardStep(currentStep-1);
 }));
 stepperButtons.forEach(button=>button.addEventListener("click",()=>{
  const target=Number(button.dataset.wizardTarget);
  if(target<=highestStepReached)setWizardStep(target);
 }));
 setWizardStep(1,false);

 function renumberTransactions(){
  transactionList.querySelectorAll(".transaction-card").forEach((card,index)=>{
   card.dataset.index=String(index);
   card.querySelector(".transaction-title").textContent="Transaksi "+(index+1);
   card.querySelector(".tx-remove").disabled=transactionList.querySelectorAll(".transaction-card").length===1;
  });
 }
 function addTransaction(){
  if(transactionList.querySelectorAll(".transaction-card").length>=MAX_TRANSACTIONS){notify("Maksimal 10 transaksi dalam satu laporan.");return;}
  const card=document.createElement("article");
  card.className="transaction-card";card.dataset.index=String(transactionSequence++);
  card.innerHTML=
   '<div class="transaction-card-head"><h3 class="transaction-title">Transaksi</h3><button class="btn btn-sm btn-outline-danger tx-remove" type="button" aria-label="Hapus transaksi"><i class="bi bi-trash" aria-hidden="true"></i> Hapus</button></div>'+
   '<div class="row g-3">'+
   '<div class="col-md-6"><label class="form-label">Tanggal &amp; Waktu Transaksi <span class="required-mark">*</span></label><input class="form-control tx-datetime" type="datetime-local" required></div>'+
   '<div class="col-md-6"><label class="form-label">Nominal Deposit / Transfer (Rp) <span class="required-mark">*</span></label><input class="form-control tx-amount" type="number" inputmode="numeric" min="1" max="9007199254740991" step="1" required placeholder="Contoh: 500000"></div>'+
   '<div class="col-md-6"><label class="form-label">Metode Pembayaran <span class="required-mark">*</span></label><select class="form-select tx-method" required><option value="">Pilih metode</option><option>Transfer Bank</option><option>E-Wallet</option><option>QRIS</option><option>Kripto</option><option>Lainnya</option></select></div>'+
   '<div class="col-md-6"><label class="form-label">Nama Bank / PJP / Penyedia Tujuan <span class="required-mark">*</span></label><input class="form-control tx-provider" maxlength="160" required placeholder="Nama bank atau penyedia tujuan"></div>'+
   '<div class="col-md-6"><label class="form-label">Nomor Rekening / Akun / Alamat Wallet Tujuan <span class="required-mark">*</span></label><input class="form-control tx-destination" maxlength="220" required placeholder="Nomor rekening, akun, merchant, atau alamat wallet"></div>'+
   '<div class="col-md-6"><label class="form-label">Nama Pemilik Rekening Tujuan / Merchant <span class="optional-label">Opsional</span></label><input class="form-control tx-owner" maxlength="180" placeholder="Nama pemilik atau merchant"></div>'+
   '<div class="col-12"><label class="form-label">Nomor Referensi / ID Transaksi / Hash <span class="optional-label">Opsional</span></label><input class="form-control tx-reference" maxlength="180" placeholder="Nomor referensi, ID transaksi, atau hash"></div>'+
   '</div>';
  card.querySelector(".tx-remove").addEventListener("click",()=>{card.remove();renumberTransactions();updateTotal();});
  card.querySelector(".tx-amount").addEventListener("input",updateTotal);
  transactionList.append(card);renumberTransactions();updateConditionalSections();
 }
 $("add-transaction").addEventListener("click",addTransaction);
 updateConditionalSections();

 function validateFiles(){
  const entries=[];
  const add=(files,category)=>files.forEach(file=>entries.push({file,category,transaction_index:null}));
  add(fileList("reporter_identity"),"reporter_identity");
  if(selectedRadio("is_direct_victim")==="no"){
   add(fileList("victim_identity"),"victim_identity");
   add(fileList("authorization_letter"),"representation_authorization");
  }
  add(fileList("source_information"),"source_information");
  add(fileList("transaction_history_evidence"),"transaction_history_evidence");
  if(selectedRadio("account_access")==="accessible")add(fileList("account_access_evidence"),"accessible_account_proof");
  if(selectedRadio("account_access")==="blocked")add(fileList("blocked_chat_evidence"),"blocked_chat_proof");
  if(entries.length>MAX_FILES)throw new Error("Maksimal 20 dokumen dapat dilampirkan dalam satu laporan.");
  let total=0;
  for(const entry of entries){
   const f=entry.file;total+=f.size;
   const allowed=["image/jpeg","image/png","application/pdf"];
   const extension=f.name.toLowerCase().split(".").pop();
   if(f.size===0||f.size>MAX_FILE_SIZE)throw new Error("Setiap dokumen harus berukuran lebih dari 0 dan maksimal 1 MB.");
   if(!allowed.includes(f.type)&&!["jpg","jpeg","png","pdf"].includes(extension))throw new Error("Format dokumen harus JPG, PNG, atau PDF.");
  }
  if(total>MAX_TOTAL_SIZE)throw new Error("Ukuran seluruh dokumen maksimal 10 MB.");
  if(selectedRadio("is_direct_victim")==="yes"&&fileList("reporter_identity").length!==1)throw new Error("Unggah satu kartu identitas pelapor karena Anda melaporkan sebagai korban langsung.");
  if(selectedRadio("is_direct_victim")==="no"&&fileList("victim_identity").length!==1)throw new Error("Unggah satu identitas korban yang Anda wakili.");
  if(selectedRadio("is_direct_victim")==="no"&&fileList("authorization_letter").length!==1)throw new Error("Unggah satu surat kuasa atau bukti kewenangan mewakili korban.");
  if(!fileList("transaction_history_evidence").length)throw new Error("Unggah bukti riwayat transaksi, mutasi, atau bukti transfer.");
  if(selectedRadio("account_access")==="accessible"&&!fileList("account_access_evidence").length)throw new Error("Unggah bukti tampilan akun atau riwayat deposit/withdraw.");
  if(selectedRadio("account_access")==="blocked"&&!fileList("blocked_chat_evidence").length)throw new Error("Unggah bukti pemblokiran atau percakapan terkait.");
  return entries;
 }
 function transactionData(){
  if(selectedRadio("loss_mode")!=="itemized")return [];
  return Array.from(transactionList.querySelectorAll(".transaction-card")).map(card=>({
   date_time:card.querySelector(".tx-datetime").value,
   amount:Number(card.querySelector(".tx-amount").value),
   payment_method:card.querySelector(".tx-method").value,
   destination_provider:card.querySelector(".tx-provider").value.trim(),
   destination_account:card.querySelector(".tx-destination").value.trim(),
   destination_owner:card.querySelector(".tx-owner").value.trim(),
   reference:card.querySelector(".tx-reference").value.trim()
  }));
 }
 function payload(){
  const lossMode=selectedRadio("loss_mode");
  const transactions=transactionData();
  const declared=lossMode==="total"?Number(field("declared_total_loss")):null;
  const totalLoss=lossMode==="total"?declared:transactions.reduce((sum,tx)=>sum+tx.amount,0);
  return {
   is_direct_victim:selectedRadio("is_direct_victim")==="yes",
   victim_name:field("victim_name"),
   victim_relationship:field("victim_relationship"),
   platform_name:field("platform_name"),
   reported_person:field("reported_person"),
   incident_datetime:field("incident_datetime"),
   source_funds:field("source_funds"),
   sender_bank:field("sender_bank"),
   sender_account:field("sender_account"),
   sender_account_name:field("sender_account_name"),
   reported_account_provider:field("reported_account_provider"),
   reported_account_identifier:field("reported_account_identifier"),
   reported_account_owner:field("reported_account_owner"),
   loss_mode:lossMode,
   declared_total_loss:declared,
   transactions,
   total_loss:totalLoss,
   account_access:selectedRadio("account_access"),
   platform_account_id:field("platform_account_id"),
   blocked_access_details:field("blocked_access_details"),
   reflection_return:field("reflection_return"),
   reflection_support:field("reflection_support")
  };
 }
 async function submitReport(event){
  event.preventDefault();message.replaceChildren();updateConditionalSections();
  if(currentStep<wizardPanels.length){
   if(!validateWizardStep(currentStep))return;
   highestStepReached=Math.max(highestStepReached,currentStep+1);
   setWizardStep(currentStep+1);return;
  }
  if(!validateAllWizardSteps())return;
  let attachments,details;
  try{
   details=payload();
   if(!Number.isSafeInteger(details.total_loss)||details.total_loss<=0)throw new Error("Total kerugian tidak valid. Periksa kembali nominal yang dimasukkan.");
   if(details.loss_mode==="itemized"){
    if(details.transactions.length<1||details.transactions.length>MAX_TRANSACTIONS)throw new Error("Masukkan 1 sampai 10 rincian transaksi.");
    if(details.transactions.some(tx=>!Number.isSafeInteger(tx.amount)||tx.amount<=0||!Number.isFinite(Date.parse(tx.date_time))))throw new Error("Periksa tanggal, waktu, dan nominal seluruh transaksi.");
   }
   attachments=validateFiles();
  }catch(err){showMessage(err.message,"warning");return;}
  submit.disabled=true;submit.innerHTML='<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Mengirim Laporan...';
  try{
   const data=new FormData();
   data.set("full_name",field("full_name"));
   data.set("phone",field("phone"));
   data.set("email",field("email"));
   data.set("category",field("category"));
   data.set("title",details.platform_name);
   data.set("incident_date",details.incident_datetime.slice(0,10));
   data.set("incident_location","");
   data.set("description",field("chronology"));
   data.set("consent",$("consent").checked?"yes":"");
   data.set("consent_version",field("consent_version"));
   data.set("report_payload",JSON.stringify(details));
   const deviceInfo=window.PusatLaporan?.deviceHint?await PusatLaporan.deviceHint():{};
   data.set("device_info",JSON.stringify(deviceInfo||{}));
   const manifest=[];
   attachments.forEach(entry=>{
    data.append("attachment",entry.file,entry.file.name);
    manifest.push({category:entry.category,transaction_index:entry.transaction_index});
   });
   data.set("attachment_manifest",JSON.stringify(manifest));
   const response=await fetch("/api/reports",{method:"POST",body:data,headers:{"Accept":"application/json"},credentials:"same-origin",cache:"no-store"});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||"Laporan belum berhasil dikirim. Silakan coba kembali.");
   $("created-ticket").textContent=result.ticket;
   form.classList.add("d-none");success.classList.remove("d-none");
   success.scrollIntoView({behavior:"smooth",block:"center"});
   $("copy-ticket").onclick=async()=>{
    try{await navigator.clipboard.writeText(result.ticket);notify("Nomor tiket berhasil disalin.","success");}
    catch(_){notify("Salin nomor tiket secara manual.","info");}
   };
  }catch(err){showMessage(err.message||"Terjadi kesalahan saat mengirim laporan.");}
  finally{submit.disabled=false;submit.innerHTML='<i class="bi bi-send me-2" aria-hidden="true"></i>KIRIM LAPORAN VERIFIKASI';}
 }
 form.addEventListener("submit",submitReport);
 window.addEventListener("pagehide",()=>previewUrls.forEach(url=>URL.revokeObjectURL(url)));
});