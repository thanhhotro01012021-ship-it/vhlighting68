// Keep existing search/filter URLs usable while pointing to their static category pages.
(() => {
  'use strict';
  const arrowIcon = "<svg class=\"vh-inline-icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#b18b56\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex:none\"><path d=\"M5 19 19 5M7 5h12v12\"/></svg>";
  const map=JSON.parse(document.getElementById('category-page-map').textContent);
  function update(){
    const slug=/\/(xem-[a-z\d-]+?)(?:\.html)?$/.exec(location.pathname)?.[1] || new URLSearchParams(location.search).get('category');
    const data=map[slug]||map[''];
    document.title=data.title;
    document.querySelector('meta[name="description"]').content=data.description;
    document.querySelector('link[rel="canonical"]').href=data.url;
    for(const key of ['title','description','url','image'])document.querySelector(`meta[property="og:${key}"]`).content=data[key];
    const current=document.getElementById('category-current');
    current.replaceChildren();current.hidden=!map[slug];
    if(map[slug]){const link=document.createElement('a');link.href=data.page||data.url;link.textContent=`Xem mẫu và hướng dẫn chọn ${data.name} `;link.insertAdjacentHTML('beforeend',arrowIcon);current.append(link);}
  }
  update();
  new MutationObserver(update).observe(document.getElementById('listing-title'),{childList:true});
  addEventListener('popstate',update);
})();
