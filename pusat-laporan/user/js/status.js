"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 const form=document.getElementById("status-form");if(!form)return;
 const input=document.getElementById("ticket"),btn=document.getElementById("check-ticket"),message=document.getElementById("status-message"),result=document.getElementById("status-result");
 const esc=value=>String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 function showError(text){message.innerHTML='<div class="alert alert-warning mb-0">'+esc(text)+'</div>';result.classList.add("d-none");}
 form.addEventListener("submit",async event=>{
  event.preventDefault();message.replaceChildren();result.classList.add("d-none");
  const ticket=input.value.trim().toUpperCase();if(!ticket)return;
  btn.disabled=true;btn.textContent="Memeriksa...";
  try{
   const response=await fetch("/api/status?ticket="+encodeURIComponent(ticket),{headers:{"Accept":"application/json","Cache-Control":"no-store"}});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Nomor tiket tidak ditemukan.");
   document.getElementById("result-ticket").textContent=data.ticket;
   document.getElementById("result-date").textContent="Dikirim "+PusatLaporan.formatDate(data.created_at);
   document.getElementById("result-title").textContent=data.title;
   document.getElementById("result-category").textContent=data.category;
   const badge=document.getElementById("result-status");badge.textContent=PusatLaporan.statusLabel(data.status);badge.dataset.status=data.status;
   const timeline=document.getElementById("result-timeline");timeline.replaceChildren();
   (data.history||[]).forEach(item=>{const node=document.createElement("div");node.className="timeline-item";node.innerHTML='<strong>'+esc(PusatLaporan.statusLabel(item.status))+'</strong>'+(item.note?'<p>'+esc(item.note)+'</p>':'')+'<time>'+esc(PusatLaporan.formatDate(item.created_at))+'</time>';timeline.append(node);});
   if(!timeline.children.length)timeline.innerHTML='<div class="empty-state">Belum ada riwayat perubahan.</div>';
   const responses=document.getElementById("result-responses");responses.replaceChildren();
   (data.responses||[]).forEach(item=>{const node=document.createElement("div");node.className="response-item";node.innerHTML='<p>'+esc(item.message)+'</p><time>'+esc(PusatLaporan.formatDate(item.created_at))+'</time>';responses.append(node);});
   if(!responses.children.length)responses.innerHTML='<div class="empty-state">Belum ada tanggapan petugas.</div>';
   result.classList.remove("d-none");result.scrollIntoView({behavior:"smooth",block:"start"});
  }catch(error){showError(error.message||"Gagal memeriksa status.");}
  finally{btn.disabled=false;btn.innerHTML='<i class="bi bi-search me-2"></i>Cek';}
 });
});