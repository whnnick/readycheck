(() => {
  if (location.origin !== "https://studio.tripo3d.ai") return null;
  const visible = node => {
    const rect=node.getBoundingClientRect(), style=getComputedStyle(node);
    return rect.width>0 && rect.height>0 && style.visibility==="visible" && style.opacity!=="0";
  };
  const text = node => (node.innerText || "").replace(/\s+/g," ").trim();
  const controls = [...document.querySelectorAll('button,a,[role="button"]')].filter(visible);
  if (controls.some(el=>/^(?:sign in|log in|登录|登入|注册\s*\/\s*登录)$/i.test(text(el)))) return null;
  const parse = value => {
    const match=value.match(/^(?:(?:available |remaining |my )?credits?|credit balance|可用积分|剩余积分|积分余额|积分)?\s*[:：]?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:credits?(?: remaining)?|积分)?$/i);
    if (!match) return null;
    const n=Number(match[1].replaceAll(",",""));
    return Number.isFinite(n)&&n>=0&&n<1e12?n:null;
  };
  // Option/Alt-click can identify an unlabelled counter if the visual design changes.
  // Retain only tag names and child positions, never page content or account identifiers.
  if (!globalThis.__rcStudio) {
    globalThis.__rcStudio={};
    document.addEventListener("click",event=>{
      if(!event.isTrusted||!event.altKey)return;
      let el=event.target;
      while(el && el!==document.body && parse(text(el))===null)el=el.parentElement;
      if(!el||el===document.body||!visible(el))return;
      event.preventDefault();event.stopImmediatePropagation();
      const parts=[];
      for(let node=el;node&&node!==document.body;node=node.parentElement){
        parts.unshift(node.tagName.toLowerCase()+":nth-child("+([...node.parentNode.children].indexOf(node)+1)+")");
      }
      globalThis.__rcStudio.selector="body>"+parts.join(">");
    },true);
  }
  const selection=globalThis.__rcStudio.selector||globalThis.__rcStudioSaved;
  if (selection && /^body(?:>[a-z0-9-]+:nth-child\(\d+\)){1,64}$/.test(selection)){
    const el=document.querySelector(selection);
    if(el&&visible(el)){
      const value=parse(text(el));
      if(value!==null)return {value,selector:selection};
    }
  }
  const candidates=new Set();
  for (const el of document.querySelectorAll('header *,nav *,[role="banner"] *,[data-testid*="credit" i],[class*="credit" i],[aria-label*="credit" i],[aria-label*="积分"],button,[role="button"]')) {
    if(!visible(el)||el.closest("article,footer,[role=dialog]"))continue;
    const valueText=text(el);
    const hint=[el.getAttribute("data-testid"),el.getAttribute("aria-label"),el.className,el.title,
      el.querySelector("img")?.alt,el.querySelector("img")?.src].join(" ");
    if(/plan|pricing|purchase|top.?up|price|cost|reward|monthly|bonus|frozen|spent|充值|冻结|赠送/i.test(hint))continue;
    if(!/credit|积分/i.test(hint+" "+valueText))continue;
    if(!el.closest('header,nav,[role=banner]')&&!/balance|remaining|available|剩余|可用|余额/i.test(hint+" "+valueText)
      &&el.getBoundingClientRect().top>110)continue;
    const value=parse(valueText);
    if(value!==null)candidates.add(value);
  }
  return candidates.size===1?{value:[...candidates][0]}:null;
})()
