"use strict";
document.addEventListener("DOMContentLoaded",()=>{document.querySelectorAll("[data-current-year]").forEach(el=>el.textContent=String(new Date().getFullYear()));});
window.PusatLaporan={
  notify(message,type="info"){
    if(window.Swal){Swal.fire({icon:type,title:message,confirmButtonColor:"#a20d1a"});}
    else{window.alert(message);}
  },
  async deviceHint(){
    const result={userAgent:navigator.userAgent||"",platform:navigator.platform||"",model:"",platformVersion:"",mobile:!!(navigator.userAgentData&&navigator.userAgentData.mobile)};
    try{if(navigator.userAgentData?.getHighEntropyValues){const v=await navigator.userAgentData.getHighEntropyValues(["model","platform","platformVersion","fullVersionList"]);result.model=v.model||"";result.platform=v.platform||result.platform;result.platformVersion=v.platformVersion||"";result.brands=v.fullVersionList||navigator.userAgentData.brands||[];}}catch(_){}
    return result;
  },
  statusLabel(status){
    const labels={"Baru":"Baru","Diverifikasi":"Diverifikasi","Diproses":"Sedang Diproses","Menunggu Pelapor":"Menunggu Pelapor","Selesai":"Selesai","Ditolak":"Ditolak"};
    return labels[status]||status||"Belum tersedia";
  },
  formatDate(value){
    if(!value)return "-";
    const d=new Date(value);
    return Number.isNaN(d.getTime())?value:d.toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"});
  }
};