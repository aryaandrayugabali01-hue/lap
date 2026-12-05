"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const form=document.getElementById("report-form");if(!form)return;
 const input=document.getElementById("evidence"),preview=document.getElementById("image-preview"),submit=document.getElementById("submit-report"),message=document.getElementById("form-message"),success=document.getElementById("ticket-success");
 let files=[];
 const MAX_FILES=5,MAX_SIZE=1024*1024;
 function showMessage(text,type="danger"){message.innerHTML='<div class="alert alert-'+type+' mb-0">'+text+'</div>';}
 function renderPreview(){
  preview.replaceChildren();
  files.forEach(file=>{
   const url=URL.createObjectURL(file),item=document.createElement("div");item.className="preview-item";
   const img=document.createElement("img");img.src=url;img.alt="Pratinjau lampiran";
   const label=document.createElement("span");label.textContent=file.name;
   item.append(img,label);preview.append(item);
  });
 }
 input.addEventListener("change",()=>{
  const selected=Array.from(input.files||[]);
  if(selected.length>MAX_FILES){PusatLaporan.notify("Maksimal 5 gambar dalam satu laporan.","warning");input.value="";files=[];renderPreview();return;}
  const allowed=["image/jpeg","image/png","image/webp"];
  const invalid=selected.find(f=>!allowed.includes(f.type)||f.size>MAX_SIZE);
  if(invalid){PusatLaporan.notify("Setiap gambar harus JPG, PNG, atau WEBP dan maksimal 1 MB.","warning");input.value="";files=[];renderPreview();return;}
  files=selected;renderPreview();
 });
 form.addEventListener("submit",async event=>{
  event.preventDefault();message.replaceChildren();
  if(!form.reportValidity())return;
  submit.disabled=true;submit.innerHTML='<span class="spinner-border spinner-border-sm me-2"></span>Mengirim...';
  try{
   const data=new FormData(form);
   data.delete("evidence");files.forEach(file=>data.append("evidence",file,file.name));
   data.set("device_info",JSON.stringify(await PusatLaporan.deviceHint()));
   const response=await fetch("/api/reports",{method:"POST",body:data,headers:{"Accept":"application/json"}});
   const result=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(result.error||"Laporan belum berhasil dikirim. Silakan coba kembali.");
   document.getElementById("created-ticket").textContent=result.ticket;
   form.classList.add("d-none");success.classList.remove("d-none");success.scrollIntoView({behavior:"smooth",block:"center"});
   document.getElementById("copy-ticket").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(result.ticket);PusatLaporan.notify("Nomor tiket berhasil disalin.","success");}catch(_){PusatLaporan.notify("Salin nomor tiket secara manual.","info");}});
  }catch(error){showMessage(error.message||"Terjadi kesalahan.");}
  finally{submit.disabled=false;submit.innerHTML='<i class="bi bi-send me-2"></i>Kirim Laporan';}
 });
});