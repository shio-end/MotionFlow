// SPDX-License-Identifier: GPL-3.0-only
(() => {
  'use strict';
  const engine=window.MotionEdits;
  if(!engine)return;
  const $=id=>document.getElementById(id);
  const editor=$('editor'), t=engine.msg;
  let mode='local',port,provider='',endpoint='',sessionProject,active,seq=0,hideTimer;
  const sheet=document.createElement('aside');
  sheet.id='mfPanel';
  sheet.setAttribute('aria-label','MotionFlow AI');
  sheet.hidden=true;
  sheet.innerHTML='<div class="mfHeading"><span class="mfSpark">✦</span><b>MotionFlow AI</b><button id="mfClose" type="button">×</button></div>'+
    '<div id="mfControls"><div class="mfModes"><button data-mf="local"></button><button data-mf="cloud">Cloud AI</button><button data-mf="mcp">MCP</button></div>'+
    '<div id="mfPair"><code>http://127.0.0.1:39712/mcp</code><p id="mfPairInfo"></p><button id="mfConnect"></button></div>'+
    '<div id="mfCompose"><div class="mfRow"><select id="mfTarget"></select><button id="mfImport"></button></div>'+
    '<input type="file" multiple hidden id="mfFiles" accept="video/*,audio/*,image/*">'+
    '<div id="mfCloud"><div class="mfRow"><button id="mfConfig"></button><button id="mfForget"></button></div><p id="mfPrivacy"></p></div>'+
    '<div id="mfExamples"></div><textarea id="mfPrompt" maxlength="1400" rows="2" dir="auto"></textarea>'+
    '<div class="mfRow"><button id="mfUndo"></button><button id="mfRun" class="mfPrimary"></button></div></div></div>'+
    '<div id="mfReview" hidden><strong id="mfOrigin"></strong><p id="mfNames"></p><ol id="mfSteps"></ol>'+
    '<div class="mfRow"><button id="mfCancel"></button><button id="mfApply" class="mfPrimary"></button></div></div>'+
    '<div id="mfStatus" role="status" aria-live="polite"></div>';
  const notice=document.createElement('div');
  notice.id='mfNotice';notice.hidden=true;notice.setAttribute('role','status');
  notice.innerHTML='<span></span><button id="mfRevert"></button>';
  editor.append(sheet,notice);

  const say=text=>{$('mfStatus').textContent=text};
  const post=payload=>port?.postMessage(JSON.stringify({...payload,th:window.omsI18n.language==='th'}));
  const android=()=>t('เปิดฟีเจอร์นี้ใน MotionFlow สำหรับ Android','Available in the MotionFlow Android app');
  function flash(text,undo=false){
    clearTimeout(hideTimer);
    notice.firstChild.textContent=text;
    $('mfRevert').hidden=!undo;
    notice.hidden=false;
    hideTimer=setTimeout(()=>notice.hidden=true,4200);
  }
  function labels(){
    $('mfClose').setAttribute('aria-label',t('ปิด','Close'));
    sheet.querySelector('[data-mf=local]').textContent=t('บนเครื่อง','On device');
    $('mfTarget').setAttribute('aria-label',t('คลิปเป้าหมาย','Target clip'));
    $('mfPrompt').setAttribute('aria-label',t('คำสั่งตัดต่อ','Editing instructions'));
    $('mfImport').textContent=t('+ สื่อ','+ Media');
    $('mfUndo').textContent=$('mfRevert').textContent=t('↶ ย้อนกลับ','↶ Undo');
    $('mfApply').textContent=t('ใช้กับไทม์ไลน์','Apply edits');
    $('mfCancel').textContent=t('ยกเลิก','Cancel');
    $('mfPrivacy').textContent=t('ส่งคำสั่ง ประเภทเลเยอร์ และข้อมูลเวลาเท่านั้น ไม่ส่งไฟล์สื่อ อาจมีค่า API',
      'Sends instructions, layer types and timing. Media stays here. API fees may apply.');
    $('mfForget').textContent=t('ล้างคีย์','Clear key');
    const samples=t(['แบ่งครึ่ง','ตัดช่วงเงียบ','ต่อคลิป','แบ่งที่จุดเล่น','ตัดออก 1-2','ซูม 120%','ข้อความ สวัสดี','เสียง 50%','เฟด 0.5'],
      ['Split in half','Remove silence','Join clips','Split here','Cut 1-2','Zoom 120%','Caption Hello','Volume 50%','Fade 0.5']);
    $('mfExamples').replaceChildren(...samples.map(value=>{
      const b=document.createElement('button');b.textContent=value;
      b.onclick=()=>{$('mfPrompt').value=value;say('')};
      return b;
    }));
  }
  function refresh(){
    const local=mode==='local', mcp=mode==='mcp';
    for(const el of sheet.querySelectorAll('[data-mf]'))el.setAttribute('aria-pressed',String(el.dataset.mf===mode));
    $('mfPair').hidden=!mcp;
    $('mfCompose').hidden=mcp;
    $('mfCloud').hidden=local;
    $('mfExamples').hidden=!local;
    $('mfConfig').textContent=provider||t('ตั้งค่าโมเดลและ API key','Set model and API key');
    $('mfForget').hidden=!provider;
    $('mfRun').textContent=local?t('ตัดต่อทันที','Edit now'):t('สร้างแผน','Plan edits');
    $('mfPrompt').placeholder=local?t('เช่น แบ่งที่ 3 หรือพิมพ์ทีละคำสั่งต่อบรรทัด','Try Split at 3, one instruction per line'):
      t('เช่น เก็บ 5 วินาทีแรก ลดเสียงครึ่งหนึ่ง แล้วซูมเข้า','Describe your edit in your own words');
    $('mfConnect').textContent=endpoint?t('หยุด MCP','Stop MCP'):t('จับคู่บนเครื่อง','Pair on device');
    $('mfConnect').className=endpoint?'mfDanger':'mfPrimary';
    $('mfPairInfo').textContent=!port?android():endpoint?
      t('เปิดแล้ว รอคำสั่งจากไคลเอนต์ ตรวจแผนที่นี่ก่อนใช้ทุกครั้ง','Listening. Review each incoming edit here before applying.'):
      t('เชื่อมแอป MCP ด้วยโทเคนชั่วคราว ดูเวลาและประเภทเลเยอร์ได้ หยุดเมื่อออกจากโปรเจกต์หรือสลับแอป',
        'Pair an MCP client with a temporary token. Shares timing and layer types. Stops on leaving this project or app.');
    editor.classList.toggle('mfPaired',!!endpoint);
    $('mfControls').hidden=!!active;
    $('mfReview').hidden=!active;
    $('mfApply').hidden=!active?.plan;
  }
  function targets(id){
    const context=engine.context(id), all=engine.layers();
    $('mfTarget').replaceChildren(...context.layers.filter(l=>l.editable).map(l=>
      new Option(l.id+'  ·  '+all.get(l.id).name+'  ('+l.start.toFixed(1)+'–'+l.end.toFixed(1)+' s)',l.id)));
    if(context.selected)$('mfTarget').value=context.selected;
    else $('mfTarget').add(new Option(t('ยังไม่มีคลิป','No clips yet'),''));
  }
  function show(next=mode){
    if(!model.project||!editor.offsetWidth)return;
    notice.hidden=true;mode=next;
    labels();targets();refresh();say('');
    sheet.hidden=false;sheet.scrollTop=0;
  }
  function close(){
    if(active?.source==='import'&&editor.offsetWidth)return;
    if(active)cancel();
    sheet.hidden=true;
  }
  function unpair(){
    if(active?.source==='mcp')cancel();
    if(endpoint)post({type:'unpair'});
    endpoint='';sessionProject=null;refresh();
  }
  function exit(){
    close();unpair();notice.hidden=true;
    $('mfPrompt').value='';$('mfTarget').replaceChildren();mode='local';
  }
  const oldBack=window.omsAppBackRouter.handleInternalBack.bind(window.omsAppBackRouter);
  window.omsAppBackRouter.handleInternalBack=(...args)=>{
    if(!sheet.hidden&&!document.querySelector('dialog[open]')){close();return true}
    return oldBack(...args);
  };
  new MutationObserver(()=>{if(editor.classList.contains('hidden'))exit()})
    .observe(editor,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(active&&active.source!=='import')cancel();unpair()}});
  document.addEventListener('click',e=>{
    if(!e.target.closest('.mfLaunch'))return;
    if(!sheet.hidden){close();return}
    if(ui.drawerMode&&ui.drawerMode!=='multi')ui.closeDrawer({immediate:true});
    show(endpoint?'mcp':mode);
  });
  document.addEventListener('pointerdown',e=>{
    if(!sheet.hidden&&!active&&!sheet.contains(e.target)&&!e.target.closest('.mfLaunch'))close();
    if(!notice.contains(e.target))notice.hidden=true;
  },true);
  sheet.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close()}
    if(e.ctrlKey&&e.key==='Enter'&&!active&&mode!=='mcp')$('mfRun').click();
  });
  $('mfClose').onclick=close;
  for(const b of sheet.querySelectorAll('[data-mf]'))b.onclick=()=>{
    mode=b.dataset.mf;refresh();say('');
  };
  $('mfImport').onclick=()=>$('mfFiles').click();
  $('mfFiles').onchange=async()=>{
    const files=[...$('mfFiles').files];$('mfFiles').value='';
    if(!files.length)return;
    const task=start('import');
    if(!task)return;
    $('mfCancel').hidden=true;
    try{
      const result=await engine.importFiles(files);
      if(task===active){
        finish(task);targets();
        say(t('นำเข้าแล้ว ','Imported ')+result.imported+'/'+files.length+(result.errors.length?t(' · ตรวจรูปแบบไฟล์',' · Check file format'):''));
      }
    }catch(e){if(active===task){finish(task);say(e.message)}}
  };
  $('mfUndo').onclick=$('mfRevert').onclick=()=>{
    close();notice.hidden=true;
    try{if(!engine.undo())flash(t('ไม่มีรายการให้ย้อนกลับ','Nothing to undo'))}
    catch(error){flash(error.message)}
  };
  $('mfConfig').onclick=()=>port?post({type:'configure'}):say(android());
  $('mfForget').onclick=()=>post({type:'forget'});
  $('mfConnect').onclick=()=>endpoint?unpair():port?post({type:'pair'}):say(android());
  function start(source,request){
    if(active)return null;
    const task=active={source,request,id:String(++seq),controller:new AbortController()};
    $('mfNames').textContent='';
    $('mfSteps').replaceChildren();
    $('mfOrigin').textContent=source==='import'?t('กำลังนำเข้า…','Importing…'):
      source==='cloud'?t('กำลังขอแผนจาก AI…','Planning with AI…'):t('ตรวจสอบคลิปบนเครื่อง…','Checking clip locally…');
    $('mfCancel').hidden=false;
    $('mfPrompt').blur();refresh();say('');
    if(source!=='import')task.timer=setTimeout(()=>{
      if(task===active)cancel(t('หมดเวลา ลองอีกครั้ง','Request timed out'));
    },source==='mcp'?45000:60000);
    return task;
  }
  function finish(task){
    clearTimeout(task.timer);
    if(active===task){active=null;refresh()}
  }
  function reject(task,reason){
    if(task!==active)return;
    task.controller.abort();
    if(task.source==='cloud')post({type:'abort'});
    finish(task);say(reason);
    task.request?.reply(reason,true);
  }
  function cancel(reason=t('ยกเลิกแล้ว','Cancelled')){
    if(active)reject(active,reason);
  }
  $('mfCancel').onclick=()=>cancel();
  function apply(task){
    if(task!==active||!task.plan)return;
    try{
      const result=task.plan.publish();
      finish(task);close();$('mfPrompt').value='';
      flash('✓ '+result.notes.join(' · '),result.changed);
      task.request?.reply(JSON.stringify({applied:true,timeline:engine.context()}));
    }catch(e){reject(task,e.message)}
  }
  $('mfApply').onclick=()=>apply(active);
  async function plan(task,input){
    try{
      const prepared=await engine.prepare(input,task.snapshot,task.controller.signal);
      if(task!==active)return;
      task.plan=prepared;
      if(task.source==='local'&&!input.edits.some(a=>a.op==='silence')){apply(task);return}
      $('mfOrigin').textContent=(task.source==='mcp'?'MCP':task.source==='cloud'?'Cloud AI':'Smart Cut')+
        t(' · ตรวจแผนตัดต่อ',' · Review edits');
      $('mfNames').textContent=prepared.targets.join('  •  ');
      $('mfSteps').replaceChildren(...prepared.notes.map(note=>{
        const li=document.createElement('li');li.textContent=note;return li;
      }));
      sheet.scrollTop=0;
      refresh();
    }catch(e){reject(task,e.message)}
  }
  $('mfRun').onclick=()=>{
    const prompt=$('mfPrompt').value.trim();
    if(!prompt){say(t('พิมพ์คำสั่งหรือแตะตัวอย่าง','Enter instructions or tap an example'));return}
    if(mode==='cloud'&&(!port||!provider)){say(!port?android():t('ตั้งค่าโมเดลและคีย์ก่อน','Configure a model and key first'));return}
    const task=start(mode);
    if(!task)return;
    try{
      task.snapshot=engine.capture($('mfTarget').value);
      const context=task.snapshot.ctx;
      if(mode==='local')plan(task,engine.local(prompt,context));
      else post({type:'cloud',id:task.id,prompt,context,rules:
        'You are the MotionFlow editing planner. Return JSON only. The timeline is supplied in the request. '+
        'Do not invent media or operations. If unsupported return {"edits":[]}. '+engine.instructions});
    }catch(e){reject(task,e.message)}
  };

  const versions=['2025-11-25','2025-06-18','2025-03-26'];
  function rpc(packet){
    const send=obj=>post({type:'response',id:packet.id,data:obj?JSON.stringify(obj):''});
    let id=null;
    const error=(code,message)=>send({jsonrpc:'2.0',id,error:{code,message}});
    const result=value=>send({jsonrpc:'2.0',id,result:value});
    const reply=(text,isError=false)=>result({content:[{type:'text',text}],isError});
    let req;
    try{req=JSON.parse(packet.data)}catch{return error(-32700,'Parse error')}
    if(req?.jsonrpc!=='2.0'||typeof req.method!=='string')return error(-32600,'Invalid request');
    if(!Object.hasOwn(req,'id')){
      if(req.method==='notifications/cancelled'&&active?.request?.id===req.params?.requestId&&active?.source==='mcp')cancel();
      return send(null);
    }
    if(!['string','number'].includes(typeof req.id))return error(-32600,'Invalid id');
    id=req.id;
    if(!endpoint||!sessionProject||sessionProject!==model.project.id||!editor.offsetWidth||document.hidden)return error(-32001,'Session ended');
    const params=req.params||{};
    switch(req.method){
      case 'initialize': return result({
        protocolVersion:versions.includes(params.protocolVersion)?params.protocolVersion:versions[0],
        capabilities:{tools:{listChanged:false}},serverInfo:{name:window.motionFlowInfo.name,version:window.motionFlowInfo.version}
      });
      case 'ping': return result({});
      case 'tools/list': return result({tools:[
        {name:'get_timeline',description:'Read clip aliases, types and timing. No media or filenames.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
        {name:'edit_timeline',description:'Propose edits. Wait for approval on the phone. '+engine.instructions,inputSchema:engine.schema}
      ]});
      case 'tools/call': {
        if(params.name==='get_timeline')return reply(JSON.stringify(engine.context()));
        if(params.name!=='edit_timeline')return error(-32602,'Unknown tool');
        if(active||!sheet.hidden&&mode!=='mcp')return reply('Editor busy',true);
        try{
          const snapshot=engine.capture();
          show('mcp');
          const task=start('mcp',{id,reply,wire:packet.id});task.snapshot=snapshot;
          plan(task,params.arguments);
        }catch(e){reply(e.message,true)}
        return;
      }
      default: return error(-32601,'Method not found');
    }
  }
  window.addEventListener('message',event=>{
    if(event.data!=='motionflow-assistant'||!event.ports[0]||port||(event.source&&event.source!==window))return;
    port=event.ports[0];
    port.onmessage=({data})=>{
      const packet=JSON.parse(data),task=active;
      switch(packet.type){
        case 'provider':provider=packet.data;refresh();say('');break;
        case 'paired':
          endpoint=packet.data;
          sessionProject=endpoint?model.project?.id:null;
          if(endpoint)say('');
          if(!endpoint&&task?.source==='mcp')cancel();
          if(endpoint&&(!editor.offsetWidth||!sessionProject))unpair();
          refresh();break;
        case 'pairError':say(t('เปิดพอร์ต 39712 ไม่ได้','Port 39712 unavailable'));break;
        case 'rpc':rpc(packet);break;
        case 'timeout':if(task?.request?.wire===packet.id)cancel();break;
        case 'plan':
        case 'error':
          if(task?.id!==packet.id||task.source!=='cloud')return;
          if(packet.type==='error')return reject(task,t('ตรวจคีย์ โมเดล หรือเครือข่าย · ','Check model, key or network · ')+packet.data);
          try{plan(task,JSON.parse(packet.data))}catch{reject(task,t('AI ส่งแผนไม่ถูกต้อง','Invalid model response'))}
          break;
      }
    };
    refresh();
  });
  labels();refresh();
})();
