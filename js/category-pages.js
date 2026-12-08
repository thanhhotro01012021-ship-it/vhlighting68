// Keep existing search/filter URLs usable while pointing to their static category pages.
(() => {
  'use strict';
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
    if(map[slug]){const link=document.createElement('a');link.href=data.url;link.textContent=`Xem mẫu và hướng dẫn chọn ${data.name} ↗`;current.append(link);}
  }
  update();
  new MutationObserver(update).observe(document.getElementById('listing-title'),{childList:true});
  addEventListener('popstate',update);
})();
