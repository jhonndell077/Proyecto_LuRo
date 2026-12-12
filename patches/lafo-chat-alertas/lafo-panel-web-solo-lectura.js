(() => {
 'use strict';
 // Separate read-only panel: does not replace Producción or touch its save/transfer handlers.
 const areas={warehouse:{id:'inventario',title:'LAFO · Almacén',examples:['¿Qué debo comprar?','¿Qué está agotado?']},production:{id:'produccion-interna',title:'LAFO · Producción',examples:['¿Qué tengo listo?','¿Qué falta por transferir?']}};
 const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
 const normalized=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const labels=n=>Number(n).toLocaleString('es-DO',{maximumFractionDigits:3});
 const qty=(n,u)=>n!=null&&n!==''&&Number.isFinite(Number(n))?labels(n)+' '+(u||''):'saldo sin verificar';
 const scope=()=>({user:sesionUser,owner:ownerDatosActivo(),module:moduloActual});
 const same=(a,b)=>a.user===b.user&&a.owner===b.owner&&a.module===b.module;
 function list(rows,empty){return rows.length?rows.slice(0,12).join('\n')+(rows.length>12?'\nY '+(rows.length-12)+' más.':''):empty;}
 function named(items,search){
  if(!search)return null; const key=normalized(search);
  const exact=items.find(x=>normalized(x.nombre||x.name)===key);if(exact)return exact;
  const some=items.filter(x=>normalized(x.nombre||x.name).includes(key));return some.length===1?some[0]:null;
 }
 function read(area,intent,scope){
  const d=window.LuroInventory,stock=window.LuroStock,{owner,module}=scope;
  const scoped=(x)=>d.scoped(x,owner,module);
  if(area==='warehouse'){
   const items=(db.almacen||[]).filter(scoped);
   let period='lunes_jueves';try{if(localStorage.getItem('luroInventoryPeriod:'+owner+'|'+module)==='viernes_domingo')period='viernes_domingo';}catch{}
   const rows=d.shopping(db,owner,module,period);
   if(intent.task==='shopping')return list(rows.filter(x=>x.quantity>0).map(x=>x.nombre+': '+qty(x.quantity,x.unidad)+' por comprar'),'No hay cantidades de compra calculadas para este período. Revisa los productos sin meta.');
   if(intent.task==='critical')return list(items.filter(x=>d.replenishment(x,period).critical).map(x=>x.nombre+': '+qty(x.actual,x.unidad)),'No hay productos críticos.');
   if(intent.task==='notarget')return list(rows.filter(x=>x.issue==='Sin meta del período').map(x=>x.nombre),'No hay agotados sin meta detectados.');
   if(intent.task==='history')return list((db.entradas||[]).filter(scoped).slice(-10).reverse().map(x=>x.producto||x.nombre||'Entrada registrada'),'No hay entradas registradas.');
   if(intent.task==='product'){const x=named(items,intent.name);return x?x.nombre+': '+qty(x.actual,x.unidad):'Dime el nombre del producto tal como aparece en Existencias.';}
   if(intent.task==='overview')return items.length+' productos en Almacén; '+rows.filter(x=>x.quantity>0).length+' con compra sugerida para el período.';
   if(intent.task==='greeting')return 'Hola, soy LAFO. Puedo revisar los faltantes y las existencias de este módulo.';
   return 'Puedo consultar existencias y faltantes; no hago compras ni cambios de inventario.';
  }
  const prepared=(db.produccion_stock||[]).filter(scoped),recipes=(db.productionRecipes||[]).filter(x=>scoped(x)&&!x.deleted),pending=(db.productionHolds||[]).filter(x=>scoped(x)&&x.status==='recorded');
  const recipe=named(recipes,intent.recipe);
  if(intent.task==='available')return list(prepared.filter(x=>Number(x.actual)>0).map(x=>x.nombre+': '+qty(x.actual,x.unidad)),'No hay preparados con existencia.');
  if(intent.task==='pending')return list(pending.map(x=>x.input?.name||'Lote pendiente'),'No hay lotes registrados pendientes de transferir en este módulo.');
  if(intent.task==='recipes')return list(recipes.map(x=>x.name),'No hay recetas guardadas.');
  if(intent.task==='overview')return recipes.length+' recetas, '+prepared.filter(x=>Number(x.actual)>0).length+' preparados con existencia y '+pending.length+' lotes pendientes de transferir.';
  if(intent.task==='planned')return list((db.productionSchedule||[]).filter(x=>scoped(x)&&x.status==='pending').map(x=>x.name),'No hay producción programada.');
  if(intent.task==='alerts')return list(prepared.filter(x=>Number(x.actual)<=0).map(x=>x.nombre),'No hay preparados agotados.');
  if(intent.task==='drafts')return list((db.productionHolds||[]).filter(x=>scoped(x)&&x.status!=='recorded').map(x=>x.input?.name||'Lote en espera'),'No hay borradores de producción.');
  if(['recipe','ingredients'].includes(intent.task)&&recipe)return list((recipe.recipe||[]).map(x=>x.nombre+': '+qty(x.cantidad,x.unidad)),'No hay insumos definidos.');
  if(intent.task==='capacity'&&recipe){
   try{
    const needed=intent.basis==='yield'&&intent.unit?stock.convert(Number(intent.quantity),intent.unit,recipe.unit)/Number(recipe.quantity):Number(intent.quantity||1);
    if(!(needed>0&&needed<=10000))return 'Indica cuántos lotes quieres preparar.';
    const requirements=stock.requirements(db,recipe.recipe,owner,module,needed);
    if(!requirements.length||requirements.some(x=>x.item.actual==null||x.item.actual===''||!Number.isFinite(Number(x.item.actual))))return 'No puedo verificar todas las existencias de esa receta.';
    const short=requirements.filter(x=>Number(x.item.actual)<x.quantity);
    return short.length?'Falta para esa cantidad:\n'+list(short.map(x=>x.item.nombre+': '+qty(x.quantity-Number(x.item.actual),x.item.unidad)),''):'Según el inventario de este módulo, alcanza para '+labels(needed)+' lotes de '+recipe.name+'.';
   }catch{return 'No pude verificar todas las cantidades o unidades de esa receta.';}
  }
  if(intent.task==='stock'){const x=named((db.almacen||[]).filter(scoped),intent.ingredient);if(x)return x.nombre+': '+qty(x.actual,x.unidad);}
  if(intent.task==='chat'&&intent.message)return intent.message;
  return 'Puedo leer los preparados y las recetas. Para ver el detalle, dime el nombre tal como aparece en Producción.';
 }
 function alertRows(area,{owner,module}){
  const d=window.LuroInventory;
  if(!d)return null;
  const scoped=x=>d.scoped(x,owner,module);
  const known=x=>typeof x==='number'&&Number.isFinite(x)||typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x));
  const rows=[];
  if(area==='warehouse'){
   let period='lunes_jueves';
   try{if(localStorage.getItem('luroInventoryPeriod:'+owner+'|'+module)==='viernes_domingo')period='viernes_domingo';}catch{}
   for(const p of (db.almacen||[]).filter(scoped)){
    const r=d.replenishment(p,period), name=String(p.nombre||'Producto sin nombre');
    if(r.actual===null||r.actual<0)rows.push([0,name,'Revisar existencia']);
    else if(r.actual===0)rows.push([0,name,'Agotado'+(r.issue?' · '+r.issue:'')]);
    else if(r.stock===null)rows.push([1,name,'Revisar meta de compra']);
    else if(r.missing>0)rows.push([2,name,'Faltan '+qty(r.missing,p.unidad)]);
   }
  }else{
   for(const h of (db.productionHolds||[]).filter(x=>scoped(x)&&x.status==='recorded'))
    rows.push([1,String(h.input?.name||'Lote'),'Pendiente de transferir']);
   for(const p of (db.produccion_stock||[]).filter(scoped)){
    const name=String(p.nombre||'Preparado sin nombre');
    if(!known(p.actual)||Number(p.actual)<0)rows.push([0,name,'Revisar existencia']);
    else if(Number(p.actual)===0)rows.push([0,name,'Agotado']);
    else if(known(p.ideal)&&Number(p.ideal)>Number(p.actual))
     rows.push([2,name,'Faltan '+qty(Number(p.ideal)-Number(p.actual),p.unidad)+' para la meta']);
   }
  }
  return rows.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1],'es'));
 }
 function styles(){
  if(document.getElementById('lafo-desk-css'))return;
  const css=make('style');css.id='lafo-desk-css';
  css.textContent=`
  .lafo-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:.85rem;margin-top:.65rem;color:#183b38}
  .lafo-main,.lafo-alerts{min-width:0;border:1px solid #c8ddd9;border-radius:16px;background:#fff;overflow:hidden}
  .lafo-bar,.lafo-compose{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;padding:.65rem}
  .lafo-bar{justify-content:space-between;background:#e7f3ee}
  .lafo-compose label{flex:1;min-width:min(100%,11rem);font-size:.85rem}
  .lafo-compose textarea{width:100%;min-height:3.5rem;max-height:8rem;resize:vertical;box-sizing:border-box}
  .lafo-feed{min-height:12rem;height:clamp(12rem,36vh,24rem);overflow:auto;display:flex;flex-direction:column;gap:.55rem;padding:.65rem;background:#f1f7f3}
  .lafo-feed p{max-width:90%;align-self:flex-start;margin:0;padding:.55rem .7rem;background:#fff;border:1px solid #c8ddd9;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}
  .lafo-feed .lafo-mine{align-self:flex-end;background:#d7eee4}
  .lafo-helper{margin:.2rem .65rem .65rem;font-size:.83rem}
  .lafo-alerts h3,.lafo-alerts summary{margin:.7rem .65rem .25rem;font-size:1rem}
  .lafo-alert-list{list-style:none;padding:.35rem .65rem .65rem;margin:0;overflow:auto;max-height:clamp(12rem,40vh,26rem)}
  .lafo-alert-list li{padding:.45rem .56rem;margin:0 0 .4rem;border-radius:.5rem;background:#fff5df;border-left:3px solid #b86c13;overflow-wrap:anywhere}
  .lafo-alert-list li[data-level="0"]{border-color:#b32d2d;background:#fff0ef}
  .lafo-alert-list li[data-level="1"]{border-color:#267466;background:#e6f4ef}
  .lafo-alert-list li span{display:block;font-size:.86rem}
  dialog.lafo-dialog{padding:0;border:1px solid #b0cfc6;border-radius:1rem;width:min(58rem,calc(100% - 1rem));max-width:none;max-height:calc(100dvh - 1rem);overflow:auto;background:#f7fbf9;color:#183b38}
  dialog.lafo-dialog::backdrop{background:#122c32a0}
  .lafo-dialog .lafo-layout{margin:.7rem;min-height:0}
  .lafo-dialog .lafo-feed{height:clamp(9rem,46dvh,31rem)}
  .lafo-layout [hidden]{display:none!important}
  @media(max-width:650px){.lafo-layout{grid-template-columns:minmax(0,1fr)}.lafo-feed{height:32vh;min-height:8rem}.lafo-alert-list{max-height:17vh}.lafo-dialog .lafo-feed{height:31dvh;min-height:7rem}}
  `;
  document.head.append(css);
 }
 function mount(area,meta){
  if(typeof window.LuroLafoRemote!=='function')return;
  const host=document.getElementById(meta.id);if(!host||host.querySelector('[data-lafo-remote]'))return;
  styles();
  const panel=make('details');panel.dataset.lafoRemote=area;panel.className='card';
  const summary=make('summary',meta.title),dock=make('div'),layout=make('div');layout.className='lafo-layout';
  const main=make('section'),bar=make('div'),heading=make('strong',meta.title),expand=make('button','Ampliar chat');
  main.className='lafo-main';bar.className='lafo-bar';expand.className='btn';expand.type='button';expand.setAttribute('aria-haspopup','dialog');
  bar.append(heading,expand);
  const feed=make('div');feed.className='lafo-feed';feed.setAttribute('role','log');feed.setAttribute('aria-live','polite');feed.setAttribute('aria-label','Conversación con LAFO');feed.tabIndex=0;
  const form=make('form'),label=make('label','Pregunta para LAFO'),field=make('textarea'),go=make('button','Enviar');
  field.maxLength=650;field.required=true;field.autocomplete='off';field.rows=2;go.className='btn';form.className='lafo-compose';
  label.append(field);form.append(label,go);
  const helper=make('p','Solo lectura. LAFO recibe tu pregunta y hasta dos preguntas anteriores. No incluyas datos sensibles.');helper.className='lafo-helper';
  const suggestions=make('div');suggestions.className='lafo-bar';
  const ideas=make('details');ideas.append(make('summary','Ideas para preguntar'),suggestions);
  main.append(bar,feed,form,helper,ideas);
  const alerts=make('aside'),alertTitle=make('h3','Alertas del módulo'),empty=make('p','No hay alertas pendientes.'),listNode=make('ul');
  alerts.className='lafo-alerts';empty.className='lafo-helper';listNode.className='lafo-alert-list';listNode.tabIndex=0;listNode.setAttribute('aria-label','Alertas del módulo');
  alerts.append(alertTitle,empty,listNode);
  layout.append(main,alerts);dock.append(layout);
  const dialog=make('dialog');dialog.className='lafo-dialog';dialog.setAttribute('aria-label',meta.title);
  panel.append(summary,dock,dialog);host.prepend(panel);
  function close(){if(dialog.open)dialog.close();}
  dialog.addEventListener('close',()=>{dock.append(layout);expand.textContent='Ampliar chat';if(panel.open&&!panel.hidden&&host.getClientRects().length)expand.focus({preventScroll:true});});
  expand.addEventListener('click',()=>{
   if(dialog.open){close();return;}
   if(!refresh())return;
   dialog.append(layout);dialog.showModal();expand.textContent='Cerrar chat ampliado';expand.focus();
  });
  function append(name,value,mine=false){
   const atBottom=mine||feed.scrollHeight-feed.clientHeight-feed.scrollTop<42;
   const bubble=make('p');bubble.append(make('strong',name),document.createElement('br'),document.createTextNode(String(value)));
   if(mine)bubble.className='lafo-mine';
   feed.append(bubble);
   if(atBottom)feed.scrollTop=feed.scrollHeight;
  }
  let previous=[],last=null,busy=false,generation=0,alertKey='';
  const permitted=()=>!!sesionUser&&tienePermisoPagina(meta.id);
  function reset(){
   ++generation;feed.replaceChildren();listNode.replaceChildren();previous=[];field.value='';go.disabled=false;busy=false;alertKey='';close();
  }
  function refresh(){
   if(!permitted()){panel.hidden=true;if(last){last=null;reset();}return false;}
   panel.hidden=false;
   const now=scope();
   if(!last||!same(now,last)){reset();last=now;append('LAFO','Pregúntame por las existencias, las recetas o lo que está pendiente en esta ventana.');}
   if(dialog.open&&(!panel.open||!host.getClientRects().length))close();
   if(panel.open&&host.getClientRects().length){
    const rows=alertRows(area,now),key=JSON.stringify(rows);
    if(key!==alertKey){
     alertKey=key;
     alertTitle.textContent='Alertas del módulo'+(rows?.length?' · '+rows.length:'');
     empty.textContent=rows?'No hay alertas pendientes.':'No se pudo verificar el inventario.';
     empty.hidden=!!rows?.length;
     const cards=(rows||[]).map(([level,name,description])=>{const li=make('li');li.dataset.level=String(level);li.append(make('strong',name),make('span',description));return li;});
     listNode.replaceChildren(...cards);
    }
   }
   return true;
  }
  form.onsubmit=async ev=>{
   ev.preventDefault();if(!refresh()||busy)return;
   const question=field.value.trim();if(!question)return;
   const id=scope(),ticket=generation;
   field.value='';go.disabled=true;busy=true;append('Tú',question,true);
   try{
    const intents=await window.LuroLafoRemote(area,question,previous);
    if(!permitted()||ticket!==generation||!same(id,scope())){refresh();return;}
    for(const intent of intents)append('LAFO',read(area,intent,id));
    previous=[...previous,{role:'user',content:question}].slice(-2);
   }catch(e){
    if(permitted()&&ticket===generation&&same(id,scope()))
     append('LAFO',e.message==='Servidor no disponible'?'Servidor no disponible':'LAFO no está disponible para tu sesión en este momento.');
   }finally{if(ticket===generation){busy=false;go.disabled=false;}}
  };
  for(const q of meta.examples){const b=make('button',q);b.className='btn';b.type='button';b.onclick=()=>{if(!busy){field.value=q;form.requestSubmit();}};suggestions.append(b);}
  refresh();panel.addEventListener('toggle',refresh);document.addEventListener('visibilitychange',refresh);setInterval(refresh,1500);
 }
 window.mountLuRoLAFOReadOnly=()=>Object.entries(areas).forEach(([k,v])=>mount(k,v));
})();