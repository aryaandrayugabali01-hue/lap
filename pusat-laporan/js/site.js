"use strict";
document.addEventListener("DOMContentLoaded",()=>{
  const year=String(new Date().getFullYear());
  document.querySelectorAll("#currentYear,[data-current-year]").forEach(element=>{element.textContent=year;});
});
