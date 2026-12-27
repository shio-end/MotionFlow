// SPDX-License-Identifier: GPL-3.0-only
// MotionFlow 1.2. Compile edits on detached layer data, then publish one history entry.
'use strict';
function createMotionEdits({model,ui,clock,media,renderer,history,timeline,autosave,bus,clamp,uid,mediaClipMap}) {
  const msg = (th,en) => window.omsI18n?.language==='th' ? th : en;
  const fail = (th,en) => { throw Error(msg(th,en)); };
  const types = ['video','audio','image','text','shape'];
  const isAV = l => ['video','audio'].includes(l.type);
  const valid = l => types.includes(l.type) && !l.locked && !l.hidden && !l.groupId;
  const aliases = new Map();
  let owner;
  function layers(){
    if(owner!==model.project?.id){owner=model.project?.id;aliases.clear()}
    const result = new Map();
    for(const l of model.layers){
      if(!types.includes(l.type))continue;
      if(!aliases.has(l.id)) aliases.set(l.id,'C'+(aliases.size+1));
      result.set(aliases.get(l.id),l);
    }
    return result;
  }
  const seconds = n => +n.toFixed(4);
  function context(preferred){
    const all = layers();
    const available = [...all].filter(([,l])=>valid(l));
    const active = available.find(([id])=>id===preferred) ||
      available.find(([,l])=>l.id===model.selected) ||
      available.find(([,l])=>isAV(l)) || available[0];
    return {
      fps:model.project.fps, duration:seconds(model.project.duration), playhead:seconds(model.time),
      selected:active?.[0]||null,
      layers:[...all].map(([id,l])=>({id,type:l.type,editable:valid(l),start:seconds(l.start),end:seconds(l.start+l.duration)}))
    };
  }

  // One grammar for cloud output and MCP. Only these fields cross into the engine.
  const fields = {
    split:['layer','at'], trim:['layer','from','to'], cut:['layer','from','to'],
    silence:['layer'], volume:['layer','percent'], move:['layer','at'],
    zoom:['layer','percent'], fade:['layer','duration'], caption:['text','at','duration'],
    sequence:['layers','at'], seek:['at']
  };
  const number = {type:'number',minimum:0,maximum:86400};
  const alias = {type:'string',pattern:'^C[1-9][0-9]*$'};
  const schema = {
    type:'object',required:['edits'],additionalProperties:false,properties:{
      edits:{type:'array',minItems:1,maxItems:12,items:{
        type:'object',required:['op'],additionalProperties:false,properties:{
          op:{type:'string',enum:Object.keys(fields)}, layer:alias, at:number, from:number, to:number,
          text:{type:'string',minLength:1,maxLength:160},duration:number,
          percent:{type:'number',minimum:0,maximum:300},
          layers:{type:'array',minItems:2,maxItems:24,uniqueItems:true,items:alias}
        }
      }}
    }
  };
  const instructions = 'Use get_timeline first. Return { "edits": [...] } with 1-12 edits. '+
    'All times are absolute timeline seconds. layer defaults to selected. Only editable layers. '+
    'split(layer,at) divides a clip. trim(layer,from,to) keeps a range, cut(layer,from,to) removes it. '+
    'Both close the gap within that clip. silence(layer) detects and removes pauses locally. '+
    'Use only one trim, cut or silence per original clip, before split. '+
    'volume(layer,percent) 0-100 for video/audio. move(layer,at). zoom(layer,percent) 25-300 animated to relative size. '+
    'fade(layer,duration) visual fade in/out, duration per side. caption(text,at,duration) literal overlay, max 160 characters. '+
    'sequence(layers,at) places listed clips end to end in array order. seek(at) moves the playhead. '+
    'Use the given layer aliases, e.g. {"edits":[{"op":"split","layer":"C1","at":2}]}.';
  function validate(input){
    const bad = ()=>fail('รูปแบบคำสั่งไม่ถูกต้องหรือเกินขอบเขต','Invalid or unsupported edit plan');
    if(!input||Object.keys(input).length!==1||!Array.isArray(input.edits)||!input.edits.length||input.edits.length>12)bad();
    for(const a of input.edits){
      if(!a||typeof a.op!=='string'||!Object.hasOwn(fields,a.op))bad();
      const keys=fields[a.op];
      if(Object.keys(a).some(k=>k!=='op'&&!keys.includes(k)))bad();
      for(const key of keys){
        const value=a[key];
        if(key==='layer'&&value===undefined)continue;
        if(key==='layer'){
          if(typeof value!=='string'||!/^C[1-9]\d*$/.test(value))bad();
        }else if(key==='layers'){
          if(!Array.isArray(value)||value.length<2||value.length>24||new Set(value).size!==value.length||
            !value.every(v=>typeof v==='string'&&/^C[1-9]\d*$/.test(v)))bad();
        }else if(key==='text'){
          if(typeof value!=='string'||!value.trim()||value.length>160||/[<>\u0000-\u001f]/.test(value))bad();
        }else if(!Number.isFinite(value)||value<0||value>86400)bad();
      }
    }
    return input.edits;
  }

  function local(prompt,ctx){
    const target = ctx.layers.find(l=>l.id===ctx.selected);
    const start = target?.start||0;
    const edits = prompt.trim().split(/[\n;]+/).filter(x=>x.trim()).map(line=>{
      const text=line.trim().replace(/[๐-๙]/g,c=>String(c.charCodeAt(0)-3664));
      let m;
      if((m=text.match(/^(?:caption|text|ข้อความ|ใส่ข้อความ|เพิ่มข้อความ|ซับ|ใส่ซับ)\s+(.+)$/i)))
        return {op:'caption',text:line.trim().slice(text.length-m[1].length),at:ctx.playhead,duration:2};
      const s=text.replace(/(\d)\s*(?:วินาที|วิ|seconds?|s)$/i,'$1').trim();
      if(/^(?:แบ่งครึ่ง|แบ่งครึ่งคลิป|split in half)$/i.test(s)&&target)
        return {op:'split',at:(target.start+target.end)/2};
      if(/^(?:ตัดช่วงเงียบ|ลบช่วงเงียบ|ตัดเสียงเงียบ|remove silence|silence)$/i.test(s))return {op:'silence'};
      if(/^(?:ต่อคลิป|เรียงคลิป|ต่อวิดีโอ|sequence|join clips)$/i.test(s)){
        const ids=ctx.layers.filter(l=>l.type==='video'&&l.editable).map(l=>l.id).reverse();
        if(ids.length<2)fail('เพิ่มวิดีโออย่างน้อย 2 คลิปก่อน','Import at least two video clips');
        return {op:'sequence',layers:ids,at:0};
      }
      if(/^(?:ปิดเสียง|mute)$/i.test(s))return {op:'volume',percent:0};
      if((m=s.match(/^(?:แบ่ง(?:คลิป)?|ตัด(?:คลิป)?|split)\s*(?:ที่|ตรง|at)?\s*(\d+(?:\.\d+)?|หัวอ่าน|จุดเล่น|here)?$/i)))
        return {op:'split',at:m[1]&&!isNaN(+m[1])?+m[1]:ctx.playhead};
      if((m=s.match(/^(เก็บ|ตัดออก|ลบช่วง|ตัดช่วง|trim|cut)\s*(\d+(?:\.\d+)?)\s*(?:-|–|ถึง|to)\s*(\d+(?:\.\d+)?)$/i)))
        return {op:/เก็บ|trim/i.test(m[1])?'trim':'cut',from:+m[2],to:+m[3]};
      if((m=s.match(/^(?:เหลือ|ตัด(?:คลิป)?(?:นี้)?ให้เหลือ|เก็บ|keep)\s*(\d+(?:\.\d+)?)$/i)))
        return {op:'trim',from:start,to:start+(+m[1])};
      if((m=s.match(/^(?:ย้ายไป|ย้ายคลิปไป|move)\s*(\d+(?:\.\d+)?)$/i)))return {op:'move',at:+m[1]};
      if((m=s.match(/^(?:ไปที่|seek)\s*(\d+(?:\.\d+)?)$/i)))return {op:'seek',at:+m[1]};
      if((m=s.match(/^(?:ปรับเสียง|เสียง|volume)\s*(\d+(?:\.\d+)?)\s*%?$/i)))return {op:'volume',percent:+m[1]};
      if((m=s.match(/^(?:ซูม|zoom)\s*(\d+(?:\.\d+)?)\s*%?$/i)))return {op:'zoom',percent:+m[1]};
      if((m=s.match(/^(?:เฟด|fade)\s*(\d+(?:\.\d+)?)$/i)))return {op:'fade',duration:+m[1]};
      fail('ลองคำสั่งตัวอย่าง หรือเลือกคลาวด์สำหรับภาษาธรรมชาติ','Try an example or use Cloud for free-form instructions');
    });
    return {edits};
  }

  // Learn two energy clusters per source on the phone. Only remove sustained
  // low-energy intervals, retaining a speech margin on each side.
  async function speechRanges(l,frame,snap){
    const map=mediaClipMap(l,l.start);
    if(map.extendIn>0.001||map.extendOut>0.001)
      fail('ตัดส่วนค้างเฟรมออกก่อนวิเคราะห์','Trim freeze extensions before detecting pauses');
    if(!l.audioWave?.length && map.sourceDuration>600)
      fail('ใช้คลิปสั้นกว่า 10 นาทีเพื่อวิเคราะห์เสียง','Use a clip shorter than 10 minutes to analyze audio');
    if(!await media.analyzeWaveform(l)||!l.audioWaveDuration)fail('อ่านเสียงไม่ได้ ลองคลิปที่มีเสียง','Cannot decode audio in this clip');
    const step=l.audioWaveDuration/l.audioWave.length;
    const wave=l.audioWave.slice(Math.floor(map.sourceIn/step),Math.ceil(map.sourceOut/step));
    const none=()=>fail('ไม่พบช่วงเงียบที่ตัดได้อย่างปลอดภัย','No clear pauses to cut');
    if(!wave.length||step/map.speed>.15)none();
    let low=Math.min(...wave),high=Math.max(...wave);
    for(let j=0;j<12;j++){
      const mid=(low+high)/2;
      let a=0,b=0,n=0;
      for(const v of wave){if(v<=mid){a+=v;n++}else b+=v}
      if(!n||n===wave.length)none();
      low=a/n;high=b/(wave.length-n);
    }
    if(high<6||low>high*.45)none();
    const threshold=Math.min(high*.25,low+(high-low)*.18);
    const end=l.start+l.duration, keep=[];
    let cursor=l.start;
    for(let i=0;i<wave.length;){
      if(wave[i]>threshold){i++;continue}
      const first=i;
      while(i<wave.length&&wave[i]<=threshold)i++;
      if((i-first)*step/map.speed<.55)continue;
      const left=snap(l.start+first*step/map.speed+.11);
      const right=snap(l.start+i*step/map.speed-.11);
      if(first>0&&left-cursor>=frame)keep.push([cursor,Math.min(end,left)]);
      cursor=i===wave.length?end:Math.max(cursor,right);
    }
    if(end-cursor>=frame)keep.push([cursor,end]);
    if(!keep.length||keep.length===1&&keep[0][1]-keep[0][0]>=l.duration-frame)none();
    if(keep.length>16)fail('พบหลายช่วงเกินไป กรุณาแบ่งคลิปก่อน','Too many pauses, split the clip first');
    return keep;
  }

  function ensureEditor(){
    if(!model.project||document.hidden||!document.querySelector('#editor').offsetWidth||renderer.exporting||
      document.querySelector('dialog[open],#exportSheet:not(.hidden),#exportResultPreview:not(.hidden),#exportProgressOverlay:not(.hidden)')||
      ui.vectorPenState||window.omsMobileCompat?.freehandActive()||window.omsGroupWorkspace?.current()||
      ui.drawerMode==='multi'||ui._numericEditor)
      fail('กลับมาหน้าตัดต่อหลักก่อน','Return to the main editor first');
  }
  // Never put project contents or filenames in a remote request. The separate
  // fingerprint is used only locally, to reject stale edits after a manual change.
  function capture(preferred){
    ensureEditor();
    return {project:model.project, fingerprint:autosave.fingerprint(),ctx:context(preferred)};
  }
  function fresh(s){
    ensureEditor();
    if(model.project!==s.project||autosave.fingerprint()!==s.fingerprint)
      fail('ไทม์ไลน์เปลี่ยนแล้ว กรุณาสั่งใหม่','Timeline changed, request a new plan');
  }
  async function prepare(input,s,signal){
    const ops=validate(input);
    fresh(s);
    const all=layers(), fps=s.ctx.fps, frame=1/fps, snap=t=>Math.round(t*fps)/fps;
    const copy=l=>JSON.parse(JSON.stringify(model.cleanLayer(l,{includeMedia:false,captureMedia:false})));
    const drafts=new Map(),titles=[],notes=[];
    let focus=null,seek=null,extra=0;
    const rangeError=()=>fail('ตรวจเวลาอีกครั้ง ต้องอยู่ในคลิปและเหลืออย่างน้อย 1 เฟรม','Check the time range and leave at least one frame');
    function draft(id){
      const src=all.get(id);
      if(!src||!valid(src))fail('เลือกเลเยอร์ที่แสดงอยู่และไม่ได้ล็อก','Select a visible, unlocked layer');
      if(!drafts.has(id))drafts.set(id,{src,parts:[copy(src)],compacted:false});
      return drafts.get(id);
    }
    function shift(part,to){
      const delta=snap(to)-part.start;
      part.start=snap(to);
      for(const arr of Object.values(part.kf||{}))for(const k of arr)k.t+=delta;
    }
    function slice(d,part,intervals,closeGap){
      if((extra+=intervals.length-1)>24)fail('แบ่งได้ไม่เกิน 24 ชิ้นต่อครั้ง','Limit of 24 new segments');
      if(intervals.length>1&&model.layers.some(l=>l.parentId===d.src.id))
        fail('แยกเลเยอร์ลูกก่อนแบ่งคลิป','Detach child layers before splitting');
      let cursor=part.start;
      const pieces=intervals.map(([a,b],i)=>{
        const p=JSON.parse(JSON.stringify(part));
        if(a<part.start-1e-5||b>part.start+part.duration+1e-5||b-a<frame-1e-5)rangeError();
        if(a>part.start+1e-6)timeline.trimLayerBoundary(p,'trimL',a);
        if(b<part.start+part.duration-1e-6)timeline.trimLayerBoundary(p,'trimR',b);
        if(i){
          p.id=uid('layer');
          for(const arr of Object.values(p.kf||{}))for(const k of arr)k.id=uid('kf');
        }
        if(closeGap)shift(p,cursor);
        cursor=p.start+p.duration;
        return p;
      });
      d.parts.splice(d.parts.indexOf(part),1,...pieces);
      focus=pieces.at(-1);
    }
    for(const a of ops){
      if(signal.aborted)throw Error('Cancelled');
      const at=snap(a.at??0),id=a.layer||s.ctx.selected;
      if((a.op==='move'||a.op==='sequence')&&at>s.ctx.duration+300)rangeError();
      if(a.op==='seek'){
        if(at>s.ctx.duration+frame/2)rangeError();
        seek=at;notes.push(msg('หัวอ่าน','Seek')+' '+seconds(at)+' s');continue;
      }
      if(a.op==='caption'){
        const duration=snap(a.duration);
        if(duration<frame||duration>300||at>s.ctx.duration+frame/2)rangeError();
        const {width,height}=model.project;
        const l=model.defaultLayer('text',{name:'Caption',text:a.text,start:at,duration,
          x:width/2,y:height*.82,w:width*.92,fontSize:Math.round(Math.min(width*.065,height*.065)),
          color:'#ffffff',stroke:'#08111c',strokeWidth:3});
        titles.push(l);focus=l;
        notes.push(msg('ข้อความ','Caption')+' “'+a.text+'” · '+seconds(at)+'–'+seconds(at+duration)+' s');continue;
      }
      if(a.op==='sequence'){
        let t=at;
        for(const name of a.layers){
          const {parts}=draft(name);
          const delta=t-parts[0].start;
          for(const p of parts)shift(p,p.start+delta);
          t=snap(parts.at(-1).start+parts.at(-1).duration);
        }
        focus=draft(a.layers[0]).parts[0];
        notes.push(msg('ต่อคลิป','Sequence')+' '+a.layers.join(' → ')+' · '+seconds(at)+' s');continue;
      }
      const d=draft(id), first=d.parts[0], end=first.start+first.duration;
      const note=text=>notes.push(id+' · '+text);
      if(['silence','volume'].includes(a.op)&&!isAV(first))fail('เลือกคลิปวิดีโอหรือเสียงก่อน','Choose video or audio');
      if(['zoom','fade'].includes(a.op)&&first.type==='audio')fail('เลือกเลเยอร์ภาพ','Choose a visual layer');
      focus=first;
      if(a.op==='split'){
        const part=d.parts.find(p=>at>p.start&&at<p.start+p.duration);
        if(!part)rangeError();
        slice(d,part,[[part.start,at],[at,part.start+part.duration]],false);
        note(msg('แบ่งที่ ','Split at ')+seconds(at)+' s');
      }else if(['cut','trim','silence'].includes(a.op)){
        if(d.compacted||d.parts.length!==1)fail('ตัดช่วงก่อนแบ่งคลิป และตัดทีละช่วง','Use one range edit per clip, before splitting');
        d.compacted=true;
        if(a.op==='silence'){
          const keep=await speechRanges(d.src,frame,snap);
          if(signal.aborted)throw Error('Cancelled');
          const mapped=keep.map(pair=>pair.map(t=>t-d.src.start+first.start));
          slice(d,first,mapped,true);
          const removed=first.duration-keep.reduce((sum,[a,b])=>sum+b-a,0);
          note(msg('ตัดช่วงเงียบ ','Remove pauses ')+removed.toFixed(2)+' s · '+keep.length+msg(' ช่วง',' segments'));
        }else{
          let left=snap(a.from),right=snap(a.to);
          if(Math.abs(a.from-first.start)<frame/2)left=first.start;
          if(Math.abs(a.to-end)<frame/2)right=end;
          if(left<first.start-1e-5||right>end+1e-5||right-left<frame-1e-5)rangeError();
          const keep=a.op==='trim'?[[left,right]]:[[first.start,left],[right,end]].filter(([x,y])=>y-x>1e-5);
          if(!keep.length||right-left>=first.duration-1e-5)rangeError();
          slice(d,first,keep,true);
          note(msg(a.op==='trim'?'เก็บ ':'ตัดออก ',a.op==='trim'?'Keep ':'Remove ')+seconds(left)+'–'+seconds(right)+' s');
        }
      }else if(a.op==='move'){
        const delta=at-first.start;
        for(const p of d.parts)shift(p,p.start+delta);
        note(msg('ย้ายไป ','Move to ')+seconds(at)+' s');
      }else if(a.op==='volume'){
        if(a.percent>100)fail('เสียง 0–100%','Volume 0–100%');
        for(const p of d.parts)p.volume=a.percent/100;
        note(msg('เสียง ','Volume ')+a.percent+'%');
      }else if(a.op==='zoom'){
        if(a.percent<25||a.percent>300)fail('ซูม 25–300%','Zoom 25–300%');
        for(const p of d.parts)for(const k of ['scaleX','scaleY']){
          model.anim.setKey(p,k,p.start,p[k],'linear',.0001);
          model.anim.setKey(p,k,p.start+p.duration,p[k]*a.percent/100,'linear',.0001);
        }
        note(msg('ซูม ','Zoom ')+a.percent+'%');
      }else if(a.op==='fade'){
        const dur=snap(a.duration);
        for(const p of d.parts){
          if(dur<frame||dur*2>p.duration+1e-6)rangeError();
          for(const [offset,value] of [[0,0],[dur,p.opacity],[p.duration-dur,p.opacity],[p.duration,0]])
            model.anim.setKey(p,'opacity',p.start+offset,value,'linear',.0001);
        }
        note(msg('เฟดเข้าและออก ','Fade in and out ')+seconds(dur)+' s');
      }
    }
    const changed=!!(drafts.size||titles.length);
    const publish=()=>{
      fresh(s);
      if(signal.aborted)throw Error('Cancelled');
      clock.stop({continuePreRender:false});
      timeline.cancelTimelineMomentum();timeline.cancelScrollFrameSettle();
      ui.closeDrawer({immediate:true});
      timeline.manualScrollActive=false;
      const before=changed&&history.capture();
      const past=history.past.slice(),future=history.future.slice();
      try{
        for(const {src,parts} of drafts.values()){
          // Keep live decoders on original clips. Copies share the asset, not the playback element.
          for(const k of ['start','duration','sourceIn','sourceOut','mediaExtendIn','mediaExtendOut','volume','kf'])
            if(Object.hasOwn(parts[0],k))src[k]=parts[0][k];
          for(const p of parts.slice(1)){
            p.dataUrl=src.dataUrl;p.assetId=src.assetId;
            model.layers.splice(model.layers.indexOf(src),0,p);
            model.hydrateLayer(p);
          }
        }
        for(const p of titles){model.layers.unshift(p);model.hydrateLayer(p)}
        if(changed){
          history.past.push(before);history.future=[];history.trim();
          model.selected=focus.id;
          model.syncProjectDurationToContent('motionflow-ai');
          bus.emit('model:changed');
          window.omsTimelinePreRender?.invalidate?.('motionflow-ai');
        }
        model.time=clamp(seek??focus?.start??model.time,0,model.project.duration);
        media.sync(model.time,false,false,{forceSeek:true});
        ui.rebuildAll();timeline.updatePlayhead();
        if(changed){history.pruneAssets();autosave.check(true)}
        return {changed,notes};
      }catch(error){
        if(before){
          history.past=past;history.future=future;
          model.restore(before.json,{preserveTime:true});ui.rebuildAll();
        }
        throw error;
      }
    };
    const targets=[...drafts].map(([id,d])=>id+' · '+d.src.name);
    return {publish,notes,targets};
  }
  function undo(){
    ensureEditor();
    if(!history.past.length)return false;
    clock.stop({continuePreRender:false});ui.undoAction();return true;
  }
  const importFiles=async files=>{
    if(document.hidden)await new Promise(resolve=>document.addEventListener('visibilitychange',resolve,{once:true}));
    ensureEditor();return media.importFiles(files);
  };
  return {layers,context,local,capture,prepare,schema,instructions,msg,undo,importFiles};
}
