// Keep existing search/filter URLs usable while pointing to their static category pages.
(() => {
  'use strict';
  const arrowIcon = "<svg class=\"vh-inline-icon\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#b18b56\" stroke-width=\"1.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"display:inline-block;width:1em;height:1em;vertical-align:-.125em;flex:none\"><path d=\"M5 19 19 5M7 5h12v12\"/></svg>";
  const map=JSON.parse(document.getElementById('category-page-map').textContent);
  const original={title:document.title,description:document.querySelector('meta[name="description"]').content,url:document.querySelector('link[rel="canonical"]').href,image:document.querySelector('meta[property="og:image"]').content};
  function update(){
    const slug=new URLSearchParams(location.search).get('category');
    const data=map[slug]||original;
    document.title=data.title;
    document.querySelector('meta[name="description"]').content=data.description;
    document.querySelector('link[rel="canonical"]').href=data.url;
    for(const key of ['title','description','url','image'])document.querySelector(`meta[property="og:${key}"]`).content=data[key];
    const current=document.getElementById('category-current');
    current.replaceChildren();current.hidden=!map[slug];
    if(map[slug]){const link=document.createElement('a');link.href=data.url;link.textContent=`Xem mẫu và hướng dẫn chọn ${data.name} `;link.insertAdjacentHTML('beforeend',arrowIcon);current.append(link);}
  }
  update();
  new MutationObserver(update).observe(document.getElementById('listing-title'),{childList:true});
  addEventListener('popstate',update);
})();
